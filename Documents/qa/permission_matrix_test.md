# Permission Matrix Verification (`can()` + Server Enforcement)

Verified against `zoho_fsm` (`org_id = 1`) across all five built-in profiles using `scratch/run_qa_checks.php` and browser `"View as profile"` switcher:

| Module / Action | Administrator | Dispatcher | Call Center Agent | Field Agent | Limited Field Agent |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `companies.view(own)` | 1 | 1 | 1 | 1 | 1 |
| `companies.create(own)` | 1 | 1 | 1 | 1 | 1 |
| `companies.edit(own)` | 1 | 1 | 1 | 1 | 0 |
| `companies.delete(own)` | 1 | 1 | 1 | 0 | 0 |
| `companies.change_owner(all)` | 1 | 1 | 0 | 0 | 0 |
| `work_orders.view(own)` | 1 | 1 | 1 | 1 | 1 |
| `work_orders.create(own)` | 1 | 1 | 1 | 1 | 0 |
| `work_orders.edit(own)` | 1 | 1 | 1 | 1 | 0 |
| `work_orders.edit_line_items(own)` | 1 | 1 | 1 | 1 | 0 |
| `trips.view(own)` | 1 | 1 | 1 | 1 | 1 |
| `trips.create(own)` | 1 | 1 | 1 | 1 | 1 |
| `trips.edit(own)` | 1 | 1 | 1 | 1 | 1 |
| `trips.delete(all)` | 1 | 1 | 0 | 0 | 0 |
| `service_reports.view(own)` | 1 | 1 | 1 | 1 | 1 |
| `service_reports.create(own)` | 1 | 1 | 1 | 1 | 1 |
| `service_reports.edit(all)` | 1 | 1 | 0 | 0 | 0 |
| `service_reports.send(own)` | 1 | 1 | 1 | 1 | 1 |
| `scheduled_maintenances.view(all)` | 1 | 1 | 0 | 0 | 0 |
| `scheduled_maintenances.create(all)` | 1 | 1 | 0 | 0 | 0 |
