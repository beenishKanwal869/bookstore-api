'use strict';
/**
 * general.js - retrieve books and their details by author, title and ISBN
 * using Axios, in three equivalent styles:
 *
 *   1. async/await            -> general.getAllBooks()
 *   2. Promise (.then/.catch) -> general.promise.getAllBooks()
 *   3. Node-style callbacks   -> general.callback.getAllBooks((err, books) => {})
 *
 * Start the server first (npm start), then run:  npm run general
 */
const axios = require('axios');
const { callbackify } = require('node:util');

const DEFAULT_URL = process.env.API_URL || 'http://localhost:5000';

/** Turns an Axios error into a readable Error that keeps the HTTP status. */
function toApiError(err) {
  if (err.response) {
    const e = new Error(err.response.data?.message || `Request failed with status ${err.response.status}`);
    e.status = err.response.status;
    return e;
  }
  const e = new Error(`Cannot reach the bookstore API: ${err.message}`);
  e.status = 0;
  return e;
}

function createClient(baseURL = DEFAULT_URL) {
  const http = axios.create({ baseURL, timeout: 5000 });
  const enc = encodeURIComponent;

  // ---------- 1. async/await ----------
  const asyncApi = {
    /** All available books -> array of { isbn, author, title, reviews } */
    async getAllBooks() {
      try {
        const { data } = await http.get('/books');
        return data.books;
      } catch (err) { throw toApiError(err); }
    },

    /** One book by ISBN -> { isbn, author, title, reviews } */
    async getBookByISBN(isbn) {
      try {
        const { data } = await http.get(`/books/isbn/${enc(isbn)}`);
        return data;
      } catch (err) { throw toApiError(err); }
    },

    /** Books by author (case-insensitive, partial match) -> array */
    async getBooksByAuthor(author) {
      try {
        const { data } = await http.get(`/books/author/${enc(author)}`);
        return data.books;
      } catch (err) { throw toApiError(err); }
    },

    /** Books by title (case-insensitive, partial match) -> array */
    async getBooksByTitle(title) {
      try {
        const { data } = await http.get(`/books/title/${enc(title)}`);
        return data.books;
      } catch (err) { throw toApiError(err); }
    },

    /** Reviews of one book -> { isbn, title, reviews } */
    async getBookReviews(isbn) {
      try {
        const { data } = await http.get(`/books/${enc(isbn)}/reviews`);
        return data;
      } catch (err) { throw toApiError(err); }
    },
  };

  // ---------- 2. Promise chains (.then / .catch) ----------
  const promiseApi = {
    getAllBooks: () => http.get('/books').then((r) => r.data.books).catch((e) => { throw toApiError(e); }),
    getBookByISBN: (isbn) => http.get(`/books/isbn/${enc(isbn)}`).then((r) => r.data).catch((e) => { throw toApiError(e); }),
    getBooksByAuthor: (a) => http.get(`/books/author/${enc(a)}`).then((r) => r.data.books).catch((e) => { throw toApiError(e); }),
    getBooksByTitle: (t) => http.get(`/books/title/${enc(t)}`).then((r) => r.data.books).catch((e) => { throw toApiError(e); }),
    getBookReviews: (isbn) => http.get(`/books/${enc(isbn)}/reviews`).then((r) => r.data).catch((e) => { throw toApiError(e); }),
  };

  // ---------- 3. Node-style callbacks: fn(args..., (err, result) => {}) ----------
  const callbackApi = Object.fromEntries(
    Object.entries(promiseApi).map(([name, fn]) => [name, callbackify(fn)]),
  );

  return { ...asyncApi, promise: promiseApi, callback: callbackApi };
}

module.exports = { createClient, ...createClient() };

// ---------- Demo: node client/general.js ----------
if (require.main === module) {
  const api = module.exports;
  const show = (books) => books.map((b) => `${b.title} - ${b.author} [${b.isbn}]`);

  (async () => {
    try {
      // async/await
      const all = await api.getAllBooks();
      console.log(`\n[async/await] All books (${all.length}):`);
      console.log(show(all).join('\n'));

      console.log('\n[async/await] By ISBN:', (await api.getBookByISBN(all[0].isbn)));
      console.log('\n[async/await] By author "orwell":', show(await api.getBooksByAuthor('orwell')));

      // Promise chain
      await api.promise.getBooksByTitle('gatsby').then((books) => {
        console.log('\n[promise]     By title "gatsby":', show(books));
      });

      // Callback
      await new Promise((resolve) => {
        api.callback.getBookByISBN(all[1].isbn, (err, book) => {
          console.log('\n[callback]    By ISBN:', err ? `Error: ${err.message}` : `${book.title} - ${book.author}`);
          resolve();
        });
      });

      // Error handling: unknown author -> 404 with a clear message
      await api.getBooksByAuthor('nobody-here').catch((err) => {
        console.log(`\n[error]       status ${err.status}: ${err.message}`);
      });
    } catch (err) {
      console.error('Failed:', err.message);
      process.exitCode = 1;
    }
  })();
}
