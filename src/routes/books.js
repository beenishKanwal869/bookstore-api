'use strict';
const express = require('express');
const { requireAuth } = require('../middleware/auth');

module.exports = (store) => {
  const router = express.Router();

  const present = (b) => ({ isbn: b.isbn, author: b.author, title: b.title, reviews: b.reviews });
  const notFound = (res, what) => res.status(404).json({ message: `${what} not found.` });

  // GET /books  (optional filters: ?author=...&title=...)
  router.get('/', (req, res) => {
    let list = store.allBooks();
    const { author, title } = req.query;
    if (author) list = list.filter((b) => b.author.toLowerCase().includes(String(author).toLowerCase()));
    if (title) list = list.filter((b) => b.title.toLowerCase().includes(String(title).toLowerCase()));
    res.json({ count: list.length, books: list.map(present) });
  });

  // GET /books/isbn/:isbn
  router.get('/isbn/:isbn', (req, res) => {
    const book = store.getBook(req.params.isbn);
    if (!book) return notFound(res, 'Book');
    res.json(present(book));
  });

  // GET /books/author/:author   (case-insensitive, partial match)
  router.get('/author/:author', (req, res) => {
    const list = store.findBy('author', req.params.author);
    if (!list.length) return notFound(res, 'No books by that author');
    res.json({ count: list.length, books: list.map(present) });
  });

  // GET /books/title/:title   (case-insensitive, partial match)
  router.get('/title/:title', (req, res) => {
    const list = store.findBy('title', req.params.title);
    if (!list.length) return notFound(res, 'No books with that title');
    res.json({ count: list.length, books: list.map(present) });
  });

  // GET /books/:isbn/reviews
  router.get('/:isbn/reviews', (req, res) => {
    const book = store.getBook(req.params.isbn);
    if (!book) return notFound(res, 'Book');
    res.json({ isbn: book.isbn, title: book.title, reviews: book.reviews });
  });

  // ---- authenticated review management (one review per user per book) ----
  const reviewText = (req, res) => {
    const text = req.body && req.body.review;
    if (typeof text !== 'string' || !text.trim() || text.length > 2000) {
      res.status(400).json({ message: 'Body must include a non-empty "review" string (max 2000 chars).' });
      return null;
    }
    return text.trim();
  };

  // POST /books/:isbn/reviews  { review }  -> add
  router.post('/:isbn/reviews', requireAuth, async (req, res, next) => {
    try {
      const book = store.getBook(req.params.isbn);
      if (!book) return notFound(res, 'Book');
      const text = reviewText(req, res);
      if (text === null) return;
      if (Object.hasOwn(book.reviews, req.user.username)) {
        return res.status(409).json({ message: 'You already reviewed this book. Use PUT to update it.' });
      }
      book.reviews[req.user.username] = text;
      await store.persistReviews();
      res.status(201).json({ message: 'Review added.', isbn: book.isbn, reviews: book.reviews });
    } catch (err) { next(err); }
  });

  // PUT /books/:isbn/reviews  { review }  -> update own review
  router.put('/:isbn/reviews', requireAuth, async (req, res, next) => {
    try {
      const book = store.getBook(req.params.isbn);
      if (!book) return notFound(res, 'Book');
      const text = reviewText(req, res);
      if (text === null) return;
      if (!Object.hasOwn(book.reviews, req.user.username)) {
        return res.status(404).json({ message: 'You have no review for this book yet. Use POST to add one.' });
      }
      book.reviews[req.user.username] = text;
      await store.persistReviews();
      res.json({ message: 'Review updated.', isbn: book.isbn, reviews: book.reviews });
    } catch (err) { next(err); }
  });

  // DELETE /books/:isbn/reviews  -> delete own review only
  router.delete('/:isbn/reviews', requireAuth, async (req, res, next) => {
    try {
      const book = store.getBook(req.params.isbn);
      if (!book) return notFound(res, 'Book');
      if (!Object.hasOwn(book.reviews, req.user.username)) {
        return res.status(404).json({ message: 'You have no review for this book.' });
      }
      delete book.reviews[req.user.username];
      await store.persistReviews();
      res.json({ message: 'Review deleted.', isbn: book.isbn, reviews: book.reviews });
    } catch (err) { next(err); }
  });

  return router;
};
