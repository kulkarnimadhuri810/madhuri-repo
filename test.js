'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');
process.env.DATA_FILE = path.join(os.tmpdir(), `taskorbit-test-${process.pid}.json`);
const { app, _reset } = require('./app');

let server, base;
before(() => new Promise(r => { server = app.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); }); }));
after(() => server.close());

const j = (p, o = {}) => fetch(base + p, { headers: { 'Content-Type': 'application/json' }, ...o });

test('health endpoint', async () => {
  const r = await j('/health'); assert.strictEqual(r.status, 200);
  assert.strictEqual((await r.json()).status, 'ok');
});

test('meta endpoint', async () => {
  const r = await j('/api/meta'); assert.strictEqual(r.status, 200);
  const m = await r.json(); assert.strictEqual(m.name, 'taskorbit'); assert.strictEqual(m.version, '2.0.0');
});

test('create, update, stats, delete', async () => {
  _reset();
  const c = await j('/api/todos', { method: 'POST', body: JSON.stringify({ title: 'Ship to ECS', priority: 'high' }) });
  assert.strictEqual(c.status, 201);
  const todo = await c.json();
  assert.strictEqual(todo.priority, 'high');

  const u = await j('/api/todos/' + todo.id, { method: 'PUT', body: JSON.stringify({ done: true }) });
  assert.strictEqual((await u.json()).done, true);

  const s = await (await j('/api/stats')).json();
  assert.strictEqual(s.total, 1); assert.strictEqual(s.completion, 100);

  assert.strictEqual((await j('/api/todos/' + todo.id, { method: 'DELETE' })).status, 204);
  assert.strictEqual((await j('/api/todos/' + todo.id, { method: 'DELETE' })).status, 404);
});

test('validation', async () => {
  assert.strictEqual((await j('/api/todos', { method: 'POST', body: JSON.stringify({ title: '  ' }) })).status, 400);
  assert.strictEqual((await j('/api/todos', { method: 'POST', body: JSON.stringify({ title: 'x', priority: 'urgent' }) })).status, 400);
});
