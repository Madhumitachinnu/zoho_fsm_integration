# End-to-End QA Test Checklist

| # | Area | Test | Result |
| :--- | :--- | :--- | :--- |
| 1 | Part A: Profiles | Built-in profiles (`Administrator`) read-only; custom clone (`QA Custom Profile`) editable, saved, reloaded | PASS |
| 2 | Part A: Field Level Permissions | `Save` disabled until change; mandatory fields locked from `Don't Show`; saved state reloads; enforced in UI + PHP on `Users`, `Crew`, `Companies` | PASS |
| 3 | Part B: Companies | Empty state, Create Company (`Acme Cooling Systems`), Service/Billing addresses (1 Billing limit), Notes, Timeline, Related List, Search & Filters | PASS |
| 4 | Part C: Work Orders | Create WO with Price Book & Tax server-side pricing (`WO-2`), Status transitions (`In Progress`, `Completed`), `Non-Billable`, Notes, Company Related List | PASS |
| 5 | Part C: Teammate Contract | `create_work_order_from()` and `mark_work_order_status()` via `Documents/contracts/test_work_order_api.php` | PASS |
| 6 | Part F: CLI Cron | `php DB/cron/run_maintenance.php` runs cleanly in CLI without HTML output | PASS |
| 7 | Part G: PHP Lint | `php -l` across all `.php` files in `ERP/` and `DB/` (`0` syntax errors) | PASS |
| 8 | Part G: Scratch DB | `DB/build_install.php` -> `DB/install_all.sql` imported cleanly into `zoho_fsm_verify` (`47` tables) and dropped | PASS |
| 9 | Part G: Tenant Isolation | Org 2 (`Test Company`) queries return `0` rows from Org 1 across `companies`, `work_orders`, `trips`, `service_reports`, `scheduled_maintenances` | PASS |
| 10 | Part D, E, F: Browser Flow | Trips (`TRP-1` + User Work History), Service Reports (`REP-1` + Send + Print preview), Scheduled Maintenances (`SM-1` + Run Now + Suspend/Resume + Setup link) | PASS |
