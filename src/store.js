'use strict';
const fs = require('fs/promises');
const path = require('path');

/**
 * Normalises the books source file into a Map keyed by ISBN.
 * Accepts either:
 *   - an object keyed by ISBN:   { "978...": { author, title, reviews } }
 *   - an array of objects:       [ { isbn, author, title, reviews } ]
 */
function normaliseBooks(raw) {
  const books = new Map();
  const entries = Array.isArray(raw)
    ? raw.map((b) => [String(b.isbn), b])
    : Object.entries(raw);
  for (const [key, b] of entries) {
    const isbn = String(b.isbn || key);
    books.set(isbn, {
      isbn,
      author: b.author,
      title: b.title,
      reviews: { ...(b.reviews || {}) },
    });
  }
  return books;
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
}

/**
 * In-memory store with durable, serialised persistence.
 *
 * Concurrency model: Node runs JS on a single thread, so every in-memory
 * mutation below is synchronous and therefore atomic (no lost updates between
 * simultaneous requests). The only async step is writing to disk, and those
 * writes are chained through a queue so two requests can never interleave
 * writes to the same file. Files are written to a temp file and renamed, so a
 * crash can't leave a half-written file behind.
 *
 * The source books file is treated as read-only; user reviews are persisted
 * separately in reviews.json and merged on start-up.
 */
class Store {
  constructor({ booksFile, usersFile, reviewsFile }) {
    this.booksFile = booksFile;
    this.usersFile = usersFile;
    this.reviewsFile = reviewsFile;
    this.books = new Map();
    this.users = new Map(); // username -> { username, passwordHash }
    this.queue = Promise.resolve();
  }

  async init() {
    this.books = normaliseBooks(await readJson(this.booksFile, {}));
    const savedReviews = await readJson(this.reviewsFile, {});
    for (const [isbn, reviews] of Object.entries(savedReviews)) {
      const book = this.books.get(isbn);
      if (book) Object.assign(book.reviews, reviews);
    }
    const users = await readJson(this.usersFile, {});
    for (const [username, u] of Object.entries(users)) this.users.set(username, u);
    return this;
  }

  _enqueueWrite(file, data) {
    const json = JSON.stringify(data, null, 2); // snapshot now, write later
    const job = this.queue.then(async () => {
      await fs.mkdir(path.dirname(file), { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      await fs.writeFile(tmp, json);
      await fs.rename(tmp, file);
    });
    // keep the chain alive even if one write fails; caller still sees the error
    this.queue = job.catch((err) => console.error('Persist failed:', err));
    return job;
  }

  persistUsers() {
    return this._enqueueWrite(this.usersFile, Object.fromEntries(this.users));
  }

  persistReviews() {
    const out = {};
    for (const [isbn, b] of this.books) {
      if (Object.keys(b.reviews).length) out[isbn] = b.reviews;
    }
    return this._enqueueWrite(this.reviewsFile, out);
  }

  /** Resolves when all queued writes have finished (used by tests / shutdown). */
  flush() {
    return this.queue;
  }

  // ---- books ----
  allBooks() {
    return [...this.books.values()];
  }
  getBook(isbn) {
    return this.books.get(String(isbn));
  }
  findBy(field, term) {
    const needle = String(term).trim().toLowerCase();
    return this.allBooks().filter((b) => String(b[field]).toLowerCase().includes(needle));
  }
}

module.exports = { Store, normaliseBooks };
