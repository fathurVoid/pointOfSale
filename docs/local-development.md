# Local Development (Docker)

This document describes the **Phase 2 local Docker environment** for the POS monorepo. It covers infrastructure only; POS business modules are not implemented yet.

## Stack

| Component | Local Dev |
|---|---|
| API | Laravel 13 on PHP 8.5 (`php:8.5-cli`) |
| Frontend | React + Vite + Tailwind CSS (`node:24-bookworm-slim`) |
| Database | PostgreSQL 18 (`postgres:18-alpine`) |
| Orchestration | Docker Compose (`compose.yaml`) |

## Prerequisites

- Docker Desktop (or Docker Engine) with Docker Compose v2
- Docker Desktop must be running before executing Compose commands (Windows: WSL2 backend recommended by Docker Desktop)
- Git
- No host PHP, Composer, Node.js, or PostgreSQL installation is required for the normal Docker workflow

## Quick Start

From the repository root:

```powershell
# 1) Create local Compose env (gitignored)
Copy-Item .env.example .env

# 2) Start the stack
docker compose up -d --build

# 3) Check status
docker compose ps
```

On first boot, the API container installs Composer dependencies into the `backend_vendor` named volume and generates `APP_KEY` in `backend/.env` if missing. The frontend container runs `npm ci` into `frontend_node_modules` if needed.

## Services and Ports

| Service | Container | Host Port | Internal Port | Notes |
|---|---|---:|---:|---|
| `db` | `pos_db` | none | 5432 | PostgreSQL is **not** published to host |
| `api` | `pos_api` | `${APP_PORT:-8000}` | 8000 | Laravel via `php artisan serve` |
| `frontend` | `pos_frontend` | `${FRONTEND_PORT:-5173}` | 5173 | Vite dev server |

Default URLs (if default ports are free):

- Frontend: http://localhost:5173
- API: http://localhost:8000
- API health: http://localhost:8000/up
- Temporary dev health JSON: http://localhost:8000/api/health

> **Windows note:** If `8000` is blocked by a Windows/Hyper-V reserved port range, set `APP_PORT` in the root `.env` to a free port (for example `18080`) and use `http://localhost:18080`.

## Environment Files

### Root `.env` (gitignored)

Used by Docker Compose. Start from `.env.example`:

```env
POSTGRES_DB=pos
POSTGRES_USER=pos
POSTGRES_PASSWORD=pos_local_password
APP_PORT=8000
FRONTEND_PORT=5173
```

### `backend/.env` (gitignored)

Laravel runtime env. The API entrypoint copies `backend/.env.example` to `backend/.env` if missing, then generates `APP_KEY` when needed.

For Docker dev, ensure these values match Compose:

```env
DB_CONNECTION=pgsql
DB_HOST=db
DB_PORT=5432
DB_DATABASE=pos
DB_USERNAME=pos
DB_PASSWORD=pos_local_password

SESSION_DRIVER=file
CACHE_STORE=file
QUEUE_CONNECTION=sync
```

Do not commit `.env` files.

## Common Commands

```powershell
# Start / update containers
docker compose up -d --build

# Stop containers (keeps volumes)
docker compose stop

# Start stopped containers
docker compose start

# Stop and remove containers/network (keeps named volumes)
docker compose down

# View status
docker compose ps

# View logs
docker compose logs -f api
docker compose logs -f frontend
docker compose logs -f db
docker compose logs --tail=100 api

# Rebuild API image after Dockerfile changes
docker compose build api

# Restart API after backend env/config changes
docker compose restart api

# Run artisan commands inside API container
docker compose exec api php artisan about
docker compose exec api php artisan route:list

# Open a shell in API container
docker compose exec api sh

# Inspect containers/resources
docker compose ps -a
docker inspect pos_api
docker stats
```

## Health Checks

- DB: `pg_isready` inside `pos_db`
- API: `GET /up` on container port 8000 (Laravel health route; used by Docker API healthcheck)
- Frontend: `GET /` on container port 5173

Quick host checks:

```powershell
curl.exe -sS http://localhost:${APP_PORT}/up
curl.exe -sS http://localhost:${APP_PORT}/api/health  # temporary dev-only endpoint, not official POS API contract
curl.exe -sS -o NUL -w "%{http_code}" http://localhost:${FRONTEND_PORT}/
```

Replace `${APP_PORT}`/`${FRONTEND_PORT}` with your actual values, or use defaults.

## Vite Proxy (Dev)

The frontend Vite dev server proxies these paths to the API container:

- `/api` -> `http://api:8000`
- `/sanctum` -> `http://api:8000`
- `/up` -> `http://api:8000`

This keeps browser requests same-origin during local development and is compatible with future Sanctum SPA cookie auth.

## Troubleshooting

### Port 8000 cannot bind on Windows

Symptom:

```text
ports are not available: ... listen tcp 0.0.0.0:8000: bind: An attempt was made to access a socket in a way forbidden by its access permissions
```

Check:

```powershell
netsh interface ipv4 show excludedportrange protocol=tcp
```

If `8000` falls inside an excluded range, use a verified local workaround: set `APP_PORT=18080` (or another free, non-excluded port) in root `.env`, then run:

```powershell
docker compose up -d
```

Then access API at `http://localhost:18080` (or your chosen port). This is a local Windows workaround; it does not change the default compose mapping (`${APP_PORT:-8000}:8000`).

### `/api/health` returns 500 with sqlite/session error

If `backend/.env` still has scaffold defaults (`DB_CONNECTION=sqlite`, `SESSION_DRIVER=database`), Laravel may ignore the intended Docker DB config depending on runtime setup. Update `backend/.env` to the Docker dev values listed above and restart:

```powershell
docker compose restart api
```

### Containers start slowly

First boot may take several minutes while Composer/npm dependencies install. Check logs:

```powershell
docker compose logs -f api
docker compose logs -f frontend
```

## Persistent Volumes

- `db_data` persists PostgreSQL data across container restarts/recreates.
- `backend_vendor` persists Composer dependencies for the API container.
- `frontend_node_modules` persists frontend dependencies for the dev container.
- `docker compose down` removes containers/network but keeps named volumes.
- Do **not** use `docker compose down -v` unless explicitly approved, because it deletes persisted data/volumes.

## Database / Migration Coordination

- **No migrations or seeders are run by this Phase 2 setup.**
- **Person 2 owns** the 7 main migrations, seeders, and the `users` migration.
- Laravel default migrations exist under `backend/database/migrations/` and must not be modified or executed without Person 2 coordination.
- Person 1 does not own main migrations. No migration should be generated or executed by Person 1 during Phase 2.
- Future Sanctum installation and migration ownership require team coordination.
- No migration or seeder should be executed automatically during environment startup.
- Do not run `php artisan migrate`, `migrate:fresh`, or `db:seed` as part of local environment bring-up unless explicitly approved through the proper workflow.

## Known Limitations (Phase 2)

- Local dev only; no production Caddy/HTTPS config in this phase.
- No POS business modules, auth flows, or API contracts implemented.
- `GET /api/health` in `backend/routes/web.php` is a temporary dev endpoint for environment validation.
- Docker bind mounts + named volumes are used for dev; this is not a production deployment layout.
- `GET /up` is the Laravel health endpoint used by Docker; `GET /api/health` is temporary dev-only and not the official POS API contract.
