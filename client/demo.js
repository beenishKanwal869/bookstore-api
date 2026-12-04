'use strict';
/**
 * Demonstrates asynchronous client access to the API using Axios with
 * async/await and Promise chains. Start the server first (npm start), then: npm run demo
 */
const axios = require('axios');

const BASE = process.env.API_URL || 'http://localhost:5000';
const api = axios.create({ baseURL: BASE });

// 1) async/await: list all books
async function getAllBooks() {
  const { data } = await api.get('/books');
  return data.books;
}

// 2) Promise chain: search by ISBN
function getByISBN(isbn) {
  return api.get(`/books/isbn/${isbn}`).then((r) => r.data);
}

// 3) async/await: search by author, title
const getByAuthor = async (author) => (await api.get(`/books/author/${encodeURIComponent(author)}`)).data.books;
const getByTitle = async (title) => (await api.get(`/books/title/${encodeURIComponent(title)}`)).data.books;

(async () => {
  try {
    const books = await getAllBooks();
    console.log(`All books (${books.length}):`, books.map((b) => b.title).join(', '));

    console.log('By ISBN:', (await getByISBN(books[0].isbn)).title);
    console.log('By author "orwell":', (await getByAuthor('orwell')).map((b) => b.title));
    console.log('By title "gatsby":', (await getByTitle('gatsby')).map((b) => b.title));

    // Concurrent requests with Promise.all
    const [a, b] = await Promise.all([getByAuthor('austen'), getByTitle('moby')]);
    console.log('Concurrent lookups:', a[0].title, '|', b[0].title);

    // Auth + review lifecycle
    const user = `demo_${Date.now()}`;
    await api.post('/register', { username: user, password: 'secret123' });
    const { data: login } = await api.post('/login', { username: user, password: 'secret123' });
    const auth = { headers: { Authorization: `Bearer ${login.token}` } };
    const isbn = books[0].isbn;

    console.log('Add:   ', (await api.post(`/books/${isbn}/reviews`, { review: 'Great read!' }, auth)).data.message);
    console.log('Update:', (await api.put(`/books/${isbn}/reviews`, { review: 'Even better the 2nd time.' }, auth)).data.message);
    console.log('Reviews:', (await api.get(`/books/${isbn}/reviews`)).data.reviews);
    console.log('Delete:', (await api.delete(`/books/${isbn}/reviews`, auth)).data.message);
  } catch (err) {
    console.error('Demo failed:', err.response ? `${err.response.status} ${JSON.stringify(err.response.data)}` : err.message);
    process.exitCode = 1;
  }
})();
