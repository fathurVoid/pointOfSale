# Kasirna — Point of Sale Management System

A web-based Point of Sale (POS) application for managing retail operations, including products, inventory, sales transactions, cashier accounts, and business reports.

**Kasirna** is developed as a collaborative full-stack project using Laravel and React, with PostgreSQL as its primary database and Docker Compose for application orchestration.

---

## Overview

Kasirna provides a centralized platform for managing day-to-day store operations. It separates administrative responsibilities from cashier operations through role-based access control, while maintaining consistent inventory and transaction records.

The application is designed around two user roles:

- **Owner** — manages store operations, products, inventory, cashier accounts, transaction cancellations, and business reports.
- **Cashier** — handles product browsing, sales transactions, payments, transaction history, and cancellation requests.

Authorization is enforced on the backend to ensure that access restrictions are not dependent solely on the frontend interface.

## Contributors
- @fathurVoid (Farid Fathurrahman Hakim)
- @zakiIIIII11 (Hilmi Zaki Ibrahim)
- @kangti7 (M. Giast Al-Munawar)
- @MAFK7 (M. Asad Farhan Khomeini)
- @supiarianti (Supi Arianti)
- @Zaadevx (Muhammad Zadit Taqwa Indana Zulva)


## Features

### Authentication and Access Control
- Login and logout using Laravel Sanctum SPA cookie authentication.
- Role-based authorization for Owner and Cashier.
- Protected application routes and backend endpoints.
- Active account validation.

### Product and Category Management
- Create, view, update, and manage product categories.
- Product catalog management.
- Product archiving.
- Product search and category filtering.

### Inventory Management
- Stock monitoring and adjustment.
- Stock movement history.
- Centralized stock operations through a stock service.
- Stock consistency safeguards during sales and cancellation operations.

### Sales Management
- Cashier product catalog.
- Shopping cart and checkout workflow.
- Cash payment processing.
- Transaction history.
- Historical product price snapshots.
- Transaction cancellation requests and Owner approval.

### Receipt Management
- Transaction receipt generation.
- PDF receipt support.
- Thermal receipt printing support.

### Dashboard and Reporting
- Sales statistics and dashboard summaries.
- Sales reports with date, product, and cashier filters.
- Gross profit calculations.
- PDF and Excel report exports.
- Role-specific dashboard access.

### Cashier Account Management
- Create cashier accounts.
- Activate and deactivate cashier accounts.
- Reset cashier passwords.
- Owner account protection to maintain at least one active Owner account.

### Activity Logging
- User activity recording for relevant application operations.
- Activity records designed to support operational traceability.

---

## Technology Stack

| Component | Technology |
|---|---|
| Backend Framework | Laravel 13 |
| Backend Runtime | PHP 8.5 |
| Frontend Library | React 19 |
| Frontend Build Tool | Vite 8 |
| CSS Framework | Tailwind CSS 4 |
| Database | PostgreSQL 18 |
| Authentication | Laravel Sanctum |
| API Architecture | REST API |
| Containerization | Docker |
| Container Orchestration | Docker Compose |
| Reverse Proxy | Caddy |
| Deployment Infrastructure | Linux VPS |
| Version Control | Git and GitHub |

The technology stack is based on decisions agreed upon by the development team.

## System Architecture

Kasirna follows a monorepo architecture, keeping the backend and frontend in a single repository while maintaining separate application responsibilities.

```text
                 Client Browser
                       |
                       v
                Caddy / HTTPS
                       |
                       v
                React Frontend
                       |
                 REST API / SPA
                       |
                       v
                Laravel Backend
                       |
                       v
                 PostgreSQL
```

The application is containerized using Docker Compose.

The production environment additionally uses Caddy as a reverse proxy and Cloudflare Tunnel for external connectivity.

## Project Structure

```text
pointOfSale/
├── .github/
│   ├── ISSUE_TEMPLATE/
│   └── pull_request_template.md
├── backend/
│   ├── app/
│   ├── bootstrap/
│   ├── config/
│   ├── database/
│   ├── public/
│   ├── resources/
│   ├── routes/
│   ├── storage/
│   └── tests/
├── frontend/
│   ├── public/
│   └── src/
│       ├── components/
│       ├── ...
│       └──
├── docker/
│   ├── php/
│   └── caddy/
├── docs/
├── compose.yaml
├── compose.prod.yaml
├── .env.example
└── README.md
```

The directory structure is representative. Individual modules may contain additional directories and files as development progresses.

## Getting Started

### Prerequisites

The standard local development workflow requires:

- Git
- Docker Desktop or Docker Engine
- Docker Compose v2
- Access to the project repository

Host-level PHP, Composer, Node.js, and PostgreSQL installations are not required for the normal Docker-based workflow.

### Installation

**1. Clone the repository**

```bash
git clone https://github.com/fathurVoid/pointOfSale.git
cd pointOfSale
```

**2. Prepare the environment configuration**

```bash
cp .env.example .env
```

On Windows Command Prompt:

```cmd
copy .env.example .env
```

Configure the environment variables according to your local setup.

**3. Build and start the containers**

```bash
docker compose up -d --build
```

**4. Check container status**

```bash
docker compose ps
```

**5. Access the application**

| Service | Local Address |
|---|---|
| Frontend | http://localhost:5173 |
| Backend Health Check | http://localhost:8000/up |
| PostgreSQL | Internal Docker network |

If port `8000` is already occupied, configure an available host port through the Compose environment settings.

For additional setup instructions, see [`docs/local-development.md`](docs/local-development.md).

## Development Workflow

The project uses a branch-based Git workflow to support collaborative development and controlled integration.

| Branch | Purpose |
|---|---|
| `main` | Stable production release |
| `develop` | Integration branch |
| `feature/*` | New feature development |
| `fix/*` | Bug fixes and maintenance |

All feature integration is performed through GitHub Pull Requests.

Development guidelines:

- Avoid committing directly to `main` or `develop`.
- Create dedicated branches for individual features and fixes.
- Review changes before merging Pull Requests.
- Do not force-push shared branches.
- Preserve existing application behavior when modifying shared components.
- Coordinate database schema changes with the responsible team members.

## Team Contributions

Kasirna is developed collaboratively by six team members, with responsibilities distributed across the application's infrastructure and functional modules.

| Team Member | Primary Responsibility |
|---|---|
| Person 1 | Repository foundation, local infrastructure, authentication, authorization, cashier account management, and activity logging |
| Person 2 | Database foundation, migrations, seeders, categories, and product management |
| Person 3 | Inventory infrastructure, stock management, and production deployment |
| Person 4 | Cashier catalog, cart, checkout, payment processing, and sales transactions |
| Person 5 | Transaction cancellation and receipt generation |
| Person 6 | Dashboard, reporting, gross profit calculations, and report exports |

Responsibilities may involve cross-team coordination, particularly for shared database structures, API contracts, and deployment dependencies.

## Production Deployment

The production environment is designed to run on a Linux VPS using Docker Compose.

Production infrastructure includes:

- Docker Compose for application services.
- Laravel API container.
- React frontend served through the production web stack.
- PostgreSQL database.
- Caddy reverse proxy.
- Cloudflare Tunnel for external connectivity.
- HTTPS support.

Production configuration is maintained separately from the local development environment.

Sensitive configuration files, including production environment variables and credentials, must never be committed to the repository.

See [`compose.prod.yaml`](compose.prod.yaml) and the deployment documentation for infrastructure configuration.

## Project Documentation

Additional technical documentation is maintained in the `docs/` directory.

| Document | Description |
|---|---|
| [`docs/architecture.md`](docs/architecture.md) | System architecture and application boundaries |
| [`docs/decisions.md`](docs/decisions.md) | Technical decisions and unresolved design considerations |
| [`docs/local-development.md`](docs/local-development.md) | Local Docker development setup |
| [`docs/testing.md`](docs/testing.md) | Testing documentation and related procedures |

## Security and Data Integrity

The project follows several core principles:

- Backend-enforced authentication and authorization.
- Separation of Owner and Cashier permissions.
- Protection against unauthorized transaction and inventory operations.
- Consistent stock updates through centralized business services.
- Historical transaction price preservation.
- Controlled transaction cancellation and stock restoration.
- Protection against removing the last active Owner account.
- Separation of local and production environment configuration.

## Project Status

Kasirna has progressed beyond its initial infrastructure and scaffolding phases. Core application modules, transaction workflows, reporting, and production infrastructure have been developed and integrated into the development branch.

The repository continues to evolve through feature integration, testing, maintenance, and controlled production releases.

---

**Repository:** [github.com/fathurVoid/pointOfSale](https://github.com/fathurVoid/pointOfSale)

**Application:** Kasirna — Point of Sale Management System