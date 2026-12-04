'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../src/store');
const { createApp } = require('../src/app');

let server, base, store, tmp;

before(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bookstore-'));
  store = await new Store({
    booksFile: path.join(__dirname, '..', 'data', 'books.json'),
    usersFile: path.join(tmp, 'users.json'),
    reviewsFile: path.join(tmp, 'reviews.json'),
  }).init();
  server = createApp(store).listen(0);
  base = `http://localhost:${server.address().port}`;
});

after(async () => {
  await store.flush();
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

const call = async (method, url, body, token) => {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
};
const signup = async (u) => {
  await call('POST', '/register', { username: u, password: 'secret123' });
  return (await call('POST', '/login', { username: u, password: 'secret123' })).body.token;
};
const ISBN = '9780451524935';

test('lists all books', async () => {
  const r = await call('GET', '/books');
  assert.equal(r.status, 200);
  assert.equal(r.body.count, 10);
});

test('searches by ISBN, author, title', async () => {
  assert.equal((await call('GET', `/books/isbn/${ISBN}`)).body.title, '1984');
  assert.equal((await call('GET', '/books/author/orwell')).body.count, 2);
  assert.equal((await call('GET', '/books/title/gatsby')).body.books[0].author, 'F. Scott Fitzgerald');
  assert.equal((await call('GET', '/books/isbn/000')).status, 404);
  assert.equal((await call('GET', '/books/author/nobody')).status, 404);
});

test('register + login, with validation and duplicate protection', async () => {
  assert.equal((await call('POST', '/register', { username: 'al', password: 'x' })).status, 400);
  assert.equal((await call('POST', '/register', { username: 'alice', password: 'secret123' })).status, 201);
  assert.equal((await call('POST', '/register', { username: 'alice', password: 'secret123' })).status, 409);
  assert.equal((await call('POST', '/login', { username: 'alice', password: 'wrong-pass' })).status, 401);
  assert.ok((await call('POST', '/login', { username: 'alice', password: 'secret123' })).body.token);
});

test('review add / update / delete lifecycle requires auth and is per-user', async () => {
  assert.equal((await call('POST', `/books/${ISBN}/reviews`, { review: 'hi' })).status, 401);
  const alice = await signup('alice');
  const bob = await signup('bob');

  assert.equal((await call('POST', `/books/${ISBN}/reviews`, { review: 'Chilling.' }, alice)).status, 201);
  assert.equal((await call('POST', `/books/${ISBN}/reviews`, { review: 'again' }, alice)).status, 409);
  assert.equal((await call('POST', `/books/${ISBN}/reviews`, { review: 'Relevant.' }, bob)).status, 201);

  assert.equal((await call('PUT', `/books/${ISBN}/reviews`, { review: 'Still chilling.' }, alice)).status, 200);
  const reviews = (await call('GET', `/books/${ISBN}/reviews`)).body.reviews;
  assert.deepEqual(reviews, { alice: 'Still chilling.', bob: 'Relevant.' });

  // Bob deleting only removes Bob's review
  assert.equal((await call('DELETE', `/books/${ISBN}/reviews`, null, bob)).status, 200);
  assert.deepEqual((await call('GET', `/books/${ISBN}/reviews`)).body.reviews, { alice: 'Still chilling.' });
  assert.equal((await call('DELETE', `/books/${ISBN}/reviews`, null, bob)).status, 404);
  assert.equal((await call('PUT', `/books/${ISBN}/reviews`, { review: 'x' }, bob)).status, 404);
  assert.equal((await call('POST', `/books/${ISBN}/reviews`, { review: '' }, alice)).status, 400);
});

test('handles concurrent access: parallel reviews from many users are all kept and persisted', async () => {
  const isbn = '9780141439518';
  const tokens = await Promise.all(Array.from({ length: 25 }, (_, i) => signup(`user${i}`)));
  const results = await Promise.all(
    tokens.map((t, i) => call('POST', `/books/${isbn}/reviews`, { review: `review ${i}` }, t)),
  );
  assert.ok(results.every((r) => r.status === 201));
  assert.equal(Object.keys((await call('GET', `/books/${isbn}/reviews`)).body.reviews).length, 25);

  await store.flush();
  const saved = JSON.parse(fs.readFileSync(path.join(tmp, 'reviews.json'), 'utf8'));
  assert.equal(Object.keys(saved[isbn]).length, 25); // disk matches memory

  // Same username registering simultaneously: exactly one wins
  const dup = await Promise.all(Array.from({ length: 5 }, () =>
    call('POST', '/register', { username: 'racer', password: 'secret123' })));
  assert.equal(dup.filter((r) => r.status === 201).length, 1);
});

test('state survives a restart', async () => {
  await store.flush();
  const again = await new Store({
    booksFile: path.join(__dirname, '..', 'data', 'books.json'),
    usersFile: path.join(tmp, 'users.json'),
    reviewsFile: path.join(tmp, 'reviews.json'),
  }).init();
  assert.ok(again.users.has('alice'));
  assert.equal(again.getBook(ISBN).reviews.alice, 'Still chilling.');
});
