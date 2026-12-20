import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { loginLimiter } from '../loginLimiter.js';

test('login limiter allows eight attempts and rejects the ninth in the window', async () => {
  const app = express();
  app.post('/login', loginLimiter, (_req, res) =>
    res.status(401).json({ message: 'Invalid credentials' }),
  );
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise(resolve => server.once('listening', resolve));
    const { port } = server.address();
    const responses = [];
    for (let i = 0; i < 9; i += 1) {
      const response = await fetch(`http://127.0.0.1:${port}/login`, { method: 'POST' });
      responses.push(response.status);
      await response.arrayBuffer();
    }

    assert.deepEqual(responses.slice(0, 8), Array(8).fill(401));
    assert.equal(responses[8], 429);
  } finally {
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
  }
});
