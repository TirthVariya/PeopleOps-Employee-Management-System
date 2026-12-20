const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT || 5180);
const HOST = process.env.HOST || 'localhost';
const DATA_DIR = path.join(__dirname, 'data');
const files = { users: 'users.json', employees: 'employees.json', departments: 'departments.json', works: 'work.json' };
const sessions = new Map();

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
Object.values(files).forEach((file) => {
  const target = path.join(DATA_DIR, file);
  if (!fs.existsSync(target)) fs.writeFileSync(target, '[]');
});

function read(name) { return JSON.parse(fs.readFileSync(path.join(DATA_DIR, files[name]), 'utf8')); }
function write(name, value) { fs.writeFileSync(path.join(DATA_DIR, files[name]), JSON.stringify(value, null, 2)); return value; }
function id(prefix, list, field) { const max = list.reduce((value, item) => Math.max(value, Number(String(item[field] || '').replace(/\D/g, '')) || 0), 0); return `${prefix}${String(max + 1).padStart(4, '0')}`; }
function duration(start, end) { if (!start || !end) return null; return Math.max(1, Math.floor((new Date(end) - new Date(start)) / 86400000) + 1); }
function passwordHash(password, salt = crypto.randomBytes(16).toString('hex')) { return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`; }
function passwordMatches(password, stored) { const [salt, hash] = String(stored).split(':'); if (!salt || !hash) return false; return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), crypto.scryptSync(password, salt, 64)); }
function cleanUser(user) { const { passwordHash: ignored, ...safe } = user; return safe; }
function json(res, status, body) { res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS' }); res.end(body === undefined ? '' : JSON.stringify(body)); }
function error(res, status, message) { json(res, status, { message }); }
function body(req) { return new Promise((resolve, reject) => { let text = ''; req.on('data', (chunk) => { text += chunk; if (text.length > 2e6) req.destroy(); }); req.on('end', () => { try { resolve(text ? JSON.parse(text) : {}); } catch (_) { reject(new Error('Request body must be valid JSON.')); } }); req.on('error', reject); }); }
function auth(req, res) { const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, ''); const user = sessions.get(token); if (!user) { error(res, 401, 'Authentication required.'); return null; } return user; }
function employeesWithDepartments() { const departments = read('departments'); return read('employees').map((employee) => ({ ...employee, departmentName: (departments.find((d) => d.departmentId === employee.departmentId) || {}).departmentName || '' })); }
function worksWithEmployees() { const employees = read('employees'); const departments = read('departments'); return read('works').map((work) => { const employee = employees.find((item) => item.employeeId === work.employeeId); return { ...work, employeeName: employee ? employee.fullName : work.employeeName || 'Unassigned', departmentId: employee ? employee.departmentId : work.departmentId, departmentName: employee ? (departments.find((d) => d.departmentId === employee.departmentId) || {}).departmentName || '' : '', overdue: work.status !== 'Completed' && work.status !== 'Cancelled' && work.endDate && new Date(work.endDate) < new Date() }; }); }
function matches(value, expected) { return !expected || String(value || '').toLowerCase() === String(expected).toLowerCase(); }
function search(value, term) { return !term || String(value || '').toLowerCase().includes(String(term).toLowerCase()); }

async function route(req, res) {
  if (req.method === 'OPTIONS') return json(res, 204);
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const parts = url.pathname.split('/').filter(Boolean);
  if (req.method === 'GET' && url.pathname === '/api/health') return json(res, 200, { status: 'ok', storage: 'json-files' });
  if (parts[0] !== 'api') return error(res, 404, 'Route not found.');

  let data;
  try { data = req.method === 'GET' || req.method === 'DELETE' ? {} : await body(req); } catch (e) { return error(res, 400, e.message); }

  if (parts[1] === 'auth' && parts[2] === 'register' && req.method === 'POST') {
    if (!data.username || !data.password) return error(res, 400, 'Username and password are required.');
    const users = read('users');
    if (users.some((user) => user.username.toLowerCase() === String(data.username).toLowerCase())) return error(res, 409, 'Username already exists.');
    const user = { userId: id('USR-', users, 'userId'), username: data.username, displayName: data.displayName || data.username, fullName: data.fullName || data.displayName || data.username, email: data.email || '', contact: data.contact || '', passwordHash: passwordHash(data.password), createdDate: new Date().toISOString() };
    write('users', [...users, user]);
    return json(res, 201, cleanUser(user));
  }
  if (parts[1] === 'auth' && parts[2] === 'login' && req.method === 'POST') {
    const user = read('users').find((item) => item.username.toLowerCase() === String(data.usernameOrEmail || data.username || '').toLowerCase() || item.email.toLowerCase() === String(data.usernameOrEmail || '').toLowerCase());
    if (!user || !passwordMatches(data.password || '', user.passwordHash)) return error(res, 401, 'Incorrect username or password.');
    const token = crypto.randomBytes(32).toString('hex'); sessions.set(token, user);
    return json(res, 200, { ...cleanUser(user), token, expiresAt: Date.now() + 86400000 });
  }

  const user = auth(req, res); if (!user) return;
  if (parts[1] === 'dashboard' && req.method === 'GET') {
    const employees = employeesWithDepartments(); const departments = read('departments'); const works = worksWithEmployees();
    return json(res, 200, { totalEmployees: employees.length, totalDepartments: departments.length, totalAssignedWorks: works.length, pendingWorks: works.filter((w) => w.status === 'Pending').length, inProgressWorks: works.filter((w) => w.status === 'In Progress').length, completedWorks: works.filter((w) => w.status === 'Completed').length, overdueWorks: works.filter((w) => w.overdue).length, recentEmployees: employees.slice(-5).reverse(), recentWorks: works.slice(-5).reverse(), departmentSummary: departments.map((d) => ({ departmentName: d.departmentName, employeeCount: employees.filter((e) => e.departmentId === d.departmentId).length })), workStatusSummary: works.reduce((summary, work) => { summary[work.status] = (summary[work.status] || 0) + 1; return summary; }, {}) });
  }
  if (parts[1] === 'employees') return collection(req, res, 'employees', data, url.searchParams, 'employeeId', 'EMP-', employeesWithDepartments);
  if (parts[1] === 'departments') return collection(req, res, 'departments', data, url.searchParams, 'departmentId', 'DEP-', () => read('departments').map((d) => ({ ...d, employeeCount: read('employees').filter((e) => e.departmentId === d.departmentId).length })));
  if (parts[1] === 'work-assignments' && parts[2] === 'history' && req.method === 'GET') return json(res, 200, worksWithEmployees().filter((w) => w.employeeId === parts[3]));
  if (parts[1] === 'work-assignments') return collection(req, res, 'works', data, url.searchParams, 'workId', 'WRK-', worksWithEmployees);
  if (parts[1] === 'reports' && req.method === 'GET') return report(res, parts[2]);
  if (parts[1] === 'profile' && req.method === 'GET') return json(res, 200, cleanUser(user));
  return error(res, 404, 'Route not found.');
}

function collection(req, res, name, data, query, key, prefix, listFn) {
  const idValue = req.url.split('/').filter(Boolean)[2];
  let list = listFn();
  if (req.method === 'GET' && idValue) { const found = list.find((item) => item[key] === idValue); return found ? json(res, 200, found) : error(res, 404, 'Record not found.'); }
  if (req.method === 'GET') { const term = query.get('search'); list = list.filter((item) => search(item.fullName || item.departmentName || item.workTitle, term) && matches(item.departmentId, query.get('departmentId')) && matches(item.employeeId, query.get('employeeId')) && matches(item.status, query.get('status')) && matches(item.priority, query.get('priority'))); return json(res, 200, list); }
  if (req.method === 'POST') { if (name === 'employees' && (!data.fullName || !data.email || !data.departmentId)) return error(res, 400, 'Name, email, and department are required.'); if (name === 'departments' && !data.departmentName) return error(res, 400, 'Department name is required.'); if (name === 'works' && (!data.employeeId || !data.workTitle || !data.startDate)) return error(res, 400, 'Employee, title, and start date are required.'); if (data.endDate && new Date(data.endDate) < new Date(data.startDate)) return error(res, 400, 'End date cannot be earlier than start date.'); const item = { ...data, [key]: data[key] || id(prefix, read(name), key), createdDate: data.createdDate || new Date().toISOString(), updatedDate: new Date().toISOString() }; if (name === 'works') item.workDuration = duration(item.startDate, item.endDate); write(name, [...read(name), item]); return json(res, 201, item); }
  if (idValue && (req.method === 'PUT' || req.method === 'DELETE')) { const stored = read(name); const index = stored.findIndex((item) => item[key] === idValue); if (index < 0) return error(res, 404, 'Record not found.'); if (req.method === 'DELETE') { if (name === 'departments' && read('employees').some((e) => e.departmentId === idValue)) return error(res, 409, 'Department still has employees.'); stored.splice(index, 1); write(name, stored); return json(res, 204); } const item = { ...stored[index], ...data, [key]: idValue, updatedDate: new Date().toISOString() }; if (name === 'works') { if (item.endDate && new Date(item.endDate) < new Date(item.startDate)) return error(res, 400, 'End date cannot be earlier than start date.'); item.workDuration = duration(item.startDate, item.endDate); } stored[index] = item; write(name, stored); return json(res, 200, item); }
  return error(res, 405, 'Method not allowed.');
}

function report(res, kind) { const employees = employeesWithDepartments(); const departments = read('departments'); const works = worksWithEmployees(); let rows; if (kind === 'employee-work') rows = works; else if (kind === 'department-employees') rows = departments.map((d) => ({ departmentName: d.departmentName, employeeCount: employees.filter((e) => e.departmentId === d.departmentId).length })); else if (kind === 'pending') rows = works.filter((w) => w.status === 'Pending'); else if (kind === 'completed') rows = works.filter((w) => w.status === 'Completed'); else if (kind === 'overdue') rows = works.filter((w) => w.overdue); else if (kind === 'duration') rows = works.map((w) => ({ employeeName: w.employeeName, workTitle: w.workTitle, duration: w.workDuration ? `${w.workDuration} days` : 'Ongoing' })); else return error(res, 404, 'Report not found.'); return json(res, 200, rows); }

const server = http.createServer((req, res) => { route(req, res).catch((e) => { console.error(e); error(res, 500, 'Internal server error.'); }); });
server.listen(PORT, HOST, () => console.log(`Employee Management Server running at http://${HOST}:${PORT}`));
