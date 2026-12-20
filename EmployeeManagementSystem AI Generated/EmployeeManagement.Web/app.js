(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const P = {
    grid: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01"/>',
    tasks: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    chart: '<path d="M3 3v18h18M7 16V9M12 16V5M17 16v-4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>', x: '<path d="M18 6L6 18M6 6l12 12"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    print: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.2a2 2 0 0 0-1.7 1.1z"/>'
  };
  const ic = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

  /* ---------- auth + api ---------- */
  const KEY = 'peopleops.auth';
  let mem = null;
  const auth = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && v.token && v.expiresAt > Date.now()) return v; } catch (_) { /* ignore */ } return mem && mem.expiresAt > Date.now() ? mem : null; };
  const setAuth = (v) => { mem = v; try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (_) { /* ignore */ } };
  const clearAuth = () => { mem = null; try { localStorage.removeItem(KEY); } catch (_) { /* ignore */ } };

  class ApiError extends Error { constructor(m, s) { super(m); this.status = s; } }
  async function api(method, url, body) {
    const a = auth(); let res;
    try {
      res = await fetch('/api' + url, { method, headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(a ? { Authorization: 'Bearer ' + a.token } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
    } catch (_) { throw new ApiError('Cannot reach the server. Check that it is running.', 0); }
    if (res.status === 204) return null;
    let data = null; try { data = await res.json(); } catch (_) { /* ignore */ }
    if (!res.ok) {
      if (res.status === 401 && a && !url.startsWith('/auth/')) { clearAuth(); location.hash = '#/login'; toast('Your session expired. Please sign in again.', true); }
      throw new ApiError((data && data.message) || 'Request failed.', res.status);
    }
    return data;
  }
  const qs = (o) => { const p = new URLSearchParams(); Object.entries(o).forEach(([k, v]) => { if (v) p.set(k, v); }); const s = p.toString(); return s ? '?' + s : ''; };

  /* ---------- helpers ---------- */
  function toast(msg, isErr) {
    const t = document.createElement('div'); t.className = 'toast' + (isErr ? ' err' : ''); t.textContent = msg; $('#toasts').append(t); setTimeout(() => t.remove(), 4000);
  }
  const fmtDate = (s) => { if (!s) return ''; const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? s + 'T00:00:00' : s); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); };
  const dates = (w) => fmtDate(w.startDate) + (w.endDate ? ' – ' + fmtDate(w.endDate) : '');
  const dur = (w) => (w.workDuration ? `${w.workDuration} day${w.workDuration > 1 ? 's' : ''}` : 'Ongoing');
  const initial = (n) => (String(n || '?').trim().charAt(0) || '?').toUpperCase();
  const TONE = { Active: 'ok', Inactive: 'mute', OnLeave: 'warn', Pending: 'warn', 'In Progress': 'info', Completed: 'ok', Cancelled: 'bad', Low: 'mute', Medium: 'info', High: 'warn', Critical: 'bad' };
  const badge = (v) => `<span class="badge b-${TONE[v] || 'mute'}">${esc(v === 'OnLeave' ? 'On leave' : v)}</span>`;
  const empty = (icon, title, text) => `<div class="empty">${ic(icon)}<strong>${esc(title)}</strong>${esc(text)}</div>`;
  const head = (eyebrow, title, sub, actions = '') => `<div class="page-head"><div><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1><p>${esc(sub)}</p></div><div class="head-actions">${actions}</div></div>`;
  const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const opts = (list, sel, all) => (all ? `<option value="">${esc(all)}</option>` : '') + list.map((o) => { const v = typeof o === 'string' ? o : o.value; const l = typeof o === 'string' ? (o === 'OnLeave' ? 'On leave' : o) : o.label; return `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(l)}</option>`; }).join('');
  const errMsg = (e) => (e && e.message) || 'Something went wrong.';

  /* ---------- dialogs ---------- */
  function fieldHtml(f, v) {
    const id = 'f_' + f.name; const val = v ?? '';
    const base = `id="${id}" name="${f.name}" class="input"${f.required ? ' required aria-required="true"' : ''}`;
    let ctl;
    if (f.type === 'select') ctl = `<select ${base}>${opts(f.options, val, f.placeholder)}</select>`;
    else if (f.type === 'textarea') ctl = `<textarea ${base} rows="${f.rows || 3}">${esc(val)}</textarea>`;
    else if (f.type === 'readonly') ctl = `<input ${base} value="${esc(val)}" readonly>`;
    else ctl = `<input ${base} type="${f.type || 'text'}" value="${esc(val)}"${f.min !== undefined ? ` min="${f.min}"` : ''}${f.step ? ` step="${f.step}"` : ''}${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''}${f.autocomplete ? ` autocomplete="${f.autocomplete}"` : ''}>`;
    return `<div class="field c${f.col || 12}"><label for="${id}">${esc(f.label)}${f.required ? ' <span class="req" aria-hidden="true">*</span>' : ''}</label>${ctl}</div>`;
  }
  function formModal({ title, fields, values = {}, submit = 'Save', onSubmit, onChange }) {
    const d = $('#modal');
    d.innerHTML = `<form novalidate><header><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="Close">${ic('x')}</button></header><div class="body"><div class="alert err" role="alert" hidden></div><div class="form-grid">${fields.map((f) => fieldHtml(f, values[f.name])).join('')}</div></div><footer><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" type="submit">${esc(submit)}</button></footer></form>`;
    const form = $('form', d); const alertBox = $('.alert', d); const btn = $('[type=submit]', d);
    const show = (m) => { alertBox.textContent = m; alertBox.hidden = false; alertBox.scrollIntoView({ block: 'nearest' }); };
    d.onclick = (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); };
    if (onChange) form.addEventListener('input', () => onChange(form));
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); alertBox.hidden = true;
      const out = {};
      for (const f of fields) {
        const el = form.elements[f.name]; if (!el) continue;
        const v = el.value.trim();
        if (f.required && !v) { show(`${f.label} is required.`); el.focus(); return; }
        if (v && f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { show('Enter a valid email address.'); el.focus(); return; }
        if (v && f.minLength && v.length < f.minLength) { show(`${f.label} must be at least ${f.minLength} characters.`); el.focus(); return; }
        if (f.type !== 'readonly') out[f.name] = v;
      }
      btn.disabled = true;
      try { await onSubmit(out); d.close(); } catch (er) { show(errMsg(er)); btn.disabled = false; }
    });
    d.showModal();
    const first = form.querySelector('input:not([readonly]), select, textarea'); if (first) first.focus();
    if (onChange) onChange(form);
  }
  function confirmBox({ title, message, label = 'Delete', danger = true }) {
    return new Promise((resolve) => {
      const d = $('#confirm');
      d.innerHTML = `<form method="dialog"><header><h2>${esc(title)}</h2></header><div class="body">${esc(message)}</div><footer><button type="button" class="btn" value="no">Cancel</button><button type="button" class="btn ${danger ? 'danger' : 'primary'}" value="yes">${esc(label)}</button></footer></form>`;
      let result = false;
      d.onclose = () => resolve(result);
      d.onclick = (e) => { if (e.target === d) d.close(); const v = e.target.closest('button[value]'); if (v) { result = v.value === 'yes'; d.close(); } };
      d.showModal(); $('button[value=no]', d).focus();
    });
  }

  /* ---------- router ---------- */
  const NAV = [['dashboard', 'Overview', 'grid'], ['employees', 'Employees', 'users'], ['departments', 'Departments', 'building'], ['work', 'Work assignments', 'tasks'], ['history', 'Work history', 'clock'], ['reports', 'Reports', 'chart']];
  const TITLES = { dashboard: 'Overview', employees: 'Employees', departments: 'Departments', work: 'Work assignments', history: 'Work history', reports: 'Reports', profile: 'My profile' };
  let seq = 0;
  const live = (t) => t === seq;

  function shell() {
    const u = auth();
    $('#app').innerHTML = `<div class="shell"><aside class="sidebar" id="side" aria-label="Main"><div class="brand"><span class="brand-mark">${ic('grid')}</span>PeopleOps</div><div class="nav-label">WORKSPACE</div><nav>${NAV.map(([k, l, i]) => `<a class="nav-item" href="#/${k}" data-nav="${k}">${ic(i)}${l}</a>`).join('')}</nav><div class="side-bottom"><a class="nav-item" href="#/profile" data-nav="profile">${ic('user')}My profile</a><button class="nav-item" id="logout" type="button">${ic('logout')}Sign out</button></div></aside><div class="scrim" id="scrim"></div><div class="main"><header class="topbar"><div class="crumbs"><button class="icon-btn menu-btn" id="menu" aria-label="Open menu" type="button">${ic('menu')}</button>Operations <span aria-hidden="true">/</span> <strong id="crumb"></strong></div><div class="user-chip"><span class="avatar" id="chipAv">${esc(initial(u.displayName))}</span><span class="nm" id="chipNm">${esc(u.displayName)}</span></div></header><main class="page" id="view" tabindex="-1"></main></div></div>`;
    const side = $('#side'); const scrim = $('#scrim');
    const toggle = (o) => { side.classList.toggle('open', o); scrim.classList.toggle('open', o); };
    $('#menu').onclick = () => toggle(true); scrim.onclick = () => toggle(false); side.onclick = (e) => { if (e.target.closest('a')) toggle(false); };
    $('#logout').onclick = signOut;
  }
  async function signOut() { try { await api('POST', '/auth/logout'); } catch (_) { /* ignore */ } clearAuth(); location.hash = '#/login'; }
  function refreshChip() { const u = auth(); if (!u || !$('#chipNm')) return; $('#chipNm').textContent = u.displayName; $('#chipAv').textContent = initial(u.displayName); }

  const VIEWS = { dashboard, employees, departments, work, history, reports, profile };
  async function render() {
    const t = ++seq;
    let name = (location.hash.replace(/^#\/?/, '').split(/[/?]/)[0]) || 'dashboard';
    if (!auth()) { if (name !== 'login') { location.hash = '#/login'; return; } document.title = 'Sign in | PeopleOps'; return loginView(t); }
    if (name === 'login') { location.hash = '#/dashboard'; return; }
    if (!VIEWS[name]) { location.hash = '#/dashboard'; return; }
    if (!$('#view')) shell();
    document.title = `${TITLES[name]} | PeopleOps`;
    $('#crumb').textContent = TITLES[name];
    document.querySelectorAll('[data-nav]').forEach((a) => { const on = a.dataset.nav === name; a.classList.toggle('active', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const old = $('#view'); const el = old.cloneNode(false); old.replaceWith(el); el.innerHTML = '<div class="skeleton" aria-busy="true"></div>';
    window.scrollTo(0, 0);
    try { await VIEWS[name](el, t); } catch (e) { if (live(t)) el.innerHTML = `<div class="panel">${empty('alert', 'Unable to load this page', errMsg(e))}<div class="right"><button class="btn" onclick="location.reload()">Try again</button></div></div>`; }
  }

  /* ---------- login ---------- */
  async function loginView(t) {
    let hasUsers = true;
    try { hasUsers = (await api('GET', '/auth/status')).hasUsers; } catch (_) { /* default to login */ }
    if (!live(t)) return;
    const reg = !hasUsers;
    $('#app').innerHTML = `<div class="login"><div class="login-card"><div class="brand"><span class="brand-mark">${ic('grid')}</span>PeopleOps</div><h1>${reg ? 'Create your account' : 'Welcome back'}</h1><p class="lead">${reg ? 'Set up the first administrator account for this workspace.' : 'Sign in to manage your people and work.'}</p><div class="alert err" role="alert" hidden></div><form novalidate>${reg ? `<div class="field"><label for="displayName">Full name</label><input class="input" id="displayName" autocomplete="name"></div><div class="field"><label for="email">Email</label><input class="input" id="email" type="email" autocomplete="email"></div>` : ''}<div class="field"><label for="username">${reg ? 'Username' : 'Username or email'}</label><input class="input" id="username" autocomplete="username" autofocus></div><div class="field"><label for="password">Password</label><input class="input" id="password" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}"></div><button class="btn primary" type="submit">${reg ? 'Create account' : 'Sign in'} ${ic('arrow')}</button></form></div></div>`;
    const form = $('form'); const box = $('.alert');
    form.onsubmit = async (e) => {
      e.preventDefault(); box.hidden = true; const btn = $('button', form);
      const v = (id) => ($('#' + id, form) ? $('#' + id, form).value.trim() : '');
      const fail = (m) => { box.textContent = m; box.hidden = false; };
      if (!v('username') || !$('#password', form).value) return fail('Username and password are required.');
      btn.disabled = true;
      try {
        const password = $('#password', form).value;
        if (reg) await api('POST', '/auth/register', { username: v('username'), password, displayName: v('displayName'), email: v('email') });
        const u = await api('POST', '/auth/login', { usernameOrEmail: v('username'), password });
        setAuth(u); location.hash = '#/dashboard';
      } catch (er) { fail(errMsg(er)); btn.disabled = false; }
    };
  }

  /* ---------- dashboard ---------- */
  async function dashboard(el, t) {
    const d = await api('GET', '/dashboard'); if (!live(t)) return;
    const u = auth(); const h = new Date().getHours(); const greet = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    const first = String(u.displayName || '').split(' ')[0] || 'there';
    const pct = (n, total) => (total ? Math.round((n / total) * 100) : 0);
    const bar = (name, n, total, color) => `<div class="bar-row"><span class="name" title="${esc(name)}">${esc(name)}</span><span class="track"><span class="fill" style="width:${pct(n, total)}%;background:${color}"></span></span><b>${n}</b></div>`;
    const maxDept = Math.max(1, ...d.departmentSummary.map((x) => x.employeeCount));
    el.innerHTML = head(new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), `${greet}, ${first}`, 'Here is the latest pulse from your organization.', `<a class="btn primary" href="#/work" data-assign>${ic('plus')} Assign work</a>`) +
      `<div class="stats"><div class="stat"><div class="label">${ic('users')} Employees</div><div class="value">${d.totalEmployees}</div><div class="note">${d.activeEmployees} active</div></div>
      <div class="stat"><div class="label">${ic('building')} Departments</div><div class="value">${d.totalDepartments}</div><div class="note">Across the organization</div></div>
      <div class="stat"><div class="label">${ic('tasks')} Assignments</div><div class="value">${d.totalAssignedWorks}</div><div class="note">${d.inProgressWorks} in progress</div></div>
      <div class="stat ${d.overdueWorks ? 'alert-card' : ''}"><div class="label">${ic('alert')} Overdue</div><div class="value">${d.overdueWorks}</div><div class="note">${d.overdueWorks ? 'Need attention' : 'Everything on track'}</div></div></div>
      <div class="grid2"><div class="stack">
      <div class="panel flush"><div class="panel-head"><h2>Recently added employees</h2><a href="#/employees">View all</a></div>${d.recentEmployees.length ? `<div class="table-wrap"><table><thead><tr><th>Employee</th><th>Department</th><th>Status</th></tr></thead><tbody>${d.recentEmployees.map((e) => `<tr><td><div class="person"><span class="mini">${esc(initial(e.fullName))}</span>${esc(e.fullName)}</div></td><td>${esc(e.departmentName || '—')}</td><td>${badge(e.status)}</td></tr>`).join('')}</tbody></table></div>` : empty('users', 'No employees yet', 'Add employees to see them here.')}</div>
      <div class="panel flush"><div class="panel-head"><h2>Recent assignments</h2><a href="#/work">View all</a></div>${d.recentWorks.length ? `<div class="table-wrap"><table><thead><tr><th>Work</th><th>Employee</th><th>Status</th></tr></thead><tbody>${d.recentWorks.map((w) => `<tr><td>${esc(w.workTitle)}</td><td>${esc(w.employeeName)}</td><td>${badge(w.status)}</td></tr>`).join('')}</tbody></table></div>` : empty('tasks', 'No assignments yet', 'Assign work to see it here.')}</div></div>
      <div class="stack"><div class="panel"><div class="panel-head"><h2>Work status</h2><a href="#/work">Manage</a></div>${bar('Pending', d.pendingWorks, d.totalAssignedWorks, '#b7791f')}${bar('In progress', d.inProgressWorks, d.totalAssignedWorks, '#2b6cb0')}${bar('Completed', d.completedWorks, d.totalAssignedWorks, '#2f855a')}${bar('Cancelled', d.cancelledWorks, d.totalAssignedWorks, '#c53030')}</div>
      <div class="panel"><div class="panel-head"><h2>Headcount by department</h2></div>${d.departmentSummary.length ? d.departmentSummary.map((x) => bar(x.departmentName, x.employeeCount, maxDept, 'var(--accent)')).join('') : empty('building', 'No departments yet', 'Create a department first.')}</div></div></div>`;
  }

  /* ---------- pagination ---------- */
  const PAGE = 8;
  function pager(total, page) {
    const pages = Math.max(1, Math.ceil(total / PAGE)); const from = total ? (page - 1) * PAGE + 1 : 0; const to = Math.min(total, page * PAGE);
    return `<div class="pager"><span>Showing ${from}–${to} of ${total}</span><div><button class="btn sm" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>Previous</button><span>Page ${page} of ${pages}</span><button class="btn sm" data-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>Next</button></div></div>`;
  }
  const actions = (name) => `<div class="row-actions"><button class="btn sm" data-edit title="Edit" aria-label="Edit ${esc(name)}">${ic('edit')}</button><button class="btn sm text-bad" data-del title="Delete" aria-label="Delete ${esc(name)}">${ic('trash')}</button></div>`;

  /* generic list page: filters, paging, CRUD wiring */
  function listPage(el, { filters, fetchRows, rowHtml, headers, emptyHtml, paged = true, onEdit, onDelete, onAdd, idKey }) {
    let rows = []; let page = 1; let n = 0;
    const tbl = $('#tbl', el);
    const draw = () => {
      if (!rows.length) { tbl.innerHTML = emptyHtml(filters()); return; }
      const slice = paged ? rows.slice((page - 1) * PAGE, page * PAGE) : rows;
      tbl.innerHTML = `<div class="table-wrap"><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${slice.map((r) => `<tr data-id="${esc(r[idKey])}">${rowHtml(r)}</tr>`).join('')}</tbody></table></div>${paged ? pager(rows.length, page) : ''}`;
    };
    const load = async (reset = true) => {
      const my = ++n;
      try { const r = await fetchRows(filters()); if (my !== n) return; rows = r; const pages = Math.max(1, Math.ceil(rows.length / PAGE)); page = reset ? 1 : Math.min(page, pages); draw(); } catch (e) { if (my === n) tbl.innerHTML = empty('alert', 'Unable to load data', errMsg(e)); }
    };
    const find = (e) => { const tr = e.target.closest('tr[data-id]'); return tr && rows.find((r) => String(r[idKey]) === tr.dataset.id); };
    el.addEventListener('click', async (e) => {
      const pg = e.target.closest('[data-page]'); if (pg && !pg.disabled) { page = Number(pg.dataset.page); draw(); return; }
      if (e.target.closest('[data-add]')) { e.preventDefault(); onAdd(() => load(false)); return; }
      const row = find(e); if (!row) return;
      if (e.target.closest('[data-edit]')) onEdit(row, () => load(false));
      if (e.target.closest('[data-del]')) onDelete(row, () => load(false));
    });
    const onFilter = debounce(() => load(true), 200);
    $('.toolbar', el).addEventListener('input', (e) => { if (e.target.tagName !== 'SELECT') onFilter(); });
    $('.toolbar', el).addEventListener('change', (e) => { if (e.target.tagName === 'SELECT') load(true); });
    return load;
  }
  const fv = (el) => () => Object.fromEntries([...el.querySelectorAll('.toolbar [name]')].map((i) => [i.name, i.value.trim()]));
  const search = (ph) => `<div class="search">${ic('search')}<input class="input" name="search" type="search" placeholder="${esc(ph)}" aria-label="${esc(ph)}"></div>`;
  const sel = (name, label, optionsHtml) => `<select class="input" name="${name}" aria-label="${esc(label)}">${optionsHtml}</select>`;
  const EMP_STATUS = ['Active', 'Inactive', 'OnLeave']; const WORK_STATUS = ['Pending', 'In Progress', 'Completed', 'Cancelled']; const PRIORITY = ['Low', 'Medium', 'High', 'Critical'];

  /* ---------- employees ---------- */
  async function employees(el, t) {
    const deps = await api('GET', '/departments'); if (!live(t)) return;
    const depOpts = deps.map((d) => ({ value: d.departmentId, label: d.departmentName }));
    el.innerHTML = head('People directory', 'Employees', 'Manage employee records and organizational details.', `<button class="btn primary" data-add>${ic('plus')} Add employee</button>`) +
      `<div class="toolbar">${search('Search by name, email or designation')}${sel('departmentId', 'Department', opts(depOpts, '', 'All departments'))}${sel('status', 'Status', opts(EMP_STATUS, '', 'All statuses'))}</div><div class="panel flush" id="tbl"></div>`;
    const fields = () => [
      { name: 'fullName', label: 'Full name', required: true, col: 6, autocomplete: 'off' }, { name: 'email', label: 'Email', type: 'email', required: true, col: 6 },
      { name: 'phoneNumber', label: 'Phone number', type: 'tel', col: 4 }, { name: 'gender', label: 'Gender', type: 'select', options: ['Female', 'Male', 'Non-binary', 'Prefer not to say'], placeholder: 'Select', col: 4 }, { name: 'dateOfBirth', label: 'Date of birth', type: 'date', col: 4 },
      { name: 'departmentId', label: 'Department', type: 'select', options: depOpts, placeholder: 'Select department', required: true, col: 6 }, { name: 'designation', label: 'Designation', col: 6 },
      { name: 'joiningDate', label: 'Joining date', type: 'date', col: 4 }, { name: 'salary', label: 'Salary', type: 'number', min: 0, step: 'any', col: 4 }, { name: 'status', label: 'Status', type: 'select', options: EMP_STATUS, col: 4 },
      { name: 'address', label: 'Address', type: 'textarea', rows: 2 }, { name: 'profilePhoto', label: 'Profile photo URL', placeholder: 'Optional' }];
    const form = (item, done) => formModal({ title: item ? 'Edit employee' : 'Add employee', fields: fields(), values: item || { status: 'Active' }, submit: item ? 'Save changes' : 'Add employee', onSubmit: async (v) => { if (item) await api('PUT', '/employees/' + item.employeeId, v); else await api('POST', '/employees', v); toast(item ? 'Employee updated.' : 'Employee added.'); done(); } });
    listPage(el, {
      idKey: 'employeeId', filters: fv(el), fetchRows: (f) => api('GET', '/employees' + qs(f)),
      headers: ['Employee', 'Department', 'Designation', 'Phone', 'Status', '<span class="sr">Actions</span>'],
      rowHtml: (e) => `<td><div class="person"><span class="mini">${esc(initial(e.fullName))}</span><div>${esc(e.fullName)}<small>${esc(e.email)}</small></div></div></td><td>${esc(e.departmentName || '—')}</td><td>${esc(e.designation || '—')}</td><td>${esc(e.phoneNumber || '—')}</td><td>${badge(e.status)}</td><td>${actions(e.fullName)}</td>`,
      emptyHtml: (f) => (Object.values(f).some(Boolean) ? empty('search', 'No matching employees', 'Try a different search or clear the filters.') : empty('users', 'No employee records yet', deps.length ? 'Use Add employee to create the first record.' : 'Create a department first, then add employees.')),
      onAdd: (done) => { if (!deps.length) { toast('Create a department before adding employees.', true); location.hash = '#/departments'; return; } form(null, done); },
      onEdit: (row, done) => form(row, done),
      onDelete: async (row, done) => {
        if (!(await confirmBox({ title: 'Delete employee', message: `Delete ${row.fullName}? This cannot be undone.` }))) return;
        try { await api('DELETE', '/employees/' + row.employeeId); } catch (e) {
          if (e.status !== 409) return toast(errMsg(e), true);
          if (!(await confirmBox({ title: 'Employee has work history', message: `${row.fullName} has assigned work. Their assignments stay in history under their name. Delete anyway?`, label: 'Delete anyway' }))) return;
          try { await api('DELETE', '/employees/' + row.employeeId + '?force=true'); } catch (e2) { return toast(errMsg(e2), true); }
        }
        toast('Employee deleted.'); done();
      }
    })();
  }

  /* ---------- departments ---------- */
  async function departments(el, t) {
    el.innerHTML = head('Organization structure', 'Departments', 'Keep teams, managers, and employee counts organized.', `<button class="btn primary" data-add>${ic('plus')} Add department</button>`) +
      `<div class="toolbar">${search('Search departments or managers')}</div><div class="panel flush" id="tbl"></div>`;
    const form = (item, done) => formModal({
      title: item ? 'Edit department' : 'Add department', submit: item ? 'Save changes' : 'Add department', values: item || { status: 'Active' },
      fields: [{ name: 'departmentName', label: 'Department name', required: true, col: 6 }, { name: 'managerName', label: 'Manager', col: 6 }, { name: 'description', label: 'Description', type: 'textarea' }, { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'], col: 6 }],
      onSubmit: async (v) => { if (item) await api('PUT', '/departments/' + item.departmentId, v); else await api('POST', '/departments', v); toast(item ? 'Department updated.' : 'Department added.'); done(); }
    });
    const load = listPage(el, {
      idKey: 'departmentId', filters: fv(el), paged: false, fetchRows: (f) => api('GET', '/departments' + qs(f)),
      headers: ['Department', 'Description', 'Manager', 'Employees', 'Status', '<span class="sr">Actions</span>'],
      rowHtml: (d) => `<td><strong>${esc(d.departmentName)}</strong></td><td><span class="cell-sub" style="color:inherit;font-size:inherit">${esc(d.description || '—')}</span></td><td>${esc(d.managerName || 'Not assigned')}</td><td>${d.employeeCount}</td><td>${badge(d.status)}</td><td>${actions(d.departmentName)}</td>`,
      emptyHtml: (f) => (Object.values(f).some(Boolean) ? empty('search', 'No matching departments', 'Try a different search.') : empty('building', 'No departments yet', 'Add a department to start building your organization.')),
      onAdd: (done) => form(null, done), onEdit: (row, done) => form(row, done),
      onDelete: async (row, done) => {
        if (row.employeeCount) return toast('Move or remove its employees before deleting this department.', true);
        if (!(await confirmBox({ title: 'Delete department', message: `Delete ${row.departmentName}? This cannot be undone.` }))) return;
        try { await api('DELETE', '/departments/' + row.departmentId); toast('Department deleted.'); done(); } catch (e) { toast(errMsg(e), true); }
      }
    });
    if (live(t)) load();
  }

  /* ---------- work ---------- */
  const daysBetween = (s, e) => (s && e && e >= s ? Math.round((Date.parse(e) - Date.parse(s)) / 86400000) + 1 : null);
  async function work(el, t) {
    const [emps, deps] = await Promise.all([api('GET', '/employees'), api('GET', '/departments')]); if (!live(t)) return;
    const empOpts = emps.map((e) => ({ value: e.employeeId, label: e.fullName }));
    el.innerHTML = head('Delivery board', 'Work assignments', 'Assign, track, and update work across your organization.', `<button class="btn primary" data-add>${ic('plus')} Assign work</button>`) +
      `<div class="toolbar">${search('Search title or employee')}${sel('employeeId', 'Employee', opts(empOpts, '', 'All employees'))}${sel('departmentId', 'Department', opts(deps.map((d) => ({ value: d.departmentId, label: d.departmentName })), '', 'All departments'))}${sel('priority', 'Priority', opts(PRIORITY, '', 'All priorities'))}${sel('status', 'Status', opts(WORK_STATUS, '', 'All statuses'))}</div><div class="panel flush" id="tbl"></div>`;
    const form = (item, done) => formModal({
      title: item ? 'Edit assignment' : 'Assign work', submit: item ? 'Save changes' : 'Assign work', values: item || { priority: 'Medium', status: 'Pending' },
      fields: [{ name: 'employeeId', label: 'Employee', type: 'select', options: empOpts, placeholder: 'Choose employee', required: true, col: 6 }, { name: 'workTitle', label: 'Work title', required: true, col: 6 }, { name: 'workDescription', label: 'Description', type: 'textarea', rows: 2 },
        { name: 'priority', label: 'Priority', type: 'select', options: PRIORITY, col: 4 }, { name: 'startDate', label: 'Start date', type: 'date', required: true, col: 4 }, { name: 'endDate', label: 'End date', type: 'date', col: 4 },
        { name: 'status', label: 'Status', type: 'select', options: WORK_STATUS, col: 6 }, { name: '_dur', label: 'Calculated duration', type: 'readonly', col: 6 }],
      onChange: (f) => { const s = f.elements.startDate.value; const e = f.elements.endDate.value; const d = daysBetween(s, e); f.elements._dur.value = e && s && e < s ? 'End is before start' : d ? `${d} day${d > 1 ? 's' : ''}` : 'Ongoing'; },
      onSubmit: async (v) => { if (item) await api('PUT', '/work-assignments/' + item.workId, v); else await api('POST', '/work-assignments', v); toast(item ? 'Assignment updated.' : 'Work assigned.'); done(); }
    });
    const load = listPage(el, {
      idKey: 'workId', filters: fv(el), fetchRows: (f) => api('GET', '/work-assignments' + qs(f)),
      headers: ['Work', 'Employee', 'Priority', 'Dates', 'Duration', 'Status', '<span class="sr">Actions</span>'],
      rowHtml: (w) => `<td><strong>${esc(w.workTitle)}</strong><span class="cell-sub">${esc(w.workDescription || 'No description')}</span></td><td>${esc(w.employeeName)}</td><td>${badge(w.priority)}</td><td>${esc(dates(w))}</td><td>${esc(dur(w))}</td><td>${badge(w.status)}${w.overdue ? '<span class="cell-sub" style="color:var(--bad);font-weight:600">Overdue</span>' : ''}</td><td>${actions(w.workTitle)}</td>`,
      emptyHtml: (f) => (Object.values(f).some(Boolean) ? empty('search', 'No matching assignments', 'Try a different search or clear the filters.') : empty('tasks', 'No work assignments yet', emps.length ? 'Assign work to see it here.' : 'Add an employee first, then assign work.')),
      onAdd: (done) => { if (!emps.length) { toast('Add an employee before assigning work.', true); location.hash = '#/employees'; return; } form(null, done); },
      onEdit: (row, done) => form(row, done),
      onDelete: async (row, done) => {
        if (!(await confirmBox({ title: 'Delete assignment', message: `Delete “${row.workTitle}”? This cannot be undone.` }))) return;
        try { await api('DELETE', '/work-assignments/' + row.workId); toast('Assignment deleted.'); done(); } catch (e) { toast(errMsg(e), true); }
      }
    });
    if (live(t)) load();
  }

  /* ---------- history ---------- */
  async function history(el, t) {
    const emps = await api('GET', '/employees'); if (!live(t)) return;
    el.innerHTML = head('Employee timeline', 'Work history', 'Review delivery history and working days by employee.') +
      `<div class="panel" style="margin-bottom:24px"><div class="form-grid"><div class="field c6"><label for="hEmp">Select employee</label><select class="input" id="hEmp">${opts(emps.map((e) => ({ value: e.employeeId, label: e.fullName })), '', 'Choose an employee')}</select></div><div class="field c6"><label for="hSt">Filter status</label><select class="input" id="hSt">${opts(WORK_STATUS, '', 'All statuses')}</select></div></div></div><div id="hOut">${`<div class="panel">${empty('user', emps.length ? 'Select an employee to view history' : 'No employees yet', emps.length ? 'Their assignments will appear here.' : 'Add employees first.')}</div>`}</div>`;
    let all = []; let n = 0;
    const draw = () => {
      const st = $('#hSt', el).value; const items = all.filter((w) => !st || w.status === st); const c = (s) => all.filter((w) => w.status === s).length;
      $('#hOut', el).innerHTML = `<div class="metrics"><div><small>Total assigned</small><strong>${all.length}</strong></div><div><small>Completed</small><strong>${c('Completed')}</strong></div><div><small>Pending</small><strong>${c('Pending')}</strong></div><div><small>Total working days</small><strong>${all.reduce((s, w) => s + (w.workDuration || 0), 0)}</strong></div></div><div class="panel flush">${items.length ? `<div class="table-wrap"><table><thead><tr><th>Work</th><th>Dates</th><th>Duration</th><th>Priority</th><th>Status</th></tr></thead><tbody>${items.map((w) => `<tr><td><strong>${esc(w.workTitle)}</strong><span class="cell-sub">${esc(w.workDescription || 'No description')}</span></td><td>${esc(dates(w))}</td><td>${esc(dur(w))}</td><td>${badge(w.priority)}</td><td>${badge(w.status)}</td></tr>`).join('')}</tbody></table></div>` : empty('clock', 'No work history found', all.length ? 'No assignments match this status.' : 'This employee has no assigned work yet.')}</div>`;
    };
    $('#hEmp', el).onchange = async (e) => {
      const id = e.target.value; const my = ++n;
      if (!id) { $('#hOut', el).innerHTML = `<div class="panel">${empty('user', 'Select an employee to view history', 'Their assignments will appear here.')}</div>`; return; }
      try { const r = await api('GET', '/work-assignments/history/' + encodeURIComponent(id)); if (my !== n) return; all = r; draw(); } catch (er) { toast(errMsg(er), true); }
    };
    $('#hSt', el).onchange = () => { if ($('#hEmp', el).value) draw(); };
  }

  /* ---------- reports ---------- */
  const REPORTS = [['employee-work', 'Employee-wise work'], ['department-employees', 'Department-wise employees'], ['headcount', 'Employee directory'], ['pending', 'Pending work'], ['completed', 'Completed work'], ['overdue', 'Overdue work'], ['duration', 'Work duration']];
  async function reports(el, t) {
    el.innerHTML = head('Insights', 'Reports', 'Turn operational data into a clear view of performance.', `<button class="btn" id="exp">${ic('download')} Export CSV</button><button class="btn primary" id="prt">${ic('print')} Print</button>`) +
      `<div class="toolbar"><select class="input" id="kind" aria-label="Report" style="flex-basis:280px">${opts(REPORTS.map(([value, label]) => ({ value, label })), 'employee-work')}</select></div><div class="panel flush" id="rep"></div>`;
    let data = { columns: [], rows: [] }; let n = 0;
    const cell = (v) => (v === null || v === undefined || v === '' ? '—' : esc(v));
    const load = async () => {
      const my = ++n; const kind = $('#kind', el).value;
      try { const r = await api('GET', '/reports/' + kind); if (my !== n) return; data = r; } catch (e) { return ($('#rep', el).innerHTML = empty('alert', 'Unable to load report', errMsg(e))); }
      $('#rep', el).innerHTML = data.rows.length ? `<div class="table-wrap"><table><thead><tr>${data.columns.map((c) => `<th>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${data.rows.map((r) => `<tr>${data.columns.map((c) => `<td>${c.key === 'status' || c.key === 'priority' ? badge(r[c.key]) : cell(c.key.endsWith('Date') ? fmtDate(r[c.key]) : r[c.key])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : empty('chart', 'No report data found', 'Reports will populate as records are added.');
    };
    $('#kind', el).onchange = load;
    $('#prt', el).onclick = () => window.print();
    $('#exp', el).onclick = () => {
      if (!data.rows.length) return toast('Nothing to export for this report.', true);
      const safe = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
      const csv = [data.columns.map((c) => safe(c.label)).join(','), ...data.rows.map((r) => data.columns.map((c) => safe(r[c.key])).join(','))].join('\r\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })); a.download = $('#kind', el).value + '-report.csv'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    if (live(t)) load();
  }

  /* ---------- profile ---------- */
  async function profile(el, t) {
    const me = await api('GET', '/profile'); if (!live(t)) return;
    const draw = (u) => {
      el.innerHTML = head('Account', 'My profile', 'Manage your workspace account.', `<button class="btn" id="addAdmin">${ic('plus')} Add administrator</button><button class="btn" id="out">${ic('logout')} Sign out</button>`) +
        `<div class="stack" style="max-width:680px"><div class="panel"><div style="display:flex;align-items:center;gap:16px;margin-bottom:20px"><span class="avatar lg">${esc(initial(u.displayName))}</span><div><h2 style="font-size:20px">${esc(u.displayName)}</h2><span class="muted">Administrator · @${esc(u.username)}</span></div></div><div class="alert ok" role="status" id="pOk" hidden></div><div class="alert err" role="alert" id="pErr" hidden></div><form id="pf" novalidate><div class="form-grid"><div class="field c6"><label for="dn">Full name <span class="req">*</span></label><input class="input" id="dn" value="${esc(u.displayName)}"></div><div class="field c6"><label for="em">Email</label><input class="input" id="em" type="email" value="${esc(u.email)}"></div><div class="field c12"><label for="ct">Contact information</label><input class="input" id="ct" value="${esc(u.contact)}"></div><div class="field c12"><button class="btn primary" type="submit" style="justify-self:start">Save profile</button></div></div></form></div>
        <div class="panel"><div class="panel-head"><h2>Change password</h2></div><div class="alert ok" role="status" id="wOk" hidden></div><div class="alert err" role="alert" id="wErr" hidden></div><form id="pw" novalidate><div class="form-grid"><div class="field c6"><label for="cur">Current password</label><input class="input" id="cur" type="password" autocomplete="current-password"></div><div class="field c6"><label for="nw">New password (min. 6 characters)</label><input class="input" id="nw" type="password" autocomplete="new-password"></div><div class="field c12"><button class="btn primary" type="submit" style="justify-self:start">Update password</button></div></div></form></div></div>`;
      const flash = (ok, err, msg, good) => { $(ok, el).hidden = !good; $(err, el).hidden = good; (good ? $(ok, el) : $(err, el)).textContent = msg; };
      $('#out', el).onclick = signOut;
      $('#addAdmin', el).onclick = () => formModal({ title: 'Add administrator', submit: 'Create account', fields: [{ name: 'displayName', label: 'Full name', required: true, col: 6 }, { name: 'email', label: 'Email', type: 'email', col: 6 }, { name: 'username', label: 'Username', required: true, minLength: 3, col: 6 }, { name: 'password', label: 'Temporary password', type: 'password', required: true, minLength: 6, col: 6, autocomplete: 'new-password' }], onSubmit: async (v) => { await api('POST', '/auth/register', v); toast('Administrator account created.'); } });
      $('#pf', el).onsubmit = async (e) => {
        e.preventDefault();
        try { const nu = await api('PUT', '/profile', { displayName: $('#dn', el).value, email: $('#em', el).value, contact: $('#ct', el).value }); setAuth({ ...auth(), ...nu }); refreshChip(); draw(nu); flash('#pOk', '#pErr', 'Profile updated.', true); } catch (er) { flash('#pOk', '#pErr', errMsg(er), false); }
      };
      $('#pw', el).onsubmit = async (e) => {
        e.preventDefault();
        if (!$('#cur', el).value || !$('#nw', el).value) return flash('#wOk', '#wErr', 'Both password fields are required.', false);
        try { await api('POST', '/profile/password', { current: $('#cur', el).value, next: $('#nw', el).value }); $('#pw', el).reset(); flash('#wOk', '#wErr', 'Password updated successfully.', true); } catch (er) { flash('#wOk', '#wErr', errMsg(er), false); }
      };
    };
    draw(me);
  }

  window.addEventListener('hashchange', render);
  render();
})();
