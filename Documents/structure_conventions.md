# Zoho FSM Replica — Module Structure Conventions

Every functional module in `ERP/` follows a uniform per-module folder convention so UI markup, styling, client behavior, server controller logic, and database DDL stay isolated, predictable, and easy to integrate across teammates.

## 1. Directory & Naming Convention

```text
ERP/
  index.php                         <- Redirects to ERP_BASE_URL/home/dashboard/dashboard.php
  app/                              <- Shared shell assets (app.css, app.js)
  includes/                         <- Shared layout partials (header, footer, sidebar, topbar, setup_nav, helpers, layout, partials)
  placeholder/                      <- Shared unbuilt-module placeholder controller/view
  <group>/
    <module>/
      <module>.php                  <- Entrypoint controller + JSON ?action= endpoint switch
      <module>.html                 <- Pure UI markup + minimal escaped PHP echoes (data-* flags, CSRF/org)
      <module>.css                  <- Module-specific CSS only
      <module>.js                   <- Module-specific jQuery AJAX/UI controller only
      <module>.sql                  <- Module-owned tables (CREATE TABLE IF NOT EXISTS + INSERT IGNORE permission_definitions)
      <module>_view.php             <- Optional detail page controller (plus _view.html, _view.css, _view.js)
```

### Standard Group Folders
`home`, `customers`, `work_order_management`, `work_plan`, `billing`, `catalog_pricing`, `workforce`, `team_hub`, `reports`, `setup` (all lowercase `snake_case`).

## 2. Responsibility Rules

1. **`<module>.php` (Controller & JSON API)**
   - Bootstraps `ERP/includes/layout.php`.
   - Defines cleanly separated handler functions (`<module>_handle_<action>(): never`) using PDO prepared statements via `org_query()` / `db()`.
   - When `$_REQUEST['action']` is present, routes through a `switch ($action)` and exits with `json_response($success, $message, $data, $httpCode)` after `require_post_csrf()` (for mutations) and `require_perm_ajax(...)`.
   - When no `action` is supplied, validates page permission, fetches initial lookup data, calls `render_app_start(['extra_styles' => [module_asset_url(...)]])`, includes `__DIR__ . '/<module>.html'`, and calls `render_app_end([module_asset_url(...)])`.
2. **`<module>.html` (Markup Only)**
   - Holds ONLY HTML structure (cards, tables, filter panels, drawers, modals, empty states) and minimal `<?= e(...) ?>` escaped outputs.
   - No `<style>`, no `<script>`, no inline `style="..."`, no inline `on*="..."`, and no SQL queries or business logic.
   - Permission flags and runtime IDs are passed via `data-*` attributes on the module's root element.
3. **`<module>.css` & `<module>.js`**
   - Styles and scripts belong strictly to that module.
   - JS calls `<module>.php?action=<name>` using `window.APP_CONFIG.baseUrl` (derived from PHP constant `ERP_BASE_URL`).
4. **`<module>.sql` (Idempotent Module Schema)**
   - Contains `CREATE TABLE IF NOT EXISTS ...` with full constraints, keys, and foreign keys. No `DROP TABLE`.
   - Contains only that module's own `permission_definitions` rows via `INSERT IGNORE INTO` (no operational seed data).
   - Modules without database tables (such as `home/dashboard` and `placeholder`) omit `<module>.sql`.
5. **Centralized URL Constant (`ERP_BASE_URL`)**
   - Defined in `DB/config.php`. All links, stylesheets, scripts, and AJAX endpoints are built via `url_for()`, `module_asset_url()`, or `window.APP_CONFIG.baseUrl`.

---

## 3. Worked Example: `ERP/setup/skills/`

- **`ERP/setup/skills/skills.sql`**: Declares `CREATE TABLE IF NOT EXISTS skills (...)` and `INSERT IGNORE INTO permission_definitions (...)` for `module_key = 'skills'`.
- **`ERP/setup/skills/skills.php`**:
  - Defines `skills_handle_list()`, `skills_handle_save()`, and `skills_handle_delete()`.
  - Dispatches `?action=list`, `?action=save`, `?action=delete` via `switch ($action)`.
  - Without `action`, verifies `can('skills', 'view')`, sets `$canCreate`, `$canEdit`, `$canDelete`, loads `skills.html`, and links `skills.css` and `skills.js`.
- **`ERP/setup/skills/skills.html`**:
  - Root `#skillsRoot` exposes `data-can-create`, `data-can-edit`, `data-can-delete`.
  - Contains the table skeleton, empty state, and `#skillModal` form with zero inline CSS or JS.
- **`ERP/setup/skills/skills.css`**: Holds `.skills-heading`, `.skills-subtitle`, `.skills-empty-box`, `.skills-empty-desc`, `.skills-form-label`.
- **`ERP/setup/skills/skills.js`**: Calls `cfg.baseUrl + '/setup/skills/skills.php?action=list'`, `?action=save`, `?action=delete` using jQuery AJAX and `window.fsmPost()`.

