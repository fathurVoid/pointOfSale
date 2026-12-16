# Reporting and dashboard — Person 6

Run against a dedicated test database, never production. The reporting tests use SQLite by default (see phpunit.xml); also run against an isolated PostgreSQL test database for deployment parity.

```sh
docker compose exec api php artisan test --filter=ReportTest
```

Manual demo: login as Owner, open Dashboard and Laporan, select date/product/cashier, verify sales/HPP/gross profit from historical transaction items, download PDF and Excel and open them. Login as Cashier, verify dashboard only shows own transactions and reporting endpoints return 403. Create a completed transaction, request cancellation (pending still counted), approve (cancelled excluded), then check stock summary. Cancellation workflow depends on Person 5's integration. Confirm product-filtered revenue includes only matching items and transaction count is distinct. Test empty data and negative gross profit.

Status: test cases supplied, full Laravel/PostgreSQL and browser integration not executed in patch preparation.

## Activity Logging Backend — Phase 1

Test files:
- `tests/Feature/ActivityLogSchemaTest.php`
- `tests/Unit/ActivityMetadataTest.php`
- `tests/Feature/ActivityLoggerTest.php`
- `tests/Feature/CashierActivityLoggingTest.php`
- `tests/Feature/OwnerProvisioningActivityLogTest.php`
- `tests/Feature/AuthActivityLoggingTest.php`
- `tests/Feature/ActivityLogApiTest.php`

Run against a dedicated test database, never production. The default `phpunit.xml` uses SQLite in memory; also run the relevant tests against an isolated PostgreSQL test database for deployment parity.

```sh
docker compose exec api php artisan test --filter=ActivityLogSchemaTest
docker compose exec api php artisan test --filter=ActivityMetadataTest
docker compose exec api php artisan test --filter=ActivityLoggerTest
docker compose exec api php artisan test --filter=CashierActivityLoggingTest
docker compose exec api php artisan test --filter=OwnerProvisioningActivityLogTest
docker compose exec api php artisan test --filter=AuthActivityLoggingTest
docker compose exec api php artisan test --filter=ActivityLogApiTest
docker compose exec api php artisan test --filter=CashierManagementTest
```

Coverage:
- Schema columns, indexes, metadata casting, nullable actor, and restrict-on-delete behavior.
- Explicit per-action metadata schemas: every supported action accepts its legitimate metadata; unknown keys, keys permitted only for another action, sensitive snake_case/camelCase variants, unexpected nested arrays/objects, invalid types/nulls, invalid enums, malformed/overlong strings, missing required keys, and no-metadata `auth.logout` behavior are covered; API output validation returns `null` for invalid/legacy/unknown-action metadata.
- Logger acceptance of valid metadata for every supported action, schema rejection integration, forbidden secret-key rejection, null actor, connection consistency, and transaction participation.
- All four cashier events, actor/target/metadata correctness, rollback on logging failure, and direct-service backward compatibility.
- Owner provisioning with null actor, multiple Owners, duplicate/invalid handling, and rollback on logging failure.
- Successful login/logout events, failed-login exclusion, best-effort auth logging, and absence of session/token/password data.
- Activity log API authorization (`401`/`403`/`200`), filters individually and together, pagination defaults/limits, deterministic sorting, validation errors, null actor/target serialization, target-label fallback, secret-leak checks, and schema-validated metadata output that hides legacy/malformed/unapproved metadata without exposing raw values.

Status: test files are supplied in the worktree but were not executed during implementation. Verification requires explicit authorization.
