'use strict';
const $ = s => document.querySelector(s);
let status = '', category = '', sort = 'new', priority = 'medium';
const RING_C = 2 * Math.PI * 52; // progress ring circumference

const api = (url, opts = {}) => fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts });
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

function dueLabel(due, done) {
  if (!due) return '';
  const today = new Date(new Date().toDateString());
  const d = new Date(due + 'T00:00:00');
  const days = Math.round((d - today) / 86400000);
  if (done) return `<span class="due">Due ${esc(due)}</span>`;
  if (days < 0) return `<span class="due od">Overdue · ${-days}d late</span>`;
  if (days === 0) return `<span class="due soon">Due today</span>`;
  if (days === 1) return `<span class="due soon">Due tomorrow</span>`;
  return `<span class="due">Due in ${days}d</span>`;
}

function sortTodos(list) {
  const rank = { high: 0, medium: 1, low: 2 };
  if (sort === 'due') return [...list].sort((a, b) => (a.due || '9999') < (b.due || '9999') ? -1 : 1);
  if (sort === 'priority') return [...list].sort((a, b) => rank[a.priority] - rank[b.priority]);
  return [...list].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

async function refresh() {
  const q = new URLSearchParams({ status, q: $('#search').value });
  if (category) q.set('category', category);
  const [todos, stats] = await Promise.all([
    api('/api/todos?' + q).then(r => r.json()),
    api('/api/stats').then(r => r.json())
  ]);

  // Stats cards
  $('#stats').innerHTML = [
    ['total', 'Total missions', ''],
    ['active', 'In orbit', ''],
    ['done', 'Completed', ''],
    ['overdue', 'Overdue', stats.overdue ? 'warn' : '']
  ].map(([k, l, cls]) => `<div class="stat ${cls}"><b>${stats[k]}</b><small>${l}</small></div>`).join('');

  // Progress ring + message
  const pct = stats.completion;
  $('#ringFg').style.strokeDashoffset = RING_C * (1 - pct / 100);
  $('#ringPct').textContent = pct + '%';
  $('#bar').style.width = pct + '%';
  const title = $('#progressTitle'), sub = $('#progressSub');
  if (!stats.total) { title.textContent = 'Your orbit is clear.'; sub.textContent = 'Add your first mission below and watch the ring fill up.'; }
  else if (pct === 100) { title.textContent = 'Mission accomplished! 🎉'; sub.textContent = 'Every task complete. Time to launch the next orbit.'; }
  else if (stats.overdue) { title.textContent = `${stats.overdue} mission${stats.overdue > 1 ? 's' : ''} overdue — time to dock.`; sub.textContent = `${stats.active} still in orbit. Knock out the oldest one first.`; }
  else { title.textContent = `${stats.active} mission${stats.active === 1 ? '' : 's'} in orbit, ${pct}% complete.`; sub.textContent = 'Keep going — every completed task fills the ring.'; }

  // Category chips + datalist (from the full list, not the filtered one)
  const all = await api('/api/todos').then(r => r.json());
  const cats = [...new Set(all.map(t => t.category).filter(Boolean))].sort();
  $('#cats').innerHTML = cats.map(c => `<option value="${esc(c)}">`).join('');
  $('#chips').innerHTML = cats.map(c =>
    `<button class="chip ${category === c ? 'on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('');

  // Task list
  const ordered = sortTodos(todos);
  $('#empty').hidden = ordered.length > 0;
  $('#list').innerHTML = ordered.map(t => `<li class="${esc(t.priority)} ${t.done ? 'done' : ''}" data-id="${esc(t.id)}">
      <input type="checkbox" ${t.done ? 'checked' : ''} aria-label="Mark done">
      <div class="t">${esc(t.title)}<div class="meta"><span class="tag">${esc(t.category)}</span>${dueLabel(t.due, t.done)}</div></div>
      <button class="del" title="Delete">✕</button></li>`).join('');
}

$('#add').addEventListener('submit', async e => {
  e.preventDefault();
  const r = await api('/api/todos', { method: 'POST', body: JSON.stringify({
    title: $('#title').value, priority, category: $('#category').value, due: $('#due').value }) });
  if (r.status === 201) { toast('🚀 Mission launched!'); e.target.reset(); $('#title').focus(); }
  else toast('Could not add that task — check the title.');
  refresh();
});
$('#prioritySeg').addEventListener('click', e => {
  if (e.target.tagName !== 'BUTTON') return;
  priority = e.target.dataset.p;
  document.querySelectorAll('#prioritySeg button').forEach(b => b.classList.toggle('on', b === e.target));
});
$('#list').addEventListener('click', async e => {
  const li = e.target.closest('li'); if (!li) return;
  const id = li.dataset.id;
  if (e.target.type === 'checkbox') {
    await api('/api/todos/' + id, { method: 'PUT', body: JSON.stringify({ done: e.target.checked }) });
    if (e.target.checked) toast('✅ Mission complete!');
  } else if (e.target.classList.contains('del')) {
    await api('/api/todos/' + id, { method: 'DELETE' });
    toast('Task deleted.');
  } else return;
  refresh();
});
$('#tabs').addEventListener('click', e => {
  if (e.target.tagName !== 'BUTTON') return;
  status = e.target.dataset.s;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b === e.target));
  refresh();
});
$('#chips').addEventListener('click', e => {
  if (!e.target.classList.contains('chip')) return;
  category = category === e.target.dataset.c ? '' : e.target.dataset.c;
  refresh();
});
$('#search').addEventListener('input', refresh);
$('#sort').addEventListener('change', e => { sort = e.target.value; refresh(); });
$('#clear').addEventListener('click', async () => {
  await api('/api/todos?completed=true', { method: 'DELETE' });
  toast('Cleared all completed missions.');
  refresh();
});
$('#theme').addEventListener('click', () => {
  const d = document.documentElement;
  const dark = d.dataset.theme !== 'light';
  d.dataset.theme = dark ? 'light' : 'dark';
  $('#theme').textContent = dark ? '🌙' : '☀️';
});
document.addEventListener('keydown', e => {
  if (e.target.matches('input, select, textarea')) return;
  if (e.key === '/') { e.preventDefault(); $('#search').focus(); }
  if (e.key.toLowerCase() === 'n') { e.preventDefault(); $('#title').focus(); }
});

// Date + deploy info
$('#date').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
fetch('/api/meta').then(r => r.json()).then(m => {
  $('#meta').textContent = `TaskOrbit v${m.version} · ${m.runtime} · uptime ${Math.round(m.uptime / 60)}m`;
}).catch(() => {});

refresh();
