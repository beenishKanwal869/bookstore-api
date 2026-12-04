'use strict';
const express = require('express');
const authRoutes = require('./routes/auth');
const bookRoutes = require('./routes/books');

function createApp(store) {
  const app = express();
  app.use(express.json({ limit: '50kb' }));

  app.get('/', (req, res) => res.json({
    name: 'Online Bookstore API',
    endpoints: [
      'GET    /books', 'GET    /books/isbn/:isbn', 'GET    /books/author/:author', 'GET    /books/title/:title',
      'GET    /books/:isbn/reviews', 'POST   /register', 'POST   /login',
      'POST   /books/:isbn/reviews (auth)', 'PUT    /books/:isbn/reviews (auth)', 'DELETE /books/:isbn/reviews (auth)',
    ],
  }));

  app.use('/', authRoutes(store));
  app.use('/books', bookRoutes(store));

  app.use((req, res) => res.status(404).json({ message: 'Route not found.' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON body.' });
    console.error(err);
    res.status(500).json({ message: 'Internal server error.' });
  });
  return app;
}

module.exports = { createApp };
