# Database Import Order & Dependencies

Import these files in exact dependency order when setting up `zoho_fsm` manually in phpMyAdmin or MySQL CLI (or run `php DB/build_install.php` and import the generated `DB/install_all.sql` in one shot):

1. `DB/schema.sql` — Creates database `zoho_fsm` and core table `organizations`. *(No dependencies)*
2. `ERP/setup/profiles/profiles.sql` — Creates `profiles`, `permission_definitions`, `profile_permissions`, `field_permissions`, `pii_fields`, and seeds profile/matrix `permission_definitions`. *(Depends on `organizations`)*
3. `ERP/setup/territories/territories.sql` — Creates `territories` and seeds `territories` `permission_definitions`. *(Depends on `organizations`)*
4. `ERP/setup/skills/skills.sql` — Creates `skills` and seeds `skills` `permission_definitions`. *(Depends on `organizations`)*
5. `ERP/workforce/users/users.sql` — Creates `users`, `user_notes`, `user_timeline`, `user_territories`, `user_skills`, and seeds `users`/`user_management`/`user_location` `permission_definitions`. *(Depends on `organizations`, `profiles`, `territories`, `skills`)*
6. `ERP/workforce/crew/crew.sql` — Creates `crews`, `crew_members`, `crew_territories`, `crew_skills`, and seeds `crew` `permission_definitions`. *(Depends on `organizations`, `users`, `territories`, `skills`)*
7. `ERP/workforce/equipment/equipment.sql` — Creates `equipment` and seeds `equipment` `permission_definitions`. *(Depends on `organizations`)*
8. `ERP/workforce/attendance/attendance.sql` — Creates `attendance`, `attendance_sessions`, and seeds `attendance_logs` `permission_definitions`. *(Depends on `organizations`, `users`)*
9. `ERP/workforce/time_off/time_off.sql` — Creates `time_off_reasons`, `time_off`, and seeds `time_off` `permission_definitions`. *(Depends on `organizations`, `users`)*
10. `ERP/customers/companies/companies.sql` — Creates `companies`, `company_addresses`, `company_notes`, `company_timeline`. *(Depends on `organizations`, `users`)*
11. `ERP/work_order_management/work_orders/work_orders.sql` — Creates `work_orders`, `work_order_lines`, `work_order_skills`, `work_order_tasks`, `work_order_notes`, `work_order_timeline`. *(Depends on `organizations`, `users`, `skills`)*
12. `ERP/workforce/trips/trips.sql` — Creates `trips`. *(Depends on `organizations`, `users`)*
13. `ERP/work_order_management/service_reports/service_reports.sql` — Creates `service_reports`, `service_report_timeline`. *(Depends on `organizations`, `users`, `work_orders`)*
14. `ERP/work_order_management/scheduled_maintenances/scheduled_maintenances.sql` — Creates `scheduled_maintenances`, `scheduled_maintenance_jobs`. *(Depends on `organizations`, `users`)*
15. `DB/stubs/stub_dependencies.sql` — Temporary stub tables for teammate-owned modules (`stub_price_books`, `stub_catalog_items`, `stub_price_book_items`, `stub_tax_rates`, `stub_contacts`, `stub_assets`, `stub_requests`, `stub_estimates`, `stub_service_appointments`, `stub_invoices`).
16. `DB/seed.sql` — Seeds initial organizations (`Field Service`, `Test Company`), built-in profiles, initial administrators/users, default territories, `time_off_reasons`, `profile_permissions`, `pii_fields`, and `field_permissions`. *(Depends on all tables above)*
17. `DB/seed_demo.sql` *(optional)* — Seeds demo users (Karthik, Meena, Ravi, Arun, Suresh, Dinesh), skills, Crew Alpha, sample equipment, attendance logs, time off records, and stub dependency demo rows. *(Depends on `DB/seed.sql`)*

> Note: `DB/migrations/002_multi_org.sql` is preserved as historical reference only and does not need to be executed on fresh installs.

