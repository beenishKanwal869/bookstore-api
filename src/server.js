'use strict';
const path = require('path');
const { Store } = require('./store');
const { createApp } = require('./app');

const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const PORT = process.env.PORT || 5000;

(async () => {
  const store = await new Store({
    booksFile: process.env.BOOKS_FILE || path.join(dataDir, 'books.json'),
    usersFile: path.join(dataDir, 'users.json'),
    reviewsFile: path.join(dataDir, 'reviews.json'),
  }).init();

  const server = createApp(store).listen(PORT, () => {
    console.log(`Bookstore API running on http://localhost:${PORT} (${store.books.size} books loaded)`);
  });

  const shutdown = () => server.close(async () => { await store.flush(); process.exit(0); });
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
})().catch((err) => { console.error('Failed to start:', err); process.exit(1); });
