'use strict';
const express = require('express');
const bcrypt = require('bcryptjs');
const { signToken } = require('../middleware/auth');

module.exports = (store) => {
  const router = express.Router();

  const validCreds = (b) =>
    b && typeof b.username === 'string' && typeof b.password === 'string' &&
    /^[A-Za-z0-9_.-]{3,30}$/.test(b.username) && b.password.length >= 6;

  // POST /register  { username, password }
  router.post('/register', async (req, res, next) => {
    try {
      if (!validCreds(req.body)) {
        return res.status(400).json({
          message: 'username must be 3-30 chars (letters, numbers, _ . -) and password at least 6 chars.',
        });
      }
      const { username, password } = req.body;
      if (store.users.has(username)) {
        return res.status(409).json({ message: 'Username already exists.' });
      }
      const passwordHash = await bcrypt.hash(password, 10);
      // Re-check after the await: another request may have registered the same name meanwhile.
      if (store.users.has(username)) {
        return res.status(409).json({ message: 'Username already exists.' });
      }
      store.users.set(username, { username, passwordHash });
      await store.persistUsers();
      res.status(201).json({ message: `User ${username} registered successfully.` });
    } catch (err) { next(err); }
  });

  // POST /login  { username, password } -> { token }
  router.post('/login', async (req, res, next) => {
    try {
      const { username, password } = req.body || {};
      const user = typeof username === 'string' ? store.users.get(username) : undefined;
      const ok = user && typeof password === 'string' && (await bcrypt.compare(password, user.passwordHash));
      if (!ok) return res.status(401).json({ message: 'Invalid username or password.' });
      res.json({ message: 'Login successful.', token: signToken(username) });
    } catch (err) { next(err); }
  });

  return router;
};
