# TaskFlow

TaskFlow is a project and task workspace for admins, managers, and employees. It includes project membership, task assignments, private attachments, streamed CSV exports, and role-scoped dashboards and reports.

The frontend uses React, Vite, React Router, Axios, Tailwind CSS, Lucide, and Recharts. The backend uses Node.js, Express, MongoDB Atlas with Mongoose, bcryptjs, JWT, Multer, and express-validator.

## Start locally

Use Node.js 24 and npm. Run these commands in two terminals from the project root.

```powershell
cd backend
npm ci
npm run dev
```

```powershell
cd frontend
npm ci
npm run dev
```

Open [TaskFlow](http://localhost:5173) or [the API health endpoint](http://localhost:5000/api/health). Use `npm run build` in `frontend` to produce a production bundle. On Windows, use `npm.cmd` if PowerShell blocks `npm.ps1`.

## Environment variables

Create `backend/.env` from `backend/.env.example` if it is missing. Set `MONGODB_URI` to your Atlas driver connection string with the database name, such as `taskflow`. Create an Atlas database user and allow your development machine's IP in Atlas Network Access. Keep the connection string in the backend environment.

| Variable | Location | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | `backend/.env` | MongoDB connection string. Empty enables health-only startup. |
| `PORT` | `backend/.env` | API port, default `5000`. |
| `CLIENT_ORIGIN` | `backend/.env` | One exact HTTP or HTTPS browser origin, default `http://localhost:5173`. Include the scheme and any non-default port. |
| `JWT_SECRET` | `backend/.env` | Random signing secret of at least 32 bytes. Required whenever MongoDB is configured. |
| `VITE_API_URL` | `frontend/.env` | Optional public API base URL, default `http://localhost:5000/api`. |

Restart the affected server after changing environment variables. If a configured MongoDB connection fails, backend startup exits with an error. To generate a signing secret, run `node -p "require('node:crypto').randomBytes(32).toString('hex')"` and put its output in the ignored `backend/.env` file.

## GitHub Pages deployment

The `gh-pages` branch publishes the built React frontend at `/TaskFlow/`. Its GitHub Pages source is the root of that branch. For updates, run `npm ci` and `npm run build:pages` from `frontend`, then publish the contents of `frontend/dist` to the deployment branch. The Express backend requires a separate Node.js host with MongoDB access and persistent attachment storage.

On the backend host, set `CLIENT_ORIGIN=https://naveenrajamoni89-lab.github.io` and configure the backend-only `MONGODB_URI` and `JWT_SECRET`. Set `VITE_API_URL` to the public HTTPS API base ending in `/api` in the shell before building and publishing the frontend. Until that value is configured, the site displays its sign-in page with authentication disabled. Use private production accounts and keep demo credentials out of any public API deployment.

## Health endpoint

`GET /api/health` returns HTTP 200 when Express is running. The database field reports the current Mongoose connection state. A successful Atlas connection changes the database field to `connected`.

```json
{"status":"ok","database":"disconnected"}
```

## Authentication and roles

Register at `POST /api/auth/register` with `name`, `email`, and `password`. Public signup creates an employee account. Log in at `POST /api/auth/login` with `email` and `password`. Use the returned one-hour token as `Authorization: Bearer <token>` for protected endpoints. Every protected request loads the current account from MongoDB, so deactivation and role changes take effect on the next request.

To bootstrap the first admin, register the intended account and verify its email with the account owner. As the Atlas operator, open the configured database’s `users` collection, find that exact email, and change that document’s `role` to `admin`. Log in as that user to promote managers via the User API. Managers can browse active employees and manage projects they own. Employees can read assigned projects and tasks and update the status of their own tasks.

| Method and path | Behavior |
| --- | --- |
| `POST /api/auth/register`, `POST /api/auth/login` | Create an employee account or authenticate with email and password. |
| `GET /api/auth/me` | Current account. |
| `GET /api/users`, `GET /api/users/:id` | Admin account access or manager access to the active employee directory. |
| `PUT /api/users/:id`, `DELETE /api/users/:id` | Admin updates account fields or deactivates the account. |
| `POST /api/projects`, `GET /api/projects` | Create or list accessible projects. Admin creation requires an active manager ID. |
| `GET`, `PUT`, `DELETE /api/projects/:id` | Read, update, or delete a project within the caller’s scope. A project must have no tasks before deletion. |
| `POST /api/tasks`, `GET /api/tasks` | Create or list accessible tasks. Assign each task to an active project employee or the project manager. |
| `GET /api/tasks/my-tasks` | List tasks assigned to the current caller. |
| `GET`, `PUT`, `DELETE /api/tasks/:id` | Read, update, or delete a task within the caller’s scope. |
| `GET /api/tasks/export` | Download all matching, accessible tasks as a CSV. |
| `GET`, `POST`, `DELETE /api/tasks/:id/attachment` | Read attachment metadata, upload or replace one file, or remove it. |
| `GET /api/tasks/:id/attachment/download` | Download the file using a bearer token. |
| `GET /api/reports/overview` | Role-scoped dashboard and report aggregates, optionally scoped to a project. |

Task lists accept `project`, `assignedTo`, `status`, `priority`, a case-insensitive literal `search` across title and description, `sort` (`createdAt`, `updatedAt`, `deadline`, or `title`), `order` (`asc` or `desc`), `page`, and `limit` (1–100). Defaults are `createdAt` descending, page 1, and 20 per page. The response includes `tasks` and `pagination`.

## Task attachments

Send one PDF, PNG, JPG, JPEG, or DOCX file of up to 5 MiB in the multipart field `attachment`. An upload replaces the current file when one exists. The task access rules apply to uploads, metadata, downloads, and removal. Employees can manage attachments on tasks assigned to them. An attachment with a missing disk file has `available: false` in the metadata response and returns 404 on download.

Files live in `backend/uploads` and are served only through the authenticated download route. Keep this directory writable by the API process and persist it alongside the database when deploying. The API removes superseded files after the database update. If disk cleanup fails after the update, the API reports a warning and logs the generated filename for operator cleanup.

## CSV export and stream demo

Use **Export CSV** on Tasks or My Tasks. The authenticated endpoint `GET /api/tasks/export` accepts `project`, `assignedTo`, `status`, `priority`, and `search`, with the same access rules and filter values as the task list. My Tasks also sets the current user as the assignee. Export includes every matching row across all pages in database cursor order. Deadlines use UTC dates, and creation times use ISO timestamps. Text that looks like a spreadsheet formula is prefixed with an apostrophe.

A MongoDB cursor supplies records to a Node.js Readable. A Transform quotes the CSV cells, escapes internal quotes, and adds the header even when the cursor is empty. The HTTP response is the Writable. The promise-based `pipeline()` propagates backpressure and stream errors. The server closes the cursor on completion or failure and aborts the database operation on an early client disconnect. Axios receives the completed CSV as a browser Blob.

Run the standalone demo from the `backend` directory:

```powershell
node stream-demo.js sample-export.csv
```

The demo sends two in-memory sample records through the same CSV Transform into the named file. It prints an error and exits with a nonzero status if the output cannot be written or already exists.

## API checks

From `backend`, run `node security-checks.js` with a development Atlas account allowed to create and remove a disposable database. The check generates its own database name and fixture credentials, starts an API on a temporary port, and removes the test database and files on completion. It covers role boundaries, JWT and account status, input validation, CSV, reports, attachments, and authentication throttling. Run `npm run build` from `frontend` for the production build check.

Import [the Postman collection](backend/TaskFlow.postman_collection.json) or run it with Newman. Point the collection at a disposable database with a preconfigured admin and set the collection variables described in Postman. The collection creates fixture accounts, changes roles, and exercises project and task deletion.

## Security and deployment

JSON requests are limited to 64 KiB. Authorization failures and validation errors return JSON. Private API responses use a no-store cache policy. The API accepts browser requests from the configured origin and uses the bearer token and database checks to authorize each protected request.

Each API process allows 30 login attempts and 20 registration attempts per direct client IP in a 15-minute window. The counters reset when the process restarts. In a proxied or multi-instance deployment, enforce per-client throttling at the ingress and terminate HTTPS there. Keep credentials in the ignored backend environment and rotate any credentials shared outside it.

The browser stores its bearer token in localStorage. A client-side script compromise can expose it. Signing out clears the current browser session, and server-side deactivation rejects tokens on subsequent requests. Attachment validation includes file type and signature checks. Deployments that accept untrusted uploads can add malware scanning as a separate control.

## MongoDB reporting and indexes

`GET /api/reports/overview` serves the Dashboard and Reports. It accepts an optional `project` ObjectId and applies the same access rules as the task and project APIs. Project counts for employees use project membership. Task counts and project progress for employees use their assignments. Overdue means a pending or in-progress task with a deadline before the current UTC calendar day.

The report applies `$match` before aggregation, groups statuses and priorities, and derives six months of activity. Project progress includes up to 12 recent visible projects, including projects with zero tasks. The workload table shows up to 20 employees with assignments in scope, ranked by task count. Recent and overdue task previews contain up to five rows each.

| Index | Query it supports |
| --- | --- |
| `users { email: 1 }` (unique) | Login by normalized email and duplicate-email protection. |
| `projects { manager: 1 }`, `{ members: 1 }` | Manager-owned projects and employee project membership. |
| `tasks { project: 1 }`, `{ assignedTo: 1 }` | Project task lookups and personal assignments. |
| `tasks { createdAt: -1, _id: -1 }` | Recent-task previews and the default task-list order, with a stable tie-breaker. |
| `tasks { status: 1, deadline: 1 }` | Overdue matching by open status and deadline range. |

These additions create indexes without changing stored records. Priority filters use the existing query planner. Literal case-insensitive substring search can still scan candidate records.

From the `backend` directory, run `node explain-queries.js` to print `explain("executionStats")` for recent tasks and overdue matching against the configured database. The script prints stages, index names, returned rows, examined documents and keys, and execution time.

One before/after Atlas run used the same 6,007 synthetic task records. Both queries returned the same rows.

| Query | Winning plan before → after | Returned | Docs examined before → after | Keys examined before → after | Execution time before → after |
| --- | --- | ---: | ---: | ---: | ---: |
| Five most recent tasks | `SORT / COLLSCAN` → `LIMIT / FETCH / IXSCAN` | 5 | 6,007 → 5 | 0 → 5 | 5 ms → 1 ms |
| Overdue filter | `COLLSCAN` → `FETCH / IXSCAN` | 18 | 6,007 → 18 | 0 → 21 | 4 ms → 1 ms |
