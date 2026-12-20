# PeopleOps — Employee Management System

PeopleOps is a web-based employee and work management system. It keeps employees, departments, work assignments, work history and reports in one place, replacing scattered spreadsheets with a clean dashboard that runs in any modern browser.

No build step, no database install and no internet connection are required.

## Features

- **Dashboard** — live totals, recent employees and assignments, work-status chart, headcount by department
- **Employees** — add, edit, delete, search and filter by department or status, with pagination
- **Departments** — manager, description, status and live employee count
- **Work assignments** — priority, dates, auto-calculated duration, status tracking and overdue flag
- **Work history** — per-employee timeline with totals and total working days
- **Reports** — seven reports (employee-wise work, department-wise employees, employee directory, pending, completed, overdue, work duration) with CSV export and print
- **Accounts** — hashed passwords (scrypt), expiring sessions, profile editing, password change, add administrators
- **Validation** — duplicate email and department checks, date checks, safe-delete confirmations
- **Responsive** — works on desktop, tablet and mobile

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | HTML5, CSS3, vanilla JavaScript (no libraries) |
| Backend | Node.js 18+ built-in `http` module (no packages) |
| Storage | JSON files on disk |
| Auth | Bearer tokens, `crypto.scrypt` password hashing |

## Getting started

### 1. Requirements

Install [Node.js](https://nodejs.org) 18 or newer. Check with:

```bash
node -v
```

### 2. Run the server

```bash
cd EmployeeManagement.Server
node server.js
```

You should see:

```text
PeopleOps running at http://localhost:5180
```

### 3. Open the app

Go to **http://localhost:5180** in your browser. Do not open `index.html` by double-clicking it; the page needs the server.

### 4. First sign-in

On first start the sign-in page shows **Create your account**. Create the first administrator there, then sign in. Later, add more administrators from **My profile → Add administrator**.

### 5. Stop the server

Press `Ctrl+C` in the terminal.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `5180` | Port to listen on |
| `HOST` | `localhost` | Network interface |
| `DATA_DIR` | `EmployeeManagement.Server/data` | Where JSON data is stored |

Example on a different port:

```bash
PORT=3000 node server.js            # Mac / Linux
$env:PORT=3000; node server.js      # Windows PowerShell
```

## Project structure

```text
EmployeeManagement.Server/
  server.js          REST API, authentication, validation, storage, static hosting
  package.json
  data/              JSON data files (created on first start)
EmployeeManagement.Web/
  index.html         Page shell
  styles.css         All styling
  app.js             Frontend: routing, pages, forms, API calls
Database/
  EmployeeManagement.sql   Optional SQL Server schema (not used by the Node server)
```

`EmployeeManagement.Api/` is a leftover launch profile from an earlier .NET version and is not used.

## How it works

`server.js` runs in Node.js. It serves the web files, exposes the API under `/api`, checks logins and saves data. `app.js` runs in the browser: it draws each page and talks to the API with `fetch`.

## API overview

All routes except `auth/*` and `health` need an `Authorization: Bearer <token>` header.

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `/api/auth/login` | Sign in |
| POST | `/api/auth/register` | Create account (open only for the first user) |
| POST | `/api/auth/logout` | Sign out |
| GET | `/api/dashboard` | Dashboard figures |
| GET/POST | `/api/employees` | List or create employees |
| GET/PUT/DELETE | `/api/employees/:id` | Read, update, delete (`?force=true` if work exists) |
| GET/POST | `/api/departments` | List or create departments |
| GET/PUT/DELETE | `/api/departments/:id` | Read, update, delete |
| GET/POST | `/api/work-assignments` | List or create assignments |
| GET/PUT/DELETE | `/api/work-assignments/:id` | Read, update, delete |
| GET | `/api/work-assignments/history/:employeeId` | Work history |
| GET | `/api/reports/:kind` | Report data |
| GET/PUT | `/api/profile` | View or update your profile |
| POST | `/api/profile/password` | Change password |

## Data and backups

Everything is stored in `EmployeeManagement.Server/data/*.json`. To back up or reset, copy or empty those files while the server is stopped.

## Future scope

Role-based access, email notifications, attendance and leave tracking, file uploads, and moving to a full database such as SQL Server or PostgreSQL.
