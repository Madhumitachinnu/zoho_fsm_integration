# Madhumita + Aishwarya integration (branch `integration/merged`)

Foundation: Aishwarya's multi-org model (`organizations` / `org_id` / `users` / profiles & permissions, `ERP/includes/`).
Madhumita's modules were ported onto it. Work Orders is owned by Aishwarya's module.

## Identity and tenancy
- `signup` (Madhumita's login) is the **account**. Each account owns **one organization** (`signup.org_id`) and is its Administrator `users` row (`signup.fsm_user_id`).
- `DB/tenant.php: bind_tenant()` runs after sign-in / OTP verify / social login. First time: creates the org (clones profiles, permission matrix, PII + field permissions, time-off reasons from org 1, adds a default territory and the admin user). Then sets
  `$_SESSION["org_id"]` (tenant) and `$_SESSION["fsm_user_id"]` (acting workforce user). `$_SESSION["user_id"]` stays the signup id.
- Every Madhumita table's `signup_id` is now `org_id` (FK `organizations`). Owners / assignees / timeline authors are `users.user_id`.
- Aishwarya's pages (`ERP/includes/helpers.php`) now require a signed-in account with an org (redirect to `Web/SignIn/signin.html`, JSON 401 for ajax). `accept_invite.php` stays public.
  `current_org()` / `current_user()` use the session identity; `ORG_ID` / `USER_ID` constants and the dev switchers remain only as stand-alone fallbacks.
- `DB/config.php` (PDO) reads the same `DB/.env` as `DB/db.php` (mysqli).

## Work Orders
- Madhumita's stub `work_orders` / `work_order_services` tables are gone. Requests → Convert, Estimates → Convert and Service Appointments → New Work Order call
  `create_work_order_from()` (`ERP/includes/legacy_bridge.php` glue). Appointment lifecycle updates the work order through `mark_work_order_status()`
  (New → Scheduled Appointment → In Progress → Completed; back to New when the last appointment is deleted).
- Contract additions: `work_orders.service_address_id` / `billing_address_id` (ids of the contact's `addresses` rows, next to the text copies); order lines accept `keep_price` (a converted estimate keeps the quoted price).
- Catalog `Goods` = contract `Parts` (mapped in `lookup_adapters.php`).

## Customers
- `contacts.company_id` and `assets.company_id` now have a real FK to `companies`. **Not done yet:** a Company picker on the Contacts / Assets / Requests / Estimates forms (the field is still a plain id there).

## Layout
- `ERP/customers/{companies,contacts,assets}`, `ERP/work_order_management/{work_orders,requests,estimates,service_appointments,service_reports,scheduled_maintenances}` (Madhumita's folders renamed to snake_case; paths fixed).
- Both sidebars link to every module; Aishwarya's placeholder links now point to the real pages. Madhumita's pages keep their own HTML shell (not yet moved into the PHP layout).

## Not verified
Nothing here has been run against a live PHP / MySQL yet. Done: all FK order/types checked statically across the 83 tables of `DB/install_all.sql`.

## Profile permissions on the JSON-API pages

`ERP/includes/permission_gate.php` applies Aishwarya's profile permissions (`permission_definitions` / `profile_permissions`)
to Madhumita's pages (Contacts, Assets, Requests, Estimates, Service Appointments, Dispatch Console, Price Books,
Services and Parts). Each page calls `perm_gate($uid, $me, "<module>", $action)` before its action switch:
reads need `view`, saves need `create` or `edit`, deletes `delete`, `owner_change` `change_owner`, `convert`
`convert_to_work_order`, Dispatch Console needs `access`. A deny answers HTTP 403 JSON. Known limit: `own` scope is
treated like `all` (no row-level ownership filter yet), and the static `.html` shells themselves are not gated (they hold no data).

## Who follows whom (alignment pass)
| Area | Source of truth |
|---|---|
| Organization, users, profiles, permissions, work orders, territories, skills, crews, time off | Workforce module (Aishwarya) |
| Contacts, assets, requests, estimates, appointments, price books, catalog, tax, addresses, sign-up / sign-in / onboarding | ERP modules (Madhumita) |
| Company name | `organizations.name` (Settings > Organization updates it; `business.business_name` is kept in step) |
| Timezone, currency, language, date / time format | `business` and `org_settings` (Madhumita's onboarding / Settings); the Workforce pages read them through `org_settings()` in `ERP/includes/helpers.php` |
| Look and feel | Madhumita's: Albert Sans, 240px sidebar `#1f2532`, 48px header, "Dec 24, 2026 12:34 AM" |

Changes in this pass: addresses carry a `territory_id` (pick-list of the org's territories, inherited by work orders); the Contact form has a
real Company picker (Requests / Estimates / Assets show the contact's company); the Dispatch Console shows territories, crew, skills and
approved time off; money and dates on the Workforce pages follow the organization's settings; the Workforce layout uses the shared
look; Madhumita's sidebar gained the Home group. Known leftovers: the two sets of pages still use different icon sets, and the
JS-rendered dates of Madhumita's pages are shown in server time (not converted to the organization's timezone).
