# Zoho FSM Replica — Setup, Structure & Regression Guide

## 1. Local Setup (XAMPP on Windows)

1. Start **Apache** and **MySQL** in the XAMPP Control Panel.
2. Verify database credentials in `DB/config.php`:
   - Host: `localhost` | Port: `3306` | Database: `zoho_fsm` | Username: `root` | Password: `""`
3. Open **http://localhost/ZohoFSM_Task/ERP/** (redirects automatically via `ERP_BASE_URL` to Home > Dashboard).

## 2. Database Import Order

See `DB/install_order.md` for full dependency notes.

### Option A — One-Shot Import (Recommended)
1. Regenerate `DB/install_all.sql` if any `.sql` file changed:
   ```powershell
   php DB/build_install.php
   ```
2. Import **`DB/install_all.sql`** in phpMyAdmin (creates `zoho_fsm`, all 22 tables across core + module `.sql` files, 810 `permission_definitions`, and `DB/seed.sql` data).
3. *(Optional)* Import **`DB/seed_demo.sql`** to populate demo users (Karthik, Meena, Ravi, Arun, Suresh, Dinesh — single Administrator Aishwarya Saravanan per org), skills, Crew Alpha, sample equipment, attendance logs, and time off records.

### Option B — Manual Step-by-Step Import Order
1. `DB/schema.sql` *(creates database + `organizations`)*
2. `ERP/setup/profiles/profiles.sql`
3. `ERP/setup/territories/territories.sql`
4. `ERP/setup/skills/skills.sql`
5. `ERP/workforce/users/users.sql`
6. `ERP/workforce/crew/crew.sql`
7. `ERP/workforce/equipment/equipment.sql`
8. `ERP/workforce/attendance/attendance.sql`
9. `ERP/workforce/time_off/time_off.sql`
10. `DB/seed.sql`
11. `DB/seed_demo.sql` *(optional demo dataset)*

## 3. Module URLs

- **ERP Entry**: `http://localhost/ZohoFSM_Task/ERP/`
- **Home > Dashboard**: `http://localhost/ZohoFSM_Task/ERP/home/dashboard/dashboard.php`
- **Setup > Security Control > Profiles**: `http://localhost/ZohoFSM_Task/ERP/setup/profiles/profiles.php`
- **Setup > Security Control > Profile Details**: `http://localhost/ZohoFSM_Task/ERP/setup/profiles/profiles_view.php?id=1`
- **Setup > Security Control > Field Level Permissions**: `http://localhost/ZohoFSM_Task/ERP/setup/profiles/field_permissions.php`
- **Setup > Security Control > PII Fields**: `http://localhost/ZohoFSM_Task/ERP/setup/profiles/pii_fields.php`
- **Setup > Workforce > Territories**: `http://localhost/ZohoFSM_Task/ERP/setup/territories/territories.php`
- **Setup > Workforce > Skills**: `http://localhost/ZohoFSM_Task/ERP/setup/skills/skills.php`
- **Workforce > Users**: `http://localhost/ZohoFSM_Task/ERP/workforce/users/users.php`
- **Workforce > User Details**: `http://localhost/ZohoFSM_Task/ERP/workforce/users/users_view.php?id=1`
- **Workforce > Crew**: `http://localhost/ZohoFSM_Task/ERP/workforce/crew/crew.php`
- **Workforce > Crew Details**: `http://localhost/ZohoFSM_Task/ERP/workforce/crew/crew_view.php?id=1`
- **Workforce > Equipment**: `http://localhost/ZohoFSM_Task/ERP/workforce/equipment/equipment.php`
- **Workforce > Equipment Details**: `http://localhost/ZohoFSM_Task/ERP/workforce/equipment/equipment_view.php?id=1`
- **Workforce > Attendance**: `http://localhost/ZohoFSM_Task/ERP/workforce/attendance/attendance.php`
- **Workforce > Time Off**: `http://localhost/ZohoFSM_Task/ERP/workforce/time_off/time_off.php`
- **Workforce > Time Off Details**: `http://localhost/ZohoFSM_Task/ERP/workforce/time_off/time_off_view.php?id=1`

## 4. Built-in DEV Controls

- **Org Switcher** (`Field Service (1)` / `Test Company (2)`): switches active tenant (`org_id`) in session for strict multi-org isolation testing.
- **View as Profile** switcher: impersonates any profile in the active organization to test `can()` UI visibility and HTTP 403 server-side enforcement.

