# Zoho FSM Replica (`ZohoFSM_Task`)

Internal learning replica built with PHP 8 (PDO), MySQL (InnoDB, `utf8mb4`), Bootstrap 5, Bootstrap Icons, and jQuery.

## 1. XAMPP & Database Setup
1. Start **Apache** and **MySQL** in XAMPP Control Panel.
2. Open phpMyAdmin (`http://localhost/phpmyadmin`) and import `DB/install_all.sql` (creates `zoho_fsm`, all tables of every module, and built-in seed data).
   - To rebuild `DB/install_all.sql` from `DB/install_order.md`:
     ```bash
     php DB/build_install.php
     ```
   - Optional demo data: import `DB/seed_demo.sql`.
3. Copy `DB/.env.example` to `DB/.env` (DB credentials, Google/LinkedIn keys, Gmail sender).
4. Open `http://localhost/<folder>/Web/LandingPage/landing_page.html`, sign up, verify the OTP, finish getting started. Your account gets its own organization (see `Documents/integration/integration_notes.md`).

## 2. Implemented Modules
- **Home**: Dashboard (`ERP/home/dashboard/dashboard.php`)
- **Customers**: Companies (`ERP/customers/companies/companies.php`, `companies_view.php`)
- **Work Order Management**:
  - Work Orders (`ERP/work_order_management/work_orders/work_orders.php`, `work_orders_view.php`)
  - Service Reports (`ERP/work_order_management/service_reports/service_reports.php`, `service_reports_view.php`)
  - Scheduled Maintenances (`ERP/work_order_management/scheduled_maintenances/scheduled_maintenances.php`, `scheduled_maintenances_view.php`, also linked from Setup > Maintenance Plans)
- **Workforce**: Users, Crew, Equipment, Attendance, Time Off, Trips (`ERP/workforce/trips/trips.php`)
- **Setup**: Territories, Skills, Profiles, Field Level Permissions, PII Fields

## 3. Teammate Integration & Cron
- **Lookup Adapters**: `ERP/includes/lookup_adapters.php` + temporary stub tables in `DB/stubs/stub_dependencies.sql` (drop when real teammate modules arrive).
- **Work Orders Contract**: `Documents/contracts/work_orders_contract.md` and `ERP/includes/work_order_api.php`.
- **Scheduled Maintenance CLI**: `php DB/cron/run_maintenance.php` (Windows Task Scheduler ready).

### Running the Workforce / Work Orders pages stand-alone (Aishwarya's demo data)
Set `FSM_STANDALONE=1` in `DB/.env` (see `DB/.env.example`). The pages then open without signing in, as organization 1
"Field Service" (`DB/seed.sql`, plus `DB/seed_demo.sql` if imported), and the dev organization / "view as profile" switchers
can cross organizations. Leave it `0` for the integrated app, where every page needs a signed-in account and sees only its own
organization. Note: `DB/install_all.sql` contains `USE zoho_fsm;` - when importing into another database name, substitute it first.
