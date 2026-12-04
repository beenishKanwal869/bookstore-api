# Online Bookstore API (Node.js + Express)

Server-side application for an online bookstore: browse and search books, read reviews,
register / log in, and add, update or delete your own reviews. Book data comes from a JSON file.

## Quick start
```bash
npm install
npm start            # http://localhost:5000
npm test             # integration tests (includes concurrency tests)
npm run demo         # Axios client (async/await + Promises) against a running server
```
Requires Node.js 18+.

### Configuration (environment variables)
| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `5000` | Port to listen on |
| `BOOKS_FILE` | `data/books.json` | Path to your book data JSON file |
| `DATA_DIR` | `./data` | Where `users.json` and `reviews.json` are saved |
| `JWT_SECRET` | dev value | **Set this in production** |
| `JWT_EXPIRES_IN` | `1h` | Token lifetime |

### Using your own books JSON
Drop it in as `data/books.json` (or point `BOOKS_FILE` at it). Two shapes are supported:
```json
{ "9780451524935": { "author": "George Orwell", "title": "1984", "reviews": {} } }
```
```json
[ { "isbn": "9780451524935", "author": "George Orwell", "title": "1984" } ]
```
The source file is never modified. Reviews are saved separately in `data/reviews.json`.

## Endpoints
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/books` | – | List all books (`?author=` / `?title=` filters optional) |
| GET | `/books/isbn/:isbn` | – | Find a book by ISBN |
| GET | `/books/author/:author` | – | Search by author (case-insensitive, partial match) |
| GET | `/books/title/:title` | – | Search by title (case-insensitive, partial match) |
| GET | `/books/:isbn/reviews` | – | All reviews for a book |
| POST | `/register` | – | `{ "username", "password" }` (password ≥ 6 chars) |
| POST | `/login` | – | Returns `{ "token" }` |
| POST | `/books/:isbn/reviews` | Bearer | `{ "review" }` add your review (409 if you already have one) |
| PUT | `/books/:isbn/reviews` | Bearer | `{ "review" }` update your review |
| DELETE | `/books/:isbn/reviews` | Bearer | Delete your review |

Authenticated requests send `Authorization: Bearer <token>`. Users can only change or delete **their own** review.

### Example (curl)
```bash
curl localhost:5000/books
curl localhost:5000/books/author/orwell
curl -X POST localhost:5000/register -H 'Content-Type: application/json' -d '{"username":"sam","password":"secret123"}'
curl -X POST localhost:5000/login -H 'Content-Type: application/json' -d '{"username":"sam","password":"secret123"}'   # copy the token
curl -X POST   localhost:5000/books/9780451524935/reviews -H "Authorization: Bearer <redacted>" -H 'Content-Type: application/json' -d '{"review":"Chilling."}'
curl -X PUT    localhost:5000/books/9780451524935/reviews -H "Authorization: Bearer <redacted>" -H 'Content-Type: application/json' -d '{"review":"Still chilling."}'
curl -X DELETE localhost:5000/books/9780451524935/reviews -H "Authorization: Bearer <redacted>"
```

## How concurrent access is handled
- Node executes JavaScript on one thread, so each in-memory change (add/update/delete a review) is atomic and simultaneous requests cannot overwrite each other.
- All handlers are non-blocking `async/await`; passwords are hashed with bcrypt without blocking other requests.
- Disk writes go through a **serialised queue** and use write-to-temp-then-rename, so concurrent requests never interleave or corrupt `users.json` / `reviews.json`.
- Registration re-checks the username after the async hash step, so two simultaneous sign-ups for the same name produce exactly one account.
- `test/api.test.js` fires 25 simultaneous registrations/reviews and verifies memory and disk agree.

## Project layout
```
src/server.js            start-up, graceful shutdown
src/app.js               Express app, JSON/404/error handling
src/store.js             data loading + serialised persistence
src/routes/books.js      book search + review endpoints
src/routes/auth.js       register / login
src/middleware/auth.js   JWT verification
client/demo.js           Axios client demo (async/await, Promises, Promise.all)
test/api.test.js         integration tests (node:test)
data/books.json          sample book data
```
