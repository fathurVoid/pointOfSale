# Reporting and dashboard — Person 6

Run against a dedicated test database, never production. The reporting tests use SQLite by default (see phpunit.xml); also run against an isolated PostgreSQL test database for deployment parity.

```sh
docker compose exec api php artisan test --filter=ReportTest
```

Manual demo: login as Owner, open Dashboard and Laporan, select date/product/cashier, verify sales/HPP/gross profit from historical transaction items, download PDF and Excel and open them. Login as Cashier, verify dashboard only shows own transactions and reporting endpoints return 403. Create a completed transaction, request cancellation (pending still counted), approve (cancelled excluded), then check stock summary. Cancellation workflow depends on Person 5's integration. Confirm product-filtered revenue includes only matching items and transaction count is distinct. Test empty data and negative gross profit.

Status: test cases supplied, full Laravel/PostgreSQL and browser integration not executed in patch preparation.
