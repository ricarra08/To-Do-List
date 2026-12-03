# To-Do List

[![CI](https://github.com/ricarra08/To-Do-List/actions/workflows/ci.yml/badge.svg)](https://github.com/ricarra08/To-Do-List/actions/workflows/ci.yml)

A to-do list where each signed-in user keeps a private list of tasks: add, edit, complete, search, filter, reorder and delete. The front end is React and TypeScript, the API is Express on PostgreSQL, and one Docker command starts all of it.

## Running locally on a Mac

**You need** Docker Desktop, running. Nothing else: no Node and no PostgreSQL on the host.

```sh
git clone https://github.com/ricarra08/To-Do-List.git
cd To-Do-List
docker compose up --build
```

Open **http://localhost:8080** and sign in as either demo user:

| Email               | Password          |
| ------------------- | ----------------- |
| `alice@example.com` | `alice-demo-pass` |
| `bob@example.com`   | `bob-demo-pass`   |

Each has a few sample tasks of their own, and neither can see the other's.

- **First start.** The build takes a few minutes (2 min 26 s on an Apple M4 with no build cache). Later starts take about ten seconds. No `.env` file is needed.
- **Stop.** `Ctrl+C`, or `docker compose down` from another terminal. Tasks are kept in a Docker volume, and the same `docker compose up --build` brings them back.
- **Start over.** `docker compose down -v` deletes that volume; the next start has the sample tasks again.
- **Port 8080 is taken.** Compose stops with `Bind for 127.0.0.1:8080 failed: port is already allocated`. Use another port, `WEB_PORT=8090 docker compose up --build`, and open http://localhost:8090.
- **Apple Silicon.** The images build natively for arm64. Nothing is emulated, and the one native module comes prebuilt.

Only the web port is published, and only on `127.0.0.1`. The API and the database are not reachable from the host.

Verified from a fresh clone on December 2, 2026, on an Apple M4 with macOS 26.6.2, Docker Engine 27.5.1 and Compose 2.32.4.

### Developer mode, with hot reload

This needs Node 24 (`nvm use` reads `.nvmrc`) and Docker for the database.

```sh
cp .env.example .env
npm ci
npm run dev:db
npm run dev
```

`npm run dev:db` starts PostgreSQL in Docker on `127.0.0.1:5432`, applies the migrations and adds the demo users. `npm run dev` starts the API on port 3000 and the web app on port 5173.

Open http://localhost:5173 and use the same logins. This database is separate from the Docker mode's. Saving a web file hot-reloads the page; saving an API file restarts the API. Vite proxies `/api` to the API, so the browser sees one origin in both modes and CORS is never enabled.

- **Stop the database.** `docker compose --profile dev down`. Add `-v` to delete its data.
- **Port 5432 is taken.** Add `DEV_DB_PORT=5433` to `.env` and change `5432` to `5433` in both URLs there.
- **Intel Macs.** Developer mode was tested on Apple Silicon only. The password-hashing library ships no prebuilt binary for Intel macOS and this repository does not run install scripts, so I expect the API to fail to load it there. Docker mode is not affected.

### Tests

```sh
npm run dev:db
npm test
```

The first command is needed once, because the API tests use a real PostgreSQL. `npm test` runs 402 tests across the three workspaces. The API tests use `todo_test`, a separate database with its own user that `npm run dev:db` creates beside the development one. The suite refuses to start against a database whose name does not end in `_test`.

Also available: `npm run test:coverage`, `npm run lint`, `npm run typecheck` and `npm run build`. GitHub Actions runs the install, lint, format check, typecheck, tests and build on every push to `main`.

## Cloud deployment instructions

**Not run.** I did not provision AWS for this exercise, so every step below is untested, and the Kubernetes manifests it mentions are not in this repository. What the steps reuse does run on every local start: the two Dockerfiles, the migration command and the health endpoints.

**Target.** AWS, with the two containers on EKS, PostgreSQL on RDS and an Application Load Balancer in front.

```
Browser ── HTTPS ──> ALB (ACM certificate) ──┬── /api/* ──> Service "api"  (2+ pods, Express) ──> RDS PostgreSQL 17
                                             └── /*     ──> Service "web"  (2 pods, nginx with the static build)
```

- **One origin.** The load balancer serves the page and the API under one host name, as nginx does locally. The session cookie stays first-party and no CORS is needed.
- **Stateless API.** Sessions live in PostgreSQL, so any pod can answer any request and no sticky sessions are needed. `/livez` is the liveness probe and `/healthz`, which checks the database, is the readiness probe. On SIGTERM a pod stops accepting requests, drains and closes its pool.
- **Database.** RDS in private subnets, reachable only from the cluster's security group, with automated backups. The connection pool is per pod (`DB_POOL_MAX`, default 10), so pods × pool has to stay below the instance's connection limit.
- **Images.** Two ECR repositories, with images tagged by commit SHA and built for the nodes' architecture.

**Configuration of the API pods**

| Variable                                                  | Value                                                                                                                                      |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `APP_ENV`                                                 | `production`. It marks the session cookie `Secure` and refuses to start with demo seeding on. It defaults to `local`, so it has to be set. |
| `DATABASE_URL`                                            | From a Kubernetes Secret, sourced from Secrets Manager. Never in Git.                                                                      |
| `SEED_DEMO_USERS`                                         | `false`, which is the default.                                                                                                             |
| `DB_POOL_MAX`, `LOG_LEVEL`, `PORT`, `SESSION_TTL_SECONDS` | Optional. The defaults are 10, `info`, 3000 and 86400.                                                                                     |

**Steps, in order**

1. **Provision** a VPC with private subnets, an EKS cluster with the AWS Load Balancer Controller, an RDS PostgreSQL 17 instance, two ECR repositories and an ACM certificate for the host name.
2. **Build and push** both images from the repository root. I ran the two builds locally without `--platform`, which builds for arm64.

   ```sh
   docker build --platform linux/amd64 -f apps/api/Dockerfile -t <registry>/todo-api:<sha> .
   docker build --platform linux/amd64 -f apps/web/Dockerfile -t <registry>/todo-web:<sha> .
   docker push <registry>/todo-api:<sha>
   docker push <registry>/todo-web:<sha>
   ```

3. **Create the Secret** that holds `DATABASE_URL`.
4. **Migrate** with a one-off Job that runs the API image with the command `node apps/api/dist/db/migrate.js`, and wait for it with `kubectl wait --for=condition=complete job/migrate`. If it fails, stop: nothing is rolled out. The local stack runs this same command before the API starts. Old and new pods overlap during a rollout, so each schema change has to work with the previous release.
5. **Roll out** the two Deployments and their Services, then an Ingress with two rules: `/api` to Service `api` on port 3000, and everything else to Service `web` on port 8080. The API's Service has to be named `api`, because the web image's nginx resolves that name when it starts.
6. **Verify.** `kubectl rollout status deployment/api` completes, `curl -i https://<host>/api/auth/me` answers 401 with a JSON body, and a signed-in user can add a task.
7. **Create the first user.** There is no sign-up, and the demo seed refuses to run in production. Until there is a provisioning script, the first user is one row inserted into `users` with an Argon2id hash.
8. **Roll back** with `kubectl rollout undo deployment/api`, and the same for `web`. The database is not rolled back, which is why step 4 asks for compatible schema changes.
9. **Tear down** in reverse order. The EKS control plane and nodes, the RDS instance, the load balancer and any NAT gateway are billed for as long as they exist.

**Gaps to close before real use.** The API has only been run against a local database without TLS, which RDS requires by default. Sign-in has no rate limit. The manifests are not written, and there is no monitoring. These are on the [robustness list](#given-more-time-robustness).

## Assignment summary and overall approach

**The assignment, as I read it:** a small full-stack to-do application that runs on a Mac from a Git repository, with a custom API, sign-in, tasks that belong to a user, a responsive web UI, tests and this README. The suggested experience was a sign-in landing page, a task list, search, reordering, a task detail view, and creating, editing, completing and deleting tasks.

**Approach.** The app was built in vertical slices: sign-in, tasks, the task page, search and filters, reorder by menu, then drag. Within a slice the API tests came first, then the API, then the UI tests, then the UI. Tests were written and seen failing before the code that makes them pass, and each commit holds one behaviour together with its tests. The aim was a small amount of code that is correct about ownership, lost updates and ordering. What was left out is listed at the end.

### How it is put together

```
apps/web             React 19, MUI, TanStack Query and React Router, built with Vite
apps/api             Express 5 (routes → service → repository) with Drizzle on PostgreSQL 17
packages/contracts   Zod schemas and their inferred types, imported by both apps
deploy/              nginx configuration and the test-database init script
compose.yaml         db → migrate and seed → api → web
```

- **Sign-in.** Passwords are hashed with Argon2id. A session is a random token in an `HttpOnly`, `SameSite=Lax` cookie that lasts 24 hours, and the database stores only its SHA-256. A wrong email and a wrong password get the same 401 and take about the same time.
- **Ownership.** Every task query carries the session's user id. Another user's task answers 404, never 403, and a test checks that on every task route.
- **Lost updates.** Each task has a `version`. Every edit sends the version it read, and a stale one gets 409: the task page keeps the draft and offers the latest copy.
- **Ordering.** Each task has a text rank key, unique per user and sorted bytewise, so a move writes one row. The client says which task to follow and the server computes the key. Creating, moving and deleting take a row lock on the user, so one user's ordering writes run one at a time even across API replicas.
- **Client state.** TanStack Query holds server state under keys that include the user id. Every task write goes through one queue, so writes run in order and each reads the current version when it runs. Search and the status tab live in the URL, so a filtered list can be reloaded or shared.
- **Validation.** Both sides validate with the same Zod schemas. Request bodies must be JSON of at most 32 KiB, unknown fields are refused, and every API error has the same JSON shape.

### API at a glance

```
POST    /api/auth/login           { email, password } → the user and a session cookie, or 401
POST    /api/auth/logout          204
GET     /api/auth/me              the signed-in user, or 401
GET     /api/tasks                the caller's tasks in order; filters: q, status, priority
POST    /api/tasks                201 with Location; the new task goes to the top
GET     /api/tasks/:id
PATCH   /api/tasks/:id            { version, ...changed fields } → 200, or 409 VERSION_CONFLICT
PUT     /api/tasks/:id/position   { afterId } where null means the top → 200, or 409
DELETE  /api/tasks/:id            204
GET     /livez, /healthz          process and database health, outside /api
```

Errors have one shape: `{ "error": { "code", "message", "details" } }`, where `details` is optional.

### Decisions

| Decision                                                                 | Why                                                                                             | What it costs                                                                                      |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| PostgreSQL                                                               | Ownership constraints, transactions for ordering, and sessions that every API replica can see.  | More setup than SQLite or memory. Compose hides it.                                                |
| Drizzle, with the SQL migration committed                                | Typed queries that read like SQL, and an explicit transaction handle.                           | Migrations are reviewed by hand.                                                                   |
| Opaque sessions in the database, not JWTs                                | Signing out revokes the session at once, on every replica.                                      | One indexed lookup per request.                                                                    |
| `SameSite=Lax` cookie on one origin, JSON-only bodies                    | CSRF protection without tokens, and no CORS.                                                    | No `Origin` check yet, and sign-out is not covered. See the limitations.                           |
| Fractional rank keys                                                     | A move writes one row instead of renumbering the list.                                          | Keys grow. They are capped at 128 characters, and nothing rebalances them yet.                     |
| A per-user row lock (`FOR NO KEY UPDATE`) around create, move and delete | Ordering stays consistent under concurrent writes. A unique index on user and rank backs it up. | One user's ordering writes queue. The weaker lock mode keeps sign-in from waiting behind them.     |
| A `version` on every edit                                                | A stale save gets 409 and cannot overwrite a newer one.                                         | The client has to handle the conflict.                                                             |
| One mutation queue in the client                                         | Writes run in order without a hand-written write gate.                                          | A slow write holds back the ones behind it.                                                        |
| Shared Zod schemas in a source-only package                              | One definition of each request and response for both sides, with no build step.                 | The workspaces are coupled. A third consumer would justify compiling the package with export maps. |
| Controlled inputs validated by those schemas, with no form library       | The forms are few and small.                                                                    | More forms would justify React Hook Form.                                                          |
| nginx serves the web build and proxies `/api`                            | The same single origin locally and in the cloud.                                                | One more container.                                                                                |

### Measured results

From a fresh clone at commit `80e469c`, with `npm run test:coverage`:

| Workspace            | Tests | Statements | Branches | Lines |
| -------------------- | ----- | ---------- | -------- | ----- |
| `packages/contracts` | 71    | 100%       | 100%     | 100%  |
| `apps/api`           | 192   | 86.6%      | 95.1%    | 86.3% |
| `apps/web`           | 139   | 95.5%      | 88.8%    | 97.1% |

- The API tests go through HTTP to a real PostgreSQL. They include the concurrency rules: two saves with the same version have exactly one winner, and parallel creates and moves leave ranks unique.
- The API's uncovered lines are its process entry points, which the Compose stack runs on every start. The web's largest gap is the drag wrapper, because the test DOM has no layout to drag in.
- No coverage threshold is enforced.
- There is no end-to-end suite in the repository. Before submitting, the flows were run in headless Chrome against the fresh clone, at 360 px and 1280 px wide, with real touch, mouse and keyboard input: both sign-ins and their separate lists; add, complete, edit, search, filter, reorder by menu and by drag, and delete; a task link and a filtered list reloaded through nginx; data kept across `docker compose down` and `up`; and a clean start after `down -v`.

## Completed features

- [x] Custom API with sign-in, sign-out and a session check, and two seeded demo users
- [x] Tasks that belong to their user: another user's task answers 404 on every route
- [x] Task list with quick add, where new tasks go to the top
- [x] Completing a task from the list or from its page
- [x] A task page at its own URL: title, description, priority and completed, with validation
- [x] A stale edit is caught, the draft is kept and the latest copy is offered
- [x] Delete with confirmation, from the list or the task page, and a not-found page for a missing task
- [x] Search over title and description, with `%` and `_` matched literally
- [x] All, Active and Completed tabs; search and tab are kept in the URL
- [x] Reorder by dragging a handle with mouse, touch or keyboard, with moves announced to screen readers
- [x] Reorder with Move up and Move down in each row's menu
- [x] Order, tasks and sessions survive a restart
- [x] Phone-first layout, checked at 360 px, with 44 px touch targets and labelled controls
- [x] Loading, empty, no-results, retryable-error, conflict and not-found states
- [x] One-command start in Docker, and a developer mode with hot reload
- [x] Tests at three levels, and CI on every push
- [x] No debug logging, `TODO` or `FIXME`: ESLint refuses them
- [x] Cloud deployment instructions (written, not run)

## Given more time: features

The hours are rough estimates, not measurements.

| Feature                                                                                             | Estimate    |
| --------------------------------------------------------------------------------------------------- | ----------- |
| A priority filter on the list. The API already filters by `priority`; the control was cut for time. | 0.5 h       |
| Show a ticked checkbox at once, with a pending state on the row, as moves already do                | 1–2 h       |
| Return to the requested page after sign-in. Today a task link opened signed-out lands on the list.  | 1 h         |
| A warning before leaving the task page with unsaved changes                                         | 1 h         |
| The task page as a dialog on desktop, keeping its URL                                               | 1 h         |
| Reordering inside a search or a filter                                                              | 2–3 h       |
| Pagination                                                                                          | 2–3 h       |
| Registration and password reset                                                                     | 3–4 h       |
| Due dates and reminders                                                                             | 3–4 h       |
| Live sync between tabs and devices                                                                  | 4–6 h       |
| AI assistance, such as breaking a task into steps                                                   | 4–6 h       |
| Attachments                                                                                         | 6–8 h       |
| Offline support                                                                                     | 8 h or more |

## Given more time: robustness

**Security**

- A rate limit on sign-in, shared across API replicas or enforced at the ingress.
- An `Origin` check on state-changing requests, with a `Referer` fallback.
- An identity guard: each request names the user it was made for in an `X-Expected-User-Id` header, and the server refuses it when the session belongs to someone else.
- A nonce-based Content Security Policy in place of `style-src 'unsafe-inline'`.
- A script for provisioning users in production.

**Data and concurrency**

- Rebalancing rank keys before they approach the 128-character cap.
- Idempotency keys on create, so a retried request cannot add a task twice.
- A lock timeout on ordering writes, so a request that waits too long answers 503.
- An index for search. It is a plain `ILIKE` today.
- A stricter write gate in the client and a sign-in generation counter, in place of the single queue and user-scoped cache keys.

**Testing and delivery**

- A Playwright suite against the Compose stack. A first smoke test at phone width is about an hour.
- Coverage thresholds in CI, and a CI job that builds the images and smoke-tests the stack.
- A fuller accessibility audit.

**Operations**

- Kustomize manifests for the deployment above, then automated infrastructure and continuous delivery.
- Metrics, tracing and a backup restore drill.
- nginx: compression and long-lived caching for the hashed assets, a non-root user, and the JSON error envelope in place of nginx's own HTML pages under `/api`.
- Handlers for uncaught exceptions and unhandled rejections that log through the sanitised logger.

**Documentation**

- An API reference, an architecture document and full decision records. The table above is the short form.

### Known limitations

**In the client**

- A ticked checkbox changes when the server confirms it. On a slow connection a second click on the same box undoes the first.
- A checkbox click sends the opposite of the value the list holds when the request's turn comes, not the value at the moment of the click. If another tab changes the same task while the click waits behind other writes, the click reverses that change and no conflict is raised.
- A move is shown at once. If the server refuses it, the row goes back and the reason is shown. If the server cannot be reached, the row stays where it was dropped, with a message that the change may not have been saved, until the next successful load.
- If another tab signs in as a different user, this tab notices when it regains focus and clears its data. One request already on its way can be sent or answered as the new user first.
- A background refresh that fails leaves the list on screen without saying it may be out of date.
- Validation messages are not announced to screen readers, and after a delete keyboard focus falls back to the page.
- The web app ships as one 720 kB script (224 kB gzipped).

**In the API and nginx**

- Three malformed requests answer 500 where a 4xx is right: a corrupt compressed body, a NUL character in a text field, and a `version` above 2,147,483,647. Nothing changes and nothing leaks. A database outage during sign-in also answers 500 where 503 is right.
- Another site can force a sign-out, because sign-out has no body for the JSON-only rule to protect. Nothing else is exposed.
- A title made only of invisible characters, such as a zero-width space, is accepted.
- When the API container is down, nginx answers with its own HTML page and the app reports an unexpected response instead of an unreachable server.
- nginx logs the query string, so search text appears in `docker compose logs web` on the machine that runs the stack. A missing file under `/assets/` returns the page with status 200.
- A signed-out visitor sees a 401 in the browser console. It is the session check answering as designed.
- In developer mode the API listens on every network interface.

**In the dependencies**

Versions are pinned exactly, and npm is configured to install nothing published in the last 30 days (`min-release-age=30`). Two messages follow from that rule today:

- `npm ci` warns that `argon2@0.45.1` is deprecated. That version writes the parameters of its encoded hash in the order `m,p,t`, where the standard order is `m,t,p`. The hash itself is correct (it matches Node's built-in Argon2id), and the library verifies either order, so sign-in is not affected; a stricter Argon2 implementation may refuse these strings. The fix, 0.45.2, was published on November 3 and passes the rule on December 3.
- `npm audit --omit=dev` reports one critical advisory, GHSA-ghv9-86vm-4v8m in `cross-spawn` 7.0.6: command injection on Windows when spawning batch files. It arrives through `argon2`, which lists `cross-env` for an install script. This repository does not run that script, the API never calls it, and the images are Linux. The fixed releases were published on November 28 and 29. The full `npm audit` adds 13 moderate advisories, all in development tools.

## AI use

I used an AI coding assistant, Claude Code, throughout: for planning, for writing code and tests, and for review. I set the scope, directed the work in small test-first steps and made every commit.
