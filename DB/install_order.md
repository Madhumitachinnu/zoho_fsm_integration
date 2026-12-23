# Database Import Order & Dependencies

One database (`zoho_fsm`), one tenant key (`org_id`). Import the files below in this order, or run `php DB/build_install.php`
and import the generated `DB/install_all.sql` in one go (phpMyAdmin / MySQL CLI). Needs MariaDB/MySQL with `ADD COLUMN IF NOT EXISTS`
support (XAMPP's MariaDB is fine).

| # | File | Creates | Depends on |
|---|------|---------|-----------|
| 1 | `DB/schema.sql` | database, `organizations` | – |
| 2 | `Web/SignUp/signup.sql`, `Web/SignUp/verify/verify.sql`, `Web/SignIn/ResetPassword/reset_password.sql` | `signup` (login identity, links to its org), `otp_verification`, `password_reset` | – |
| 3 | `ERP/setup/profiles/profiles.sql`, `territories.sql`, `skills.sql` | profiles + permission matrix, territories, skills | `organizations` |
| 4 | `ERP/workforce/users/users.sql` (+ `crew`, `equipment`, `attendance`, `time_off`) | `users`, `user_names` view, crews, equipment, attendance, time off | profiles, territories, skills |
| 5 | `ERP/GettingStarted/Business/business.sql`, `ERP/Settings/settings.sql`, `ERP/Tax/tax.sql` | business, org settings, currencies, service locations, tax | `organizations` |
| 6 | `ERP/Catalog and Pricing/Services and Parts/…sql`, `Price Books/…sql` | `catalog_items` …, `price_books` … | `organizations` |
| 7 | `ERP/customers/companies/companies.sql`, `contacts/contacts.sql`, `assets/assets.sql` | companies, contacts + addresses, assets | `organizations`, `users`, catalog, price books |
| 8 | `ERP/work_order_management/work_orders/work_orders.sql` | `work_orders`, `work_order_lines`, … | `users`, `skills` |
| 9 | `requests/requests.sql`, `estimates/estimates.sql`, `service_appointments/service_appointments.sql` | requests, estimates, service appointments | contacts, assets, work orders, users |
| 10 | `ERP/workforce/trips/trips.sql`, `service_reports/…sql`, `scheduled_maintenances/…sql` | trips, service reports, maintenance plans | work orders |
| 11 | `DB/stubs/stub_dependencies.sql` | `stub_invoices` only (Invoices module not built yet) | – |
| 12 | `DB/seed.sql` | org 1 "Field Service" (template org) + org 2 "Test Company", profiles, permission matrix | all of the above |
| 13 | `DB/seed_demo.sql` *(optional)* | demo workforce data | `seed.sql` |

Org 1 is the **template org**: when a new account signs in for the first time, `DB/tenant.php` creates its organization and clones
org 1's profiles / permission matrix / field permissions into it. Do not delete org 1.

`DB/migrations/002_multi_org.sql` is history only. An existing Madhumita-side database (tables keyed by `signup_id`) cannot be upgraded in
place: re-import `install_all.sql` (module data is test data).
