# Restructure Map & Regression Checklist

Backup created before restructure:
- Database export: `Documents/backup_before_restructure.sql` (`zoho_fsm`)
- Folder backup: `Documents/backup_before_restructure/` (`Assets/`, `DB/`, `ERP/` — 90 files)

---

## File Inventory & Restructure Map

| Old Path | New Path | Notes |
| --- | --- | --- |
| `Assets/reference.txt` | `Assets/reference.txt` | Keep as is (CDN reference links) |
| `DB/config.php` | `DB/config.php` | Keep; define `ERP_BASE_URL` cleanly instead of hardcoded/legacy `APP_BASE_URL` paths |
| `DB/migrations/002_multi_org.sql` | `DB/migrations/002_multi_org.sql` | Keep as history only |
| `DB/schema.sql` | `DB/schema.sql` | Slim down to core shared objects only (`CREATE DATABASE zoho_fsm`, `organizations`) |
| `DB/seed.sql` | `DB/seed.sql` | Keep seed rows (`organizations`, `profiles`, `users`, `territories`, `profile_permissions`, `field_permissions`, `pii_fields`, `time_off_reasons`); move `permission_definitions` rows to owning module `.sql` files; make idempotent (`INSERT IGNORE`) |
| `DB/seed_demo.sql` | `DB/seed_demo.sql` | Keep as optional demo seed |
| *(new)* | `DB/install_order.md` | Documents SQL import order and foreign-key dependencies |
| *(new)* | `DB/build_install.php` | Concatenates schema + module `.sql` files + `seed.sql` into `DB/install_all.sql` |
| *(generated)* | `DB/install_all.sql` | Generated one-shot SQL import script for phpMyAdmin |
| `ERP/index.php` | `ERP/index.php` | Keep root entrypoint; redirect to `home/dashboard/dashboard.php` using `ERP_BASE_URL` |
| `ERP/placeholder.php` | `ERP/placeholder/placeholder.php`, `placeholder.html`, `placeholder.css`, `placeholder.js` | Split into per-module controller/markup/style/script |
| `ERP/app/app.css` | `ERP/app/app.css` | Keep shared shell/layout CSS; move dashboard KPI/widget styles to `dashboard.css` and profile row styles to `profiles.css` |
| `ERP/app/app.js` | `ERP/app/app.js` | Keep shared utilities; route DEV org/profile switchers to `setup/profiles/profiles.php?action=...`, handle `[data-toast]` and `[data-toggle-body]` |
| `ERP/includes/header.php` | `ERP/includes/header.php` | Keep shared head; build CDN/CSS/script tags from `ERP_BASE_URL`; link module CSS (`extra_styles`) |
| `ERP/includes/footer.php` | `ERP/includes/footer.php` | Keep shared footer; include `app.js` and module `extra_scripts` |
| `ERP/includes/helpers.php` | `ERP/includes/helpers.php` | Keep shared auth, CSRF, `can()`, `org_query()`, sidebar & setup nav URLs updated to `ERP_BASE_URL` + new paths |
| `ERP/includes/layout.php` | `ERP/includes/layout.php` | Keep layout wrapper coordinating header, sidebar/setup nav, main, footer |
| `ERP/includes/setup_nav.php` | `ERP/includes/setup_nav.php` | Keep Setup left nav; update back link via `url_for()` |
| `ERP/includes/sidebar.php` | `ERP/includes/sidebar.php` | Keep collapsible sidebar; update home link via `url_for()` |
| `ERP/includes/topbar.php` | `ERP/includes/topbar.php` | Keep topbar, quick-create links, avatar drawer; update all URLs to new module entrypoints |
| `ERP/includes/partials/empty_state.php` | `ERP/includes/partials/empty_state.php` | Keep shared empty state helper; move inline style to `app.css` |
| `ERP/home/dashboard.php` | `ERP/home/dashboard/dashboard.php`, `dashboard.html`, `dashboard.css`, `dashboard.js` | Split into dashboard module folder (no `.sql`) |
| `ERP/setup/profiles/index.php` | `ERP/setup/profiles/profiles.php`, `profiles.html`, `profiles.css`, `profiles.js`, `profiles.sql` | Entry controller + list view + Clone modal + merged AJAX switch |
| `ERP/setup/profiles/edit.php` | `ERP/setup/profiles/profiles_view.php`, `profiles_view.html`, `profiles_view.css`, `profiles_view.js` | Detail/editor page renamed to `profiles_view.*` |
| `ERP/setup/profiles/field_permissions.php` | `ERP/setup/profiles/field_permissions.php`, `field_permissions.html`, `field_permissions.css`, `field_permissions.js` | Split stretch sub-page markup/JS/CSS cleanly |
| `ERP/setup/profiles/pii_fields.php` | `ERP/setup/profiles/pii_fields.php`, `pii_fields.html`, `pii_fields.css`, `pii_fields.js` | Split stretch sub-page markup/JS/CSS cleanly |
| `ERP/setup/profiles/profiles.js` | `ERP/setup/profiles/profiles.js` + `profiles_view.js` | Split list/clone JS vs detail/matrix dependency JS, pointing to `profiles.php?action=...` |
| `ERP/setup/profiles/ajax/_rules.php` | `ERP/setup/profiles/profiles.php` | Merged as `enforce_profile_dependencies()` |
| `ERP/setup/profiles/ajax/clone.php` | `ERP/setup/profiles/profiles.php` (`?action=clone`) | Merged action handler, then deleted |
| `ERP/setup/profiles/ajax/save.php` | `ERP/setup/profiles/profiles.php` (`?action=save`) | Merged action handler, then deleted |
| `ERP/setup/profiles/ajax/save_field_permissions.php` | `ERP/setup/profiles/profiles.php` (`?action=save_field_permissions`) | Merged action handler, then deleted |
| `ERP/setup/profiles/ajax/switch_dev_org.php` | `ERP/setup/profiles/profiles.php` (`?action=switch_dev_org`) | Merged action handler, then deleted |
| `ERP/setup/profiles/ajax/switch_dev_profile.php` | `ERP/setup/profiles/profiles.php` (`?action=switch_dev_profile`) | Merged action handler, then deleted |
| `ERP/setup/skills/index.php` | `ERP/setup/skills/skills.php`, `skills.html`, `skills.css`, `skills.js`, `skills.sql` | Split controller/markup/style/script/SQL |
| `ERP/setup/skills/skills.js` | `ERP/setup/skills/skills.js` | Update endpoints to `skills.php?action=...` & data attributes |
| `ERP/setup/skills/ajax/list.php` | `ERP/setup/skills/skills.php` (`?action=list`) | Merged action handler, then deleted |
| `ERP/setup/skills/ajax/save.php` | `ERP/setup/skills/skills.php` (`?action=save`) | Merged action handler, then deleted |
| `ERP/setup/skills/ajax/delete.php` | `ERP/setup/skills/skills.php` (`?action=delete`) | Merged action handler, then deleted |
| `ERP/setup/territories/index.php` | `ERP/setup/territories/territories.php`, `territories.html`, `territories.css`, `territories.js`, `territories.sql` | Split controller/markup/style/script/SQL |
| `ERP/setup/territories/territories.js` | `ERP/setup/territories/territories.js` | Update endpoints to `territories.php?action=...` & `users_view.php` link |
| `ERP/setup/territories/ajax/list.php` | `ERP/setup/territories/territories.php` (`?action=list`) | Merged action handler, then deleted |
| `ERP/setup/territories/ajax/detail.php` | `ERP/setup/territories/territories.php` (`?action=detail`) | Merged action handler, then deleted |
| `ERP/setup/territories/ajax/save.php` | `ERP/setup/territories/territories.php` (`?action=save`) | Merged action handler, then deleted |
| `ERP/setup/territories/ajax/toggle_status.php` | `ERP/setup/territories/territories.php` (`?action=toggle_status`) | Merged action handler, then deleted |
| `ERP/setup/territories/ajax/add_resource.php` | `ERP/setup/territories/territories.php` (`?action=add_resource`) | Merged action handler, then deleted |
| `ERP/workforce/users/index.php` | `ERP/workforce/users/users.php`, `users.html`, `users.css`, `users.js`, `users.sql` | Split controller/markup/style/script/SQL |
| `ERP/workforce/users/view.php` | `ERP/workforce/users/users_view.php`, `users_view.html`, `users_view.css`, `users_view.js` | Detail page renamed to `users_view.*` |
| `ERP/workforce/users/accept_invite.php` | `ERP/workforce/users/accept_invite.php`, `accept_invite.html`, `accept_invite.css` | Split invite acceptance controller & markup cleanly |
| `ERP/workforce/users/users.js` | `ERP/workforce/users/users.js` | Update endpoints to `users.php?action=...` and `users_view.php` |
| `ERP/workforce/users/user_detail.js` | `ERP/workforce/users/users_view.js` | Renamed; update endpoints to `users.php?action=...` & `users.php` |
| `ERP/workforce/users/ajax/list.php` | `ERP/workforce/users/users.php` (`?action=list`) | Merged action handler, then deleted |
| `ERP/workforce/users/ajax/create.php` | `ERP/workforce/users/users.php` (`?action=create`) | Merged action handler, then deleted |
| `ERP/workforce/users/ajax/update.php` | `ERP/workforce/users/users.php` (`?action=update`) | Merged action handler, then deleted |
| `ERP/workforce/users/ajax/toggle_status.php` | `ERP/workforce/users/users.php` (`?action=toggle_status`) | Merged action handler, then deleted |
| `ERP/workforce/users/ajax/delete.php` | `ERP/workforce/users/users.php` (`?action=delete`) | Merged action handler, then deleted |
| `ERP/workforce/users/ajax/reinvite.php` | `ERP/workforce/users/users.php` (`?action=reinvite`) | Merged action handler, then deleted |
| `ERP/workforce/users/ajax/timeline.php` | `ERP/workforce/users/users.php` (`?action=timeline`) | Merged action handler, then deleted |
| `ERP/workforce/users/ajax/save_territory.php` | `ERP/workforce/users/users.php` (`?action=save_territory`) | Merged action handler, then deleted |
| `ERP/workforce/users/ajax/save_skill.php` | `ERP/workforce/users/users.php` (`?action=save_skill`) | Merged action handler, then deleted |
| `ERP/workforce/users/ajax/delete_skill.php` | `ERP/workforce/users/users.php` (`?action=delete_skill`) | Merged action handler, then deleted |
| `ERP/workforce/users/ajax/save_note.php` | `ERP/workforce/users/users.php` (`?action=save_note`) | Merged action handler, then deleted |
| `ERP/workforce/users/ajax/delete_note.php` | `ERP/workforce/users/users.php` (`?action=delete_note`) | Merged action handler, then deleted |
| `ERP/workforce/crew/index.php` | `ERP/workforce/crew/crew.php`, `crew.html`, `crew.css`, `crew.js`, `crew.sql` | Split controller/markup/style/script/SQL |
| `ERP/workforce/crew/view.php` | `ERP/workforce/crew/crew_view.php`, `crew_view.html`, `crew_view.css`, `crew_view.js` | Detail page renamed to `crew_view.*` |
| `ERP/workforce/crew/crew.js` | `ERP/workforce/crew/crew.js` + `crew_view.js` | Split list JS vs detail JS; update endpoints to `crew.php?action=...` |
| `ERP/workforce/crew/ajax/list.php` | `ERP/workforce/crew/crew.php` (`?action=list`) | Merged action handler, then deleted |
| `ERP/workforce/crew/ajax/save.php` | `ERP/workforce/crew/crew.php` (`?action=save`) | Merged action handler, then deleted |
| `ERP/workforce/crew/ajax/deactivate.php` | `ERP/workforce/crew/crew.php` (`?action=deactivate`) | Merged action handler, then deleted |
| `ERP/workforce/crew/ajax/save_member.php` | `ERP/workforce/crew/crew.php` (`?action=save_member`) | Merged action handler, then deleted |
| `ERP/workforce/crew/ajax/set_lead.php` | `ERP/workforce/crew/crew.php` (`?action=set_lead`) | Merged action handler, then deleted |
| `ERP/workforce/crew/ajax/save_territory.php` | `ERP/workforce/crew/crew.php` (`?action=save_territory`) | Merged action handler, then deleted |
| `ERP/workforce/crew/ajax/save_skill.php` | `ERP/workforce/crew/crew.php` (`?action=save_skill`) | Merged action handler, then deleted |
| `ERP/workforce/crew/ajax/delete_skill.php` | `ERP/workforce/crew/crew.php` (`?action=delete_skill`) | Merged action handler, then deleted |
| `ERP/workforce/equipment/index.php` | `ERP/workforce/equipment/equipment.php`, `equipment.html`, `equipment.css`, `equipment.js`, `equipment.sql` | Split controller/markup/style/script/SQL |
| `ERP/workforce/equipment/view.php` | `ERP/workforce/equipment/equipment_view.php`, `equipment_view.html`, `equipment_view.css`, `equipment_view.js` | Detail page renamed to `equipment_view.*` |
| `ERP/workforce/equipment/equipment.js` | `ERP/workforce/equipment/equipment.js` + `equipment_view.js` | Split list JS vs detail JS; update endpoints to `equipment.php?action=...` |
| `ERP/workforce/equipment/ajax/list.php` | `ERP/workforce/equipment/equipment.php` (`?action=list`) | Merged action handler, then deleted |
| `ERP/workforce/equipment/ajax/save.php` | `ERP/workforce/equipment/equipment.php` (`?action=save`) | Merged action handler, then deleted |
| `ERP/workforce/equipment/ajax/delete.php` | `ERP/workforce/equipment/equipment.php` (`?action=delete`) | Merged action handler, then deleted |
| `ERP/workforce/attendance/index.php` | `ERP/workforce/attendance/attendance.php`, `attendance.html`, `attendance.css`, `attendance.js`, `attendance.sql` | Split controller/markup/style/script/SQL |
| `ERP/workforce/attendance/attendance.js` | `ERP/workforce/attendance/attendance.js` | Update endpoints to `attendance.php?action=...` and `users_view.php` |
| `ERP/workforce/attendance/ajax/_calc.php` | `ERP/workforce/attendance/attendance.php` | Merged as `recalculate_attendance_row()` |
| `ERP/workforce/attendance/ajax/checkin.php` | `ERP/workforce/attendance/attendance.php` (`?action=checkin`) | Merged action handler, then deleted |
| `ERP/workforce/attendance/ajax/checkout.php` | `ERP/workforce/attendance/attendance.php` (`?action=checkout`) | Merged action handler, then deleted |
| `ERP/workforce/attendance/ajax/list_my.php` | `ERP/workforce/attendance/attendance.php` (`?action=list_my`) | Merged action handler, then deleted |
| `ERP/workforce/attendance/ajax/list_team.php` | `ERP/workforce/attendance/attendance.php` (`?action=list_team`) | Merged action handler, then deleted |
| `ERP/workforce/attendance/ajax/save_log.php` | `ERP/workforce/attendance/attendance.php` (`?action=save_log`) | Merged action handler, then deleted |
| `ERP/workforce/time_off/index.php` | `ERP/workforce/time_off/time_off.php`, `time_off.html`, `time_off.css`, `time_off.js`, `time_off.sql` | Split controller/markup/style/script/SQL |
| `ERP/workforce/time_off/view.php` | `ERP/workforce/time_off/time_off_view.php`, `time_off_view.html`, `time_off_view.css`, `time_off_view.js` | Detail page renamed to `time_off_view.*` |
| `ERP/workforce/time_off/time_off.js` | `ERP/workforce/time_off/time_off.js` + `time_off_view.js` | Split list JS vs detail JS; update endpoints to `time_off.php?action=...` |
| `ERP/workforce/time_off/ajax/list.php` | `ERP/workforce/time_off/time_off.php` (`?action=list`) | Merged action handler, then deleted |
| `ERP/workforce/time_off/ajax/save.php` | `ERP/workforce/time_off/time_off.php` (`?action=save`) | Merged action handler, then deleted |
| `ERP/workforce/time_off/ajax/delete.php` | `ERP/workforce/time_off/time_off.php` (`?action=delete`) | Merged action handler, then deleted |

Group directories reserved at `ERP/` root: `home`, `customers`, `work_order_management`, `work_plan`, `billing`, `catalog_pricing`, `workforce`, `team_hub`, `reports`, `setup`, plus `placeholder/`.

---

## Regression Checklist (Pre-Restructure Baseline)

### 1. Page URLs
- `ERP/index.php` (redirects to Dashboard)
- `ERP/home/dashboard/dashboard.php` (was `ERP/home/dashboard.php`)
- `ERP/placeholder/placeholder.php?module=...` (was `ERP/placeholder.php`)
- `ERP/setup/profiles/profiles.php` (was `ERP/setup/profiles/index.php`)
- `ERP/setup/profiles/profiles_view.php?id=...` (was `ERP/setup/profiles/edit.php?id=...`)
- `ERP/setup/profiles/field_permissions.php`
- `ERP/setup/profiles/pii_fields.php`
- `ERP/setup/skills/skills.php` (was `ERP/setup/skills/index.php`)
- `ERP/setup/territories/territories.php` (was `ERP/setup/territories/index.php`)
- `ERP/workforce/users/users.php` (was `ERP/workforce/users/index.php`)
- `ERP/workforce/users/users_view.php?id=...` (was `ERP/workforce/users/view.php?id=...`)
- `ERP/workforce/users/accept_invite.php?token=...`
- `ERP/workforce/crew/crew.php` (was `ERP/workforce/crew/index.php`)
- `ERP/workforce/crew/crew_view.php?id=...` (was `ERP/workforce/crew/view.php?id=...`)
- `ERP/workforce/equipment/equipment.php` (was `ERP/workforce/equipment/index.php`)
- `ERP/workforce/equipment/equipment_view.php?id=...` (was `ERP/workforce/equipment/view.php?id=...`)
- `ERP/workforce/attendance/attendance.php` (was `ERP/workforce/attendance/index.php`)
- `ERP/workforce/time_off/time_off.php` (was `ERP/workforce/time_off/index.php`)
- `ERP/workforce/time_off/time_off_view.php?id=...` (was `ERP/workforce/time_off/view.php?id=...`)

### 2. AJAX Actions (`?action=...`)
- **Profiles (`profiles.php`)**: `clone` (POST), `save` (POST), `save_field_permissions` (POST), `switch_dev_org` (POST), `switch_dev_profile` (POST)
- **Skills (`skills.php`)**: `list` (GET), `save` (POST), `delete` (POST)
- **Territories (`territories.php`)**: `list` (GET), `detail` (GET), `save` (POST), `toggle_status` (POST), `add_resource` (POST)
- **Users (`users.php`)**: `list` (GET), `create` (POST), `update` (POST), `toggle_status` (POST), `delete` (POST), `reinvite` (POST), `timeline` (GET), `save_territory` (POST), `save_skill` (POST), `delete_skill` (POST), `save_note` (POST), `delete_note` (POST)
- **Crew (`crew.php`)**: `list` (GET), `save` (POST), `deactivate` (POST), `save_member` (POST), `set_lead` (POST), `save_territory` (POST), `save_skill` (POST), `delete_skill` (POST)
- **Equipment (`equipment.php`)**: `list` (GET), `save` (POST), `delete` (POST)
- **Attendance (`attendance.php`)**: `checkin` (POST), `checkout` (POST), `list_my` (GET), `list_team` (GET), `save_log` (POST)
- **Time Off (`time_off.php`)**: `list` (GET), `save` (POST), `delete` (POST)

### 3. Modals, Drawers & Forms
- **Global Shell**: Sidebar collapse/expand, mobile sidebar drawer, Topbar Quick Create dropdown, Setup gear -> Profiles, Notifications dropdown, Avatar offcanvas drawer, DEV Org Switcher, DEV View-as-Profile Switcher
- **Setup Home Left Nav**: Live search, collapsible groups, all kept placeholder links
- **Profiles**: Clone a Profile modal (`#cloneProfileModal`), Permission Matrix editor (`#profileEditorForm`) with read-only system profiles & live/server dependency rules, Field Level Permissions form (`#btnSaveFieldPerms`), PII Fields search
- **Skills**: Empty state / list view, search, Create/Edit Skill modal (`#skillModal`)
- **Territories**: Active/Inactive filter & search, Create/Edit Territory drawer (`#territoryDrawer`), Territory Detail drawer (`#territoryDetailDrawer`) with Resources/Overview tabs, Add Resource modal (`#addResourceModal`)
- **Users**: Status dropdown (Active/Inactive/Invited/Deleted), Simple & Advanced left filter panels, Header profile filter, Pagination & per-page selector, Add User drawer (`#addUserDrawer`) with single-Administrator enforcement, Reinvite & Copy invite link, Dev Accept Invite page, User Details (`users_view.php`) tabs (Timeline with filters, Calendar shell, Work history shells, Availability live Time Off & Attendance + Shifts shell, Work profile Territories/Crew/Skills, Notes & Attachments), Edit User drawer (`#editUserDrawer`), Create/Edit Territory modal (`#userTerritoryModal`), Assign Skill drawer (`#assignSkillDrawer`), Add Note modal (`#addNoteModal`), Delete User with Transfer Ownership modal (`#deleteUserModal`)
- **Crew**: Empty state / Active & Inactive filter & search, Create Crew drawer (`#crewDrawer`), Crew Detail (`crew_view.php`) tabs (Crew Members, Territories, Skills, Service Appointments & Calendar shells), Edit Crew drawer (`#editCrewDrawer`), Create/Edit Member modal (`#crewMemberModal`) with past-date lock & overlap/territory/size validation, Change Lead modal (`#changeLeadModal`), Assign Territory modal (`#crewTerritoryModal`), Assign Skill modal (`#crewSkillModal`), Deactivate Crew
- **Equipment**: Empty state / Status & Type filter & search, Create/Edit Equipment drawer (`#equipmentDrawer`), Equipment Detail (`equipment_view.php`) summary & tabs + Edit/Delete
- **Attendance**: Team Data / My Data tabs, Self Check-In/Check-Out live timer (`#btnAttCheckInOut`), Team Data Day/Week toggle + Crew filter + search + date navigation, My Data Week/Month + Timeline/List toggle, Create Attendance Log modal (`#attLogModal`)
- **Time Off**: Empty state / Scope dropdown (All/My Time Off), Filter panel toggle & filters, Create/Edit Time Off drawer (`#timeOffDrawer`) with Date/DateTime switching, Service Resource Lookup modal (`#srPickerModal`), Overlap/date validation, Time Off Detail (`time_off_view.php`) + Delete

