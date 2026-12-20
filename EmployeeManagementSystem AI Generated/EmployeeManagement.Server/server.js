'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT || 5180);
const HOST = process.env.HOST || 'localhost';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const WEB_DIR = path.resolve(__dirname, '..', 'EmployeeManagement.Web');
const SESSION_MS = 24 * 3600 * 1000;
const files = { users: 'users.json', employees: 'employees.json', departments: 'departments.json', works: 'work.json' };
const sessions = new Map();

const EMP_STATUS = ['Active', 'Inactive', 'OnLeave'];
const DEP_STATUS = ['Active', 'Inactive'];
const WORK_STATUS = ['Pending', 'In Progress', 'Completed', 'Cancelled'];
const PRIORITY = ['Low', 'Medium', 'High', 'Critical'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

fs.mkdirSync(DATA_DIR, { recursive: true });
Object.values(files).forEach((f) => { const t = path.join(DATA_DIR, f); if (!fs.existsSync(t)) fs.writeFileSync(t, '[]'); });

const read = (name) => { try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR, files[name]), 'utf8')) || []; } catch (_) { return []; } };
const write = (name, value) => { const t = path.join(DATA_DIR, files[name]); const tmp = t + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(value, null, 2)); fs.renameSync(tmp, t); return value; };
const nextId = (prefix, list, field) => `${prefix}${String(list.reduce((m, i) => Math.max(m, parseInt(String(i[field] || '').replace(/\D/g, ''), 10) || 0), 0) + 1).padStart(4, '0')}`;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const days = (s, e) => (!s || !e ? null : Math.max(1, Math.round((Date.parse(e) - Date.parse(s)) / 86400000) + 1));
const str = (v) => (v === undefined || v === null ? '' : String(v).trim());
const hash = (pw, salt = crypto.randomBytes(16).toString('hex')) => `${salt}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
const verify = (pw, stored) => { const [salt, h] = String(stored || '').split(':'); if (!salt || !h) return false; const a = Buffer.from(h, 'hex'); const b = crypto.scryptSync(pw, salt, 64); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const publicUser = ({ passwordHash, ...u }) => u;

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const bad = (m) => new HttpError(400, m);

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(status === 204 || body === undefined ? undefined : JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let text = ''; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > 1e6) { reject(new HttpError(413, 'Request too large.')); req.destroy(); return; } text += c; });
    req.on('end', () => { try { resolve(text ? JSON.parse(text) : {}); } catch (_) { reject(bad('Request body must be valid JSON.')); } });
    req.on('error', reject);
  });
}

function deptName(departments, id) { const d = departments.find((x) => x.departmentId === id); return d ? d.departmentName : ''; }
function listEmployees() { const ds = read('departments'); return read('employees').map((e) => ({ ...e, departmentName: deptName(ds, e.departmentId) })); }
function listDepartments() { const es = read('employees'); return read('departments').map((d) => ({ ...d, employeeCount: es.filter((e) => e.departmentId === d.departmentId).length })); }
function listWorks() {
  const es = read('employees'); const ds = read('departments'); const t = today();
  return read('works').map((w) => {
    const e = es.find((x) => x.employeeId === w.employeeId);
    return { ...w, employeeName: e ? e.fullName : w.employeeName || 'Removed employee', departmentId: e ? e.departmentId : w.departmentId || '', departmentName: e ? deptName(ds, e.departmentId) : '', overdue: !['Completed', 'Cancelled'].includes(w.status) && !!w.endDate && w.endDate < t };
  });
}
const has = (hay, term) => !term || String(hay || '').toLowerCase().includes(term.toLowerCase());
const eq = (v, x) => !x || String(v || '') === x;

const resources = {
  employees: {
    key: 'employeeId', prefix: 'EMP-', list: listEmployees,
    filter: (i, q) => (has(i.fullName, q.search) || has(i.email, q.search) || has(i.designation, q.search)) && eq(i.departmentId, q.departmentId) && eq(i.status, q.status),
    clean(d, current) {
      const o = { fullName: str(d.fullName), email: str(d.email).toLowerCase(), phoneNumber: str(d.phoneNumber), gender: str(d.gender), dateOfBirth: str(d.dateOfBirth), departmentId: str(d.departmentId), designation: str(d.designation), joiningDate: str(d.joiningDate), salary: d.salary === '' || d.salary === null || d.salary === undefined ? null : Number(d.salary), address: str(d.address), profilePhoto: str(d.profilePhoto), status: str(d.status) || 'Active' };
      if (!o.fullName) throw bad('Full name is required.');
      if (!EMAIL_RE.test(o.email)) throw bad('A valid email is required.');
      if (!read('departments').some((x) => x.departmentId === o.departmentId)) throw bad('Choose a valid department.');
      if (!EMP_STATUS.includes(o.status)) throw bad('Invalid status.');
      if (o.salary !== null && (!Number.isFinite(o.salary) || o.salary < 0)) throw bad('Salary must be a positive number.');
      for (const k of ['dateOfBirth', 'joiningDate']) if (o[k] && !DATE_RE.test(o[k])) throw bad('Dates must use YYYY-MM-DD.');
      if (read('employees').some((x) => x.email.toLowerCase() === o.email && x.employeeId !== (current && current.employeeId))) throw bad('An employee with this email already exists.');
      return o;
    },
    canDelete(id, q) {
      if (read('works').some((w) => w.employeeId === id) && q.force !== 'true') throw new HttpError(409, 'This employee has work history. Confirm to delete anyway.');
    }
  },
  departments: {
    key: 'departmentId', prefix: 'DEP-', list: listDepartments,
    filter: (i, q) => (has(i.departmentName, q.search) || has(i.managerName, q.search)) && eq(i.status, q.status),
    clean(d, current) {
      const o = { departmentName: str(d.departmentName), description: str(d.description), managerName: str(d.managerName), status: str(d.status) || 'Active' };
      if (!o.departmentName) throw bad('Department name is required.');
      if (!DEP_STATUS.includes(o.status)) throw bad('Invalid status.');
      if (read('departments').some((x) => x.departmentName.toLowerCase() === o.departmentName.toLowerCase() && x.departmentId !== (current && current.departmentId))) throw bad('A department with this name already exists.');
      return o;
    },
    canDelete(id) { if (read('employees').some((e) => e.departmentId === id)) throw new HttpError(409, 'Department still has employees.'); }
  },
  works: {
    key: 'workId', prefix: 'WRK-', list: listWorks,
    filter: (i, q) => (has(i.workTitle, q.search) || has(i.employeeName, q.search)) && eq(i.employeeId, q.employeeId) && eq(i.departmentId, q.departmentId) && eq(i.status, q.status) && eq(i.priority, q.priority) && (q.overdue !== 'true' || i.overdue),
    clean(d, current, user) {
      const o = { employeeId: str(d.employeeId), workTitle: str(d.workTitle), workDescription: str(d.workDescription), priority: str(d.priority) || 'Medium', status: str(d.status) || 'Pending', startDate: str(d.startDate), endDate: str(d.endDate) };
      const emp = read('employees').find((e) => e.employeeId === o.employeeId);
      if (!emp) throw bad('Choose a valid employee.');
      if (!o.workTitle) throw bad('Work title is required.');
      if (!DATE_RE.test(o.startDate)) throw bad('Start date is required.');
      if (o.endDate && !DATE_RE.test(o.endDate)) throw bad('End date is invalid.');
      if (o.endDate && o.endDate < o.startDate) throw bad('End date cannot be earlier than start date.');
      if (!PRIORITY.includes(o.priority)) throw bad('Invalid priority.');
      if (!WORK_STATUS.includes(o.status)) throw bad('Invalid status.');
      o.employeeName = emp.fullName; o.workDuration = days(o.startDate, o.endDate);
      o.assignedBy = (current && current.assignedBy) || user.username;
      return o;
    },
    canDelete() {}
  }
};

function crud(req, res, name, id, q, data, user) {
  const r = resources[name];
  if (req.method === 'GET') {
    if (id) { const f = r.list().find((i) => i[r.key] === id); if (!f) throw new HttpError(404, 'Record not found.'); return send(res, 200, f); }
    return send(res, 200, r.list().filter((i) => r.filter(i, q)));
  }
  const stored = read(name);
  if (req.method === 'POST' && !id) {
    const item = { [r.key]: nextId(r.prefix, stored, r.key), ...r.clean(data, null, user), createdDate: new Date().toISOString(), updatedDate: new Date().toISOString() };
    write(name, [...stored, item]); return send(res, 201, item);
  }
  if (!id) throw new HttpError(405, 'Method not allowed.');
  const index = stored.findIndex((i) => i[r.key] === id);
  if (index < 0) throw new HttpError(404, 'Record not found.');
  if (req.method === 'PUT') {
    const item = { ...stored[index], ...r.clean({ ...stored[index], ...data }, stored[index], user), [r.key]: id, updatedDate: new Date().toISOString() };
    stored[index] = item; write(name, stored); return send(res, 200, item);
  }
  if (req.method === 'DELETE') { r.canDelete(id, q); stored.splice(index, 1); write(name, stored); return send(res, 204); }
  throw new HttpError(405, 'Method not allowed.');
}

function dashboard() {
  const employees = listEmployees(); const departments = listDepartments(); const works = listWorks();
  const count = (s) => works.filter((w) => w.status === s).length;
  return {
    totalEmployees: employees.length, activeEmployees: employees.filter((e) => e.status === 'Active').length, totalDepartments: departments.length, totalAssignedWorks: works.length,
    pendingWorks: count('Pending'), inProgressWorks: count('In Progress'), completedWorks: count('Completed'), cancelledWorks: count('Cancelled'), overdueWorks: works.filter((w) => w.overdue).length,
    recentEmployees: employees.slice().sort((a, b) => String(b.createdDate).localeCompare(String(a.createdDate))).slice(0, 5),
    recentWorks: works.slice().sort((a, b) => String(b.createdDate).localeCompare(String(a.createdDate))).slice(0, 5),
    departmentSummary: departments.map((d) => ({ departmentName: d.departmentName, employeeCount: d.employeeCount }))
  };
}

function report(kind) {
  const employees = listEmployees(); const departments = listDepartments(); const works = listWorks();
  const workCols = [['workTitle', 'Work'], ['employeeName', 'Employee'], ['departmentName', 'Department'], ['priority', 'Priority'], ['status', 'Status'], ['startDate', 'Start'], ['endDate', 'End']];
  const mk = (cols, rows) => ({ columns: cols.map(([key, label]) => ({ key, label })), rows });
  switch (kind) {
    case 'employee-work': return mk(workCols, works.slice().sort((a, b) => a.employeeName.localeCompare(b.employeeName)));
    case 'department-employees': return mk([['departmentName', 'Department'], ['managerName', 'Manager'], ['employeeCount', 'Employees'], ['status', 'Status']], departments.map((d) => ({ ...d, managerName: d.managerName || 'Not assigned' })));
    case 'pending': return mk(workCols, works.filter((w) => w.status === 'Pending'));
    case 'completed': return mk(workCols, works.filter((w) => w.status === 'Completed'));
    case 'overdue': return mk(workCols, works.filter((w) => w.overdue));
    case 'duration': return mk([['employeeName', 'Employee'], ['workTitle', 'Work'], ['duration', 'Duration'], ['status', 'Status']], works.map((w) => ({ ...w, duration: w.workDuration ? `${w.workDuration} day${w.workDuration > 1 ? 's' : ''}` : 'Ongoing' })));
    case 'headcount': return mk([['fullName', 'Employee'], ['departmentName', 'Department'], ['designation', 'Designation'], ['status', 'Status']], employees);
    default: throw new HttpError(404, 'Report not found.');
  }
}

function startSession(user) {
  const token = crypto.randomBytes(32).toString('hex'); const expiresAt = Date.now() + SESSION_MS;
  sessions.set(token, { userId: user.userId, expiresAt }); return { token, expiresAt };
}
function authenticate(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const s = sessions.get(token);
  if (!s || s.expiresAt < Date.now()) { sessions.delete(token); throw new HttpError(401, 'Your session has expired. Please sign in again.'); }
  const user = read('users').find((u) => u.userId === s.userId);
  if (!user) throw new HttpError(401, 'Account no longer exists.');
  return { user, token };
}

async function api(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean).slice(1);
  const q = Object.fromEntries(url.searchParams);
  const data = ['GET', 'DELETE', 'HEAD'].includes(req.method) ? {} : await readBody(req);
  const [a, b, c] = parts;

  if (a === 'health') return send(res, 200, { status: 'ok', storage: 'json-files' });
  if (a === 'auth' && b === 'register' && req.method === 'POST') {
    const username = str(data.username); const password = String(data.password || ''); const email = str(data.email).toLowerCase();
    if (username.length < 3) throw bad('Username must be at least 3 characters.');
    if (password.length < 6) throw bad('Password must be at least 6 characters.');
    if (email && !EMAIL_RE.test(email)) throw bad('Email is invalid.');
    const users = read('users');
    if (users.length) authenticate(req);
    if (users.some((u) => u.username.toLowerCase() === username.toLowerCase())) throw new HttpError(409, 'That username is already registered.');
    const displayName = str(data.displayName) || username;
    const user = { userId: nextId('USR-', users, 'userId'), username, displayName, fullName: displayName, email, contact: str(data.contact), passwordHash: hash(password), createdDate: new Date().toISOString() };
    write('users', [...users, user]); return send(res, 201, publicUser(user));
  }
  if (a === 'auth' && b === 'status' && req.method === 'GET') return send(res, 200, { hasUsers: read('users').length > 0 });
  if (a === 'auth' && b === 'login' && req.method === 'POST') {
    const id = str(data.usernameOrEmail || data.username).toLowerCase();
    const user = id && read('users').find((u) => u.username.toLowerCase() === id || (u.email && u.email.toLowerCase() === id));
    if (!user || !verify(String(data.password || ''), user.passwordHash)) throw new HttpError(401, 'Incorrect username or password.');
    return send(res, 200, { ...publicUser(user), ...startSession(user) });
  }

  const { user, token } = authenticate(req);
  if (a === 'auth' && b === 'logout' && req.method === 'POST') { sessions.delete(token); return send(res, 204); }
  if (a === 'dashboard' && req.method === 'GET') return send(res, 200, dashboard());
  if (a === 'reports' && req.method === 'GET') return send(res, 200, report(b));
  if (a === 'profile') {
    if (req.method === 'GET') return send(res, 200, publicUser(user));
    if (req.method === 'PUT' && !b) {
      const email = str(data.email).toLowerCase(); if (email && !EMAIL_RE.test(email)) throw bad('Email is invalid.');
      const displayName = str(data.displayName); if (!displayName) throw bad('Name is required.');
      const users = read('users'); const i = users.findIndex((u) => u.userId === user.userId);
      users[i] = { ...users[i], displayName, fullName: displayName, email, contact: str(data.contact) }; write('users', users); return send(res, 200, publicUser(users[i]));
    }
    if (req.method === 'POST' && b === 'password') {
      if (!verify(String(data.current || ''), user.passwordHash)) throw bad('Current password is incorrect.');
      if (String(data.next || '').length < 6) throw bad('New password must be at least 6 characters.');
      const users = read('users'); const i = users.findIndex((u) => u.userId === user.userId);
      users[i] = { ...users[i], passwordHash: hash(String(data.next)) }; write('users', users); return send(res, 204);
    }
  }
  if (a === 'work-assignments' && b === 'history' && c && req.method === 'GET') return send(res, 200, listWorks().filter((w) => w.employeeId === c));
  const name = { employees: 'employees', departments: 'departments', 'work-assignments': 'works' }[a];
  if (name) return crud(req, res, name, b, q, data, user);
  throw new HttpError(404, 'Route not found.');
}

function serveStatic(req, res, url) {
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); return res.end(); }
  let rel; try { rel = decodeURIComponent(url.pathname); } catch (_) { res.writeHead(400); return res.end(); }
  const file = path.resolve(WEB_DIR, '.' + (rel === '/' ? '/index.html' : rel));
  if (file !== WEB_DIR && !file.startsWith(WEB_DIR + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : buf);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return await api(req, res, url);
    return serveStatic(req, res, url);
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.status, { message: e.message });
    console.error(e); return send(res, 500, { message: 'Internal server error.' });
  }
});
server.listen(PORT, HOST, () => console.log(`PeopleOps running at http://${HOST}:${PORT}`));
