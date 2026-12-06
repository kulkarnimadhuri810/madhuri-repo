'use strict';
const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 8000;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data', 'todos.json');
const PRIORITIES = ['low', 'medium', 'high'];

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '10kb' }));
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer'
  });
  next();
});
app.use(express.static(path.join(__dirname, 'public')));

// ---- tiny persistence layer (file-backed; swap for DynamoDB/RDS in prod) ----
let todos = [];
function load() {
  try { todos = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { todos = []; }
}
function save() {
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(todos, null, 2));
  } catch (e) { console.error('persist failed:', e.message); }
}
load();

function clean(body, existing = {}) {
  const out = { ...existing };
  if (body.title !== undefined) {
    const t = String(body.title).trim().slice(0, 120);
    if (!t) return { error: 'title is required' };
    out.title = t;
  }
  if (body.priority !== undefined) {
    if (!PRIORITIES.includes(body.priority)) return { error: 'priority must be low, medium or high' };
    out.priority = body.priority;
  }
  if (body.category !== undefined) out.category = String(body.category).trim().slice(0, 30) || 'general';
  if (body.due !== undefined) {
    if (body.due && Number.isNaN(Date.parse(body.due))) return { error: 'due must be a valid date' };
    out.due = body.due || null;
  }
  if (body.done !== undefined) out.done = Boolean(body.done);
  return { value: out };
}

// ---- routes ----
app.get('/health', (req, res) => res.status(200).json({ status: 'ok', uptime: process.uptime() }));

app.get('/api/meta', (req, res) => res.json({
  name: 'taskorbit', version: '2.0.0', status: 'ok',
  runtime: 'Node.js ' + process.version,
  region: process.env.AWS_REGION || 'local',
  uptime: Math.round(process.uptime())
}));

app.get('/api/todos', (req, res) => {
  let list = todos;
  const { status, category, q } = req.query;
  if (status === 'active') list = list.filter(t => !t.done);
  if (status === 'done') list = list.filter(t => t.done);
  if (category) list = list.filter(t => t.category === category);
  if (q) list = list.filter(t => t.title.toLowerCase().includes(String(q).toLowerCase()));
  res.json(list);
});

app.post('/api/todos', (req, res) => {
  const { value, error } = clean(
    req.body || {},
    { id: crypto.randomUUID(), done: false, priority: 'medium', category: 'general', due: null, createdAt: new Date().toISOString() }
  );
  if (error || !value.title) return res.status(400).json({ error: error || 'title is required' });
  todos.unshift(value);
  save();
  res.status(201).json(value);
});

app.put('/api/todos/:id', (req, res) => {
  const i = todos.findIndex(t => t.id === req.params.id);
  if (i === -1) return res.status(404).json({ error: 'not found' });
  const { value, error } = clean(req.body || {}, todos[i]);
  if (error) return res.status(400).json({ error });
  todos[i] = value;
  save();
  res.json(value);
});

app.delete('/api/todos/:id', (req, res) => {
  const before = todos.length;
  todos = todos.filter(t => t.id !== req.params.id);
  if (todos.length === before) return res.status(404).json({ error: 'not found' });
  save();
  res.status(204).end();
});

app.delete('/api/todos', (req, res) => {
  if (req.query.completed === 'true') { todos = todos.filter(t => !t.done); save(); }
  res.status(204).end();
});

app.get('/api/stats', (req, res) => {
  const now = Date.now();
  const done = todos.filter(t => t.done).length;
  res.json({
    total: todos.length,
    done,
    active: todos.length - done,
    overdue: todos.filter(t => !t.done && t.due && Date.parse(t.due) < now).length,
    completion: todos.length ? Math.round((done / todos.length) * 100) : 0,
    byPriority: PRIORITIES.reduce((a, p) => ({ ...a, [p]: todos.filter(t => !t.done && t.priority === p).length }), {})
  });
});

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'views', 'index.html')));

if (require.main === module) {
  const server = app.listen(PORT, '0.0.0.0', () => console.log(`TaskOrbit listening on :${PORT}`));
  process.on('SIGTERM', () => server.close(() => process.exit(0))); // ECS sends SIGTERM on deploy
}

module.exports = { app, _reset: () => { todos = []; } };
