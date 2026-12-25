<?php
// Shared identity/org helpers, CSRF protection, permission checks, org-scoped query helper, and navigation config.

declare(strict_types=1);

require_once __DIR__ . '/../../DB/config.php';

if (session_status() === PHP_SESSION_NONE && !headers_sent()) {
    session_start();
}

// Every ERP page needs a signed-in account (Web/SignIn) with an organization (DB/tenant.php).
// A page that must stay public (invite acceptance) defines ERP_PUBLIC_PAGE before including this file.
if (!defined('ERP_PUBLIC_PAGE') && (empty($_SESSION['user_id']) || empty($_SESSION['org_id']))) {
    $isAjaxRequest = !empty($_REQUEST['action']) || strtolower($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') === 'xmlhttprequest';
    if ($isAjaxRequest) {
        http_response_code(401);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['success' => false, 'signed_in' => false, 'message' => 'Session expired, please sign in again', 'data' => []]);
    } else {
        header('Location: ' . preg_replace('#/ERP$#', '', ERP_BASE_URL) . '/Web/SignIn/signin.html');
    }
    exit;
}

set_exception_handler(function (Throwable $ex): void {
    $isAjax = !empty($_REQUEST['action'])
        || (strpos(str_replace('\\', '/', $_SERVER['SCRIPT_NAME'] ?? ''), '/ajax/') !== false)
        || (strtolower($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') === 'xmlhttprequest');
    if ($isAjax) {
        if (!headers_sent()) {
            http_response_code(500);
            header('Content-Type: application/json; charset=utf-8');
        }
        echo json_encode([
            'success' => false,
            'message' => 'Server error: ' . $ex->getMessage(),
            'data'    => [],
        ]);
        exit;
    }
    if (!headers_sent()) {
        http_response_code(500);
        header('Content-Type: text/html; charset=utf-8');
    }
    echo '<div style="font-family:sans-serif;max-width:640px;margin:48px auto;padding:24px;border:1px solid #fecdd3;background:#fff1f2;border-radius:8px;color:#881337;">'
       . '<h4 style="margin:0 0 8px;">Database / Application Error</h4>'
       . '<p style="margin:0 0 10px;font-size:14px;">' . htmlspecialchars($ex->getMessage(), ENT_QUOTES, 'UTF-8') . '</p>'
       . '<p style="margin:0;font-size:13px;color:#475569;">Verify MySQL is running, <code>zoho_fsm</code> has been imported, and credentials in <code>DB/config.php</code> match your local server.</p>'
       . '</div>';
    exit;
});

function active_org_id(): int
{
    $org = current_org();
    return (int) ($org['org_id'] ?? ORG_ID);
}

/**
 * Single centralized tenant-scoping query helper.
 * Every SELECT/UPDATE/DELETE in modules routes through here and must filter by org_id.
 * Supports named :org_id (auto-bound to active_org_id()) or positional params.
 */
function org_query(string $sql, array $params = []): PDOStatement
{
    if (stripos($sql, 'org_id') === false) {
        throw new RuntimeException('Tenant isolation violation: SQL query must filter by org_id.');
    }

    if (strpos($sql, ':org_id') !== false && !array_key_exists(':org_id', $params) && !array_key_exists('org_id', $params)) {
        $params[':org_id'] = active_org_id();
    }

    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    return $stmt;
}

function e(?string $value): string
{
    return htmlspecialchars((string) ($value ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function csrf_token(): string
{
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function verify_csrf(?string $token = null): bool
{
    $provided = $token ?? ($_POST['csrf_token'] ?? ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''));
    return is_string($provided) && $provided !== '' && hash_equals(csrf_token(), $provided);
}

function require_post_csrf(): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
        json_response(false, 'Method not allowed.', [], 405);
    }
    if (!verify_csrf()) {
        json_response(false, 'Invalid or missing CSRF token. Please refresh the page.', [], 403);
    }
}

function json_response(bool $success, string $message = '', array $data = [], int $httpCode = 200): never
{
    http_response_code($httpCode);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'success' => $success,
        'message' => $message,
        'data'    => $data,
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

function url_for(string $relativePath): string
{
    $rel = ltrim($relativePath, '/');
    return ERP_BASE_URL . ($rel !== '' ? '/' . $rel : '');
}

function module_asset_url(string $relativePath): string
{
    $rel = ltrim($relativePath, '/');
    $disk = __DIR__ . '/../' . $rel;
    $ver = file_exists($disk) ? ('?v=' . filemtime($disk)) : '';
    return url_for($rel) . $ver;
}

function app_asset_url(string $relativePath): string
{
    $rel = ltrim($relativePath, '/');
    $disk = __DIR__ . '/../app/' . $rel;
    $ver = file_exists($disk) ? ('?v=' . filemtime($disk)) : '';
    return ERP_APP_URL . '/' . $rel . $ver;
}

/**
 * The organization's regional settings (timezone, currency, language), as saved by the onboarding (business table).
 * Falls back to the server timezone / INR when the org has not finished onboarding.
 */
function org_settings(): array
{
    static $cache = [];
    $orgId = active_org_id();
    if (isset($cache[$orgId])) {
        return $cache[$orgId];
    }
    $row = [];
    try {
        $st = db()->prepare('SELECT timezone, currency, language FROM business WHERE org_id = ? LIMIT 1');
        $st->execute([$orgId]);
        $row = $st->fetch() ?: [];
    } catch (Throwable $e) {
        $row = [];
    }
    // the organization's date / time format (Settings > Organization), e.g. "MMM dd, yyyy" and "12 Hours"
    $fmt = [];
    try {
        $st = db()->prepare('SELECT date_format, time_format FROM org_settings WHERE org_id = ? LIMIT 1');
        $st->execute([$orgId]);
        $fmt = $st->fetch() ?: [];
    } catch (Throwable $e) {
        $fmt = [];
    }
    $datePhp = preg_replace_callback('/yyyy|yy|MMMM|MMM|MM|dd/', function ($m) {
        return ['yyyy' => 'Y', 'yy' => 'y', 'MMMM' => 'F', 'MMM' => 'M', 'MM' => 'm', 'dd' => 'd'][$m[0]];
    }, (string) ($fmt['date_format'] ?? 'MMM dd, yyyy'));
    $timePhp = ($fmt['time_format'] ?? '12 Hours') === '24 Hours' ? 'H:i' : 'h:i A';
    $tz = (string) ($row['timezone'] ?? '');
    if ($tz === '' || !in_array($tz, DateTimeZone::listIdentifiers(), true)) {
        $tz = date_default_timezone_get();
    }
    $currency = (string) ($row['currency'] ?? '');
    $code = $currency !== '' ? strtoupper(trim(explode(' ', $currency)[0])) : 'INR';
    $symbols = ['INR' => '₹', 'USD' => '$', 'GBP' => '£', 'EUR' => '€', 'AED' => 'AED ', 'AUD' => 'A$', 'CAD' => 'C$'];
    return $cache[$orgId] = [
        'timezone' => $tz,
        'currency' => $currency !== '' ? $currency : 'INR - Indian Rupee',
        'currency_code' => $code,
        'currency_symbol' => $symbols[$code] ?? ($code . ' '),
        'language' => (string) ($row['language'] ?? 'English - United States'),
        'date_php' => $datePhp,
        'time_php' => $timePhp,
    ];
}

function format_money($amount): string
{
    return org_settings()['currency_symbol'] . number_format((float) $amount, 2);
}

/** a stored (server-time) datetime shown in the organization's timezone; in the organization's own date / time format (default "Dec 24, 2026 12:34 AM") */
function format_fsm_datetime(?string $dt, bool $withTime = true): string
{
    if (!$dt) {
        return '-';
    }
    try {
        $d = new DateTime($dt, new DateTimeZone(date_default_timezone_get()));
        $d->setTimezone(new DateTimeZone(org_settings()['timezone']));
    } catch (Throwable $e) {
        return $dt;
    }
    $s = org_settings();
    return $d->format($withTime ? $s['date_php'] . ' ' . $s['time_php'] : $s['date_php']);
}

function format_fsm_ddmmyy(?string $dt): string
{
    return format_fsm_datetime($dt, false);
}

function format_fsm_ddmmyy_time(?string $dt): string
{
    return format_fsm_datetime($dt, true);
}

function format_fsm_dt(?string $dt): string
{
    return format_fsm_ddmmyy_time($dt);
}

function format_fsm_date(?string $dt): string
{
    return format_fsm_ddmmyy($dt);
}

function format_duration_hms(int $seconds): string
{
    $seconds = max(0, $seconds);
    $h = intdiv($seconds, 3600);
    $m = intdiv($seconds % 3600, 60);
    $s = $seconds % 60;
    return sprintf('%02d:%02d:%02d', $h, $m, $s);
}

function user_initials(string $name): string
{
    $parts = preg_split('/\s+/', trim($name));
    if (!$parts || $parts[0] === '') {
        return 'U';
    }
    $first = strtoupper(substr($parts[0], 0, 1));
    $last = count($parts) > 1 ? strtoupper(substr($parts[count($parts) - 1], 0, 1)) : '';
    return $first . $last;
}

/**
 * Load and cache the active profile permission map scoped to active_org_id():
 * $map[$module_key][$action_key][$scope] = bool
 */
function load_profile_permissions(int $profileId): array
{
    static $cache = [];
    $orgId = active_org_id();
    $key = $orgId . ':' . $profileId;
    if (isset($cache[$key])) {
        return $cache[$key];
    }

    $map = [];
    try {
        $stmt = org_query(
            'SELECT pd.module_key, pd.action_key, pd.scope, COALESCE(pp.allowed, 0) AS allowed
             FROM permission_definitions pd
             LEFT JOIN profile_permissions pp
               ON pp.permission_id = pd.permission_id AND pp.profile_id = :pid AND pp.org_id = :org_id2
             WHERE pd.org_id = :org_id',
            [':pid' => $profileId, ':org_id2' => $orgId]
        );
        foreach ($stmt->fetchAll() as $row) {
            $map[$row['module_key']][$row['action_key']][$row['scope']] = ((int) $row['allowed'] === 1);
        }
    } catch (Throwable $e) {
        if ($profileId === 1) {
            return ['__fallback_admin__' => true];
        }
    }

    $cache[$key] = $map;
    return $map;
}

function can(string $module, string $action = 'view', string $scope = 'any'): bool
{
    $user = current_user();
    $profileId = (int) ($user['profile_id'] ?? 1);
    $map = load_profile_permissions($profileId);

    if (!empty($map['__fallback_admin__'])) {
        return true;
    }
    if (!isset($map[$module])) {
        return false;
    }

    if ($action === 'any') {
        foreach ($map[$module] as $actScopes) {
            foreach ($actScopes as $sc => $ok) {
                if ($ok && ($scope === 'any' || $sc === $scope || ($scope === 'own' && $sc === 'all'))) {
                    return true;
                }
            }
        }
        return false;
    }

    if (!isset($map[$module][$action])) {
        if (isset($map[$module]['access'])) {
            $action = 'access';
        } else {
            return false;
        }
    }

    $scopes = $map[$module][$action];
    if ($scope === 'all') {
        return !empty($scopes['all']);
    }
    if ($scope === 'own') {
        return !empty($scopes['own']) || !empty($scopes['all']);
    }
    if ($scope === 'none') {
        return !empty($scopes['none']);
    }

    return !empty($scopes['all']) || !empty($scopes['own']) || !empty($scopes['none']);
}

function can_manage_crew(): bool
{
    return (can('crew', 'create', 'any') || can('crew', 'edit', 'any'))
        && can('user_management', 'any', 'any');
}

function can_manage_profiles(): bool
{
    return can('manage_profiles', 'view', 'any')
        || can('manage_profiles', 'create', 'any')
        || can('manage_profiles', 'edit', 'any');
}

function require_perm_ajax(string $module, string $action = 'view', string $scope = 'any'): void
{
    if (!can($module, $action, $scope)) {
        json_response(false, 'You do not have permission to perform this action.', [], 403);
    }
}

function render_access_denied_page(string $message = 'You do not have permission to view this page.'): never
{
    echo '<div class="container-fluid py-5"><div class="fsm-card p-5 text-center mx-auto" style="max-width:520px;">'
       . '<div class="mb-3 text-danger fs-1"><i class="bi bi-shield-lock"></i></div>'
       . '<h5 class="fw-semibold mb-2">Access Denied</h5>'
       . '<p class="text-muted mb-3">' . e($message) . '</p>'
       . '<a href="' . e(url_for('home/dashboard/dashboard.php')) . '" class="btn fsm-btn-primary">Back to Dashboard</a>'
       . '</div></div>';
    exit;
}

function has_open_appointments(int $userId): bool
{
    return false;
}

function org_has_admin(): bool
{
    try {
        $stmt = org_query('SELECT user_id FROM users WHERE org_id = :org_id AND is_org_admin = 1 LIMIT 1');
        return (bool) $stmt->fetchColumn();
    } catch (Throwable $e) {
        return true;
    }
}

function log_user_timeline(int $userId, string $eventType, string $description): void
{
    $actor = current_user();
    $orgId = active_org_id();
    $stmt = db()->prepare(
        'INSERT INTO user_timeline (org_id, user_id, event_type, description, actor_id, actor_name, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NOW())'
    );
    $stmt->execute([
        $orgId,
        $userId,
        $eventType,
        $description,
        (int) $actor['user_id'],
        $actor['full_name'],
        (int) $actor['user_id'],
    ]);
}

function get_all_profiles(): array
{
    try {
        $stmt = org_query('SELECT profile_id, profile_id AS id, name, description, is_system FROM profiles WHERE org_id = :org_id ORDER BY is_system DESC, profile_id ASC');
        return $stmt->fetchAll();
    } catch (Throwable $e) {
        return [];
    }
}

/**
 * Ensures field_permissions rows exist for all (or one) profile in the organization.
 */
function ensure_field_permissions_for_org(int $orgId, ?int $onlyProfileId = null): void
{
    $defs = [
        'Companies' => [
            'companies' => [
                ['mobile', 'Mobile', 0, 0],
                ['company_type', 'Company Type', 0, 0],
                ['price_book_id', 'Price Book', 0, 0],
                ['service_address', 'Service Address', 0, 0],
                ['billing_address', 'Billing Address', 0, 0],
                ['company_name', 'Company Name', 1, 1],
                ['website', 'Website', 1, 0],
                ['email', 'Email', 1, 0],
                ['phone', 'Phone', 1, 0],
            ],
            'addresses' => [
                ['territory', 'Territory', 0, 0],
                ['address_name', 'Address Name', 1, 0],
                ['street_1', 'Street 1', 1, 0],
                ['street_2', 'Street 2', 1, 0],
                ['city', 'City', 1, 0],
                ['state', 'State', 1, 0],
                ['zip_code', 'Zip Code', 1, 0],
                ['country', 'Country', 1, 0],
            ],
        ],
        'Work Orders' => [
            'work_orders' => [
                ['summary', 'Summary', 0, 1],
                ['priority', 'Priority', 0, 0],
                ['type', 'Type', 0, 1],
                ['due_date', 'Due Date', 0, 0],
                ['company_id', 'Company', 0, 0],
                ['contact_id', 'Contact', 0, 1],
                ['asset_id', 'Asset', 0, 0],
                ['service_address', 'Service Address', 0, 0],
                ['billing_address', 'Billing Address', 0, 0],
                ['territory_id', 'Territory', 0, 0],
                ['preferred_date_1', 'Preferred Date 1', 0, 0],
                ['preferred_date_2', 'Preferred Date 2', 0, 0],
                ['preferred_time', 'Preferred Time', 0, 0],
                ['preference_note', 'Preference Note', 0, 0],
                ['description', 'Description', 0, 0],
                ['email', 'Email', 1, 0],
                ['phone', 'Phone', 1, 0],
                ['mobile', 'Mobile', 1, 0],
            ],
        ],
        'Service Reports' => [
            'service_reports' => [
                ['problem_statement', 'Problem Statement', 0, 0],
                ['service_summary', 'Service Summary', 0, 0],
                ['customer_feedback', 'Customer Feedback', 0, 0],
                ['customer_rating', 'Customer Rating', 0, 0],
                ['end_time', 'End Time', 0, 0],
            ],
        ],
        'Users' => [
            'users' => [
                ['first_name', 'First Name', 0, 0],
                ['last_name', 'Last Name', 0, 1],
                ['employee_id', 'Employee Id', 0, 0],
                ['profile_id', 'Profile', 0, 1],
                ['language', 'Language', 0, 0],
                ['street', 'Street', 0, 0],
                ['city', 'City', 0, 0],
                ['state', 'State', 0, 0],
                ['country', 'Country', 0, 0],
                ['zip', 'Zip Code', 0, 0],
                ['email', 'Email', 1, 1],
                ['mobile', 'Mobile', 1, 0],
                ['phone', 'Phone', 1, 0],
            ],
        ],
        'Crew' => [
            'crew' => [
                ['name', 'Crew Name', 0, 1],
                ['size', 'Crew Size', 0, 0],
                ['description', 'Description', 0, 0],
            ],
        ],
        'Equipment' => [
            'equipment' => [
                ['name', 'Equipment Name', 0, 1],
                ['description', 'Description', 0, 0],
                ['status', 'Status', 0, 0],
                ['type', 'Type', 0, 0],
                ['serial_number', 'Serial Number', 0, 0],
                ['model_number', 'Model Number', 0, 0],
                ['warranty_status', 'Warranty Status', 0, 0],
                ['warranty_expiry_date', 'Warranty Expiry Date', 0, 0],
                ['purchase_date', 'Purchase Date', 0, 0],
            ],
        ],
        'Contacts' => [
            'contacts' => [
                ['salutation', 'Salutation', 0, 0],
                ['first_name', 'First Name', 1, 0],
                ['last_name', 'Last Name', 1, 1],
                ['email', 'Email', 1, 0],
                ['phone', 'Phone', 1, 0],
                ['mobile', 'Mobile', 1, 0],
            ],
        ],
    ];

    $pdo = db();
    if ($onlyProfileId !== null && $onlyProfileId > 0) {
        $pIds = [$onlyProfileId];
    } else {
        $st = $pdo->prepare('SELECT profile_id FROM profiles WHERE org_id = ?');
        $st->execute([$orgId]);
        $pIds = array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN));
    }
    if (empty($pIds)) {
        return;
    }

    $ins = $pdo->prepare(
        'INSERT IGNORE INTO field_permissions
         (org_id, profile_id, module, sub_tab, field, field_label, is_pii, is_required, access, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)'
    );
    foreach ($pIds as $pid) {
        foreach ($defs as $mod => $tabs) {
            foreach ($tabs as $tab => $fields) {
                foreach ($fields as [$fKey, $fLabel, $isPii, $isReq]) {
                    $ins->execute([$orgId, $pid, $mod, $tab, $fKey, $fLabel, $isPii, $isReq, 'read_write']);
                }
            }
        }
    }
}

function field_permissions_map(string $module, string $subTab = ''): array
{
    static $cache = [];
    $orgId = active_org_id();
    $profileId = (int) (current_user()['profile_id'] ?? 0);
    if ($profileId <= 0) {
        return [];
    }

    $cacheKey = $orgId . ':' . $profileId . ':' . $module . ':' . $subTab;
    if (isset($cache[$cacheKey])) {
        return $cache[$cacheKey];
    }

    ensure_field_permissions_for_org($orgId, $profileId);

    $sql = 'SELECT field, access FROM field_permissions WHERE org_id = ? AND profile_id = ? AND module = ?';
    $params = [$orgId, $profileId, $module];
    if ($subTab !== '') {
        $sql .= ' AND sub_tab = ?';
        $params[] = $subTab;
    }
    $stmt = db()->prepare($sql);
    $stmt->execute($params);

    $map = [];
    foreach ($stmt->fetchAll() as $row) {
        $map[$row['field']] = $row['access'];
    }
    $cache[$cacheKey] = $map;
    return $map;
}

function field_access(string $module, string $field, string $subTab = ''): string
{
    $map = field_permissions_map($module, $subTab);
    return $map[$field] ?? 'read_write';
}

function field_is_hidden(array $fpMap, string $field): bool
{
    return ($fpMap[$field] ?? 'read_write') === 'dont_show';
}

function field_is_readonly(array $fpMap, string $field): bool
{
    return ($fpMap[$field] ?? 'read_write') === 'read_only';
}

function get_all_organizations(): array
{
    try {
        // a signed-in account only ever sees its own organization (the dev switcher must not expose other tenants)
        if (!empty($_SESSION['org_id'])) {
            $stmt = db()->prepare('SELECT org_id, name FROM organizations WHERE org_id = ?');
            $stmt->execute([(int) $_SESSION['org_id']]);
            return $stmt->fetchAll();
        }
        $stmt = db()->query('SELECT org_id, name FROM organizations ORDER BY org_id ASC');
        return $stmt->fetchAll();
    } catch (Throwable $e) {
        return [['org_id' => ORG_ID, 'name' => ORG_NAME]];
    }
}

/**
 * Single source of truth for the dark left sidebar navigation.
 */
function get_sidebar_menu(): array
{
    $ph = fn(string $label) => url_for('placeholder/placeholder.php?module=' . urlencode($label));

    return [
        [
            'key' => 'home',
            'label' => 'Home',
            'icon' => 'bi-house',
            'children' => [
                ['key' => 'inbox', 'label' => 'Inbox', 'icon' => 'bi-inbox', 'url' => $ph('Inbox')],
                ['key' => 'dashboard', 'label' => 'Dashboard', 'icon' => 'bi-speedometer2', 'url' => url_for('home/dashboard/dashboard.php')],
                ['key' => 'reminders', 'label' => 'Reminders', 'icon' => 'bi-alarm', 'url' => $ph('Reminders')],
            ],
        ],
        [
            'key' => 'customers',
            'label' => 'Customers',
            'icon' => 'bi-person-vcard',
            'children' => [
                ['key' => 'contacts', 'label' => 'Contacts', 'icon' => 'bi-person-lines-fill', 'url' => url_for('customers/contacts/contacts.html')],
                ['key' => 'assets', 'label' => 'Assets', 'icon' => 'bi-box-seam', 'url' => url_for('customers/assets/assets.html')],
                ['key' => 'companies', 'label' => 'Companies', 'icon' => 'bi-buildings', 'url' => url_for('customers/companies/companies.php'), 'perm' => ['companies', 'view']],
            ],
        ],
        [
            'key' => 'work_order_management',
            'label' => 'Work Order Management',
            'icon' => 'bi-clipboard2-check',
            'children' => [
                ['key' => 'requests', 'label' => 'Requests', 'icon' => 'bi-chat-square-text', 'url' => url_for('work_order_management/requests/requests.html')],
                ['key' => 'estimates', 'label' => 'Estimates', 'icon' => 'bi-calculator', 'url' => url_for('work_order_management/estimates/estimates.html')],
                ['key' => 'work_orders', 'label' => 'Work Orders', 'icon' => 'bi-file-earmark-text', 'url' => url_for('work_order_management/work_orders/work_orders.php'), 'perm' => ['work_orders', 'view']],
                ['key' => 'service_appointments', 'label' => 'Service Appointments', 'icon' => 'bi-calendar2-check', 'url' => url_for('work_order_management/service_appointments/service_appointments.html')],
                ['key' => 'service_reports', 'label' => 'Service Reports', 'icon' => 'bi-file-earmark-medical', 'url' => url_for('work_order_management/service_reports/service_reports.php'), 'perm' => ['service_reports', 'view', 'own']],
                ['key' => 'scheduled_maintenances', 'label' => 'Scheduled Maintenances', 'icon' => 'bi-calendar-range', 'url' => url_for('work_order_management/scheduled_maintenances/scheduled_maintenances.php'), 'perm' => ['scheduled_maintenances', 'view']],
            ],
        ],
        [
            'key' => 'work_plan',
            'label' => 'Work Plan',
            'icon' => 'bi-card-checklist',
            'children' => [
                ['key' => 'dispatch_console', 'label' => 'Dispatch Console', 'icon' => 'bi-grid-1x2', 'url' => url_for('Work%20Plan/Dispatch%20Console/dispatch_console.html'), 'perm' => ['dispatch_console', 'view']],
            ],
        ],
        [
            'key' => 'billing',
            'label' => 'Billing',
            'icon' => 'bi-receipt',
            'children' => [
                ['key' => 'retainer_invoice', 'label' => 'Retainer Invoice', 'icon' => 'bi-file-earmark-ruled', 'url' => $ph('Retainer Invoice'), 'perm' => ['retainer_invoice', 'view']],
                ['key' => 'invoices', 'label' => 'Invoices', 'icon' => 'bi-receipt-cutoff', 'url' => $ph('Invoices'), 'perm' => ['invoices', 'view']],
                ['key' => 'payments', 'label' => 'Payments', 'icon' => 'bi-credit-card', 'url' => $ph('Payments'), 'perm' => ['payments', 'view']],
            ],
        ],
        [
            'key' => 'catalog_pricing',
            'label' => 'Catalog & Pricing',
            'icon' => 'bi-book',
            'children' => [
                ['key' => 'services_and_parts', 'label' => 'Services And Parts', 'icon' => 'bi-tools', 'url' => url_for('Catalog%20and%20Pricing/Services%20and%20Parts/services_and_parts.html')],
                ['key' => 'price_books', 'label' => 'Price Books', 'icon' => 'bi-journal-bookmark', 'url' => url_for('Catalog%20and%20Pricing/Price%20Books/price_books.html'), 'perm' => ['price_books', 'view']],
            ],
        ],
        [
            'key' => 'workforce',
            'label' => 'Workforce',
            'icon' => 'bi-briefcase',
            'children' => [
                ['key' => 'users', 'label' => 'Users', 'icon' => 'bi-person-circle', 'url' => url_for('workforce/users/users.php'), 'perm' => ['users', 'view']],
                ['key' => 'crew', 'label' => 'Crew', 'icon' => 'bi-people', 'url' => url_for('workforce/crew/crew.php'), 'perm' => ['crew', 'view']],
                ['key' => 'equipment', 'label' => 'Equipment', 'icon' => 'bi-wrench-adjustable', 'url' => url_for('workforce/equipment/equipment.php'), 'perm' => ['equipment', 'view']],
                ['key' => 'attendance', 'label' => 'Attendance', 'icon' => 'bi-fingerprint', 'url' => url_for('workforce/attendance/attendance.php'), 'perm' => ['attendance_logs', 'view', 'own']],
                ['key' => 'time_off', 'label' => 'Time Off', 'icon' => 'bi-calendar-x', 'url' => url_for('workforce/time_off/time_off.php'), 'perm' => ['time_off', 'view', 'own']],
                ['key' => 'trips', 'label' => 'Trips', 'icon' => 'bi-geo-alt', 'url' => url_for('workforce/trips/trips.php'), 'perm' => ['trips', 'view', 'own']],
            ],
        ],
        [
            'key' => 'team_hub',
            'label' => 'Team Hub',
            'icon' => 'bi-diagram-3',
            'children' => [
                ['key' => 'tasks', 'label' => 'Tasks', 'icon' => 'bi-list-task', 'url' => $ph('Tasks')],
            ],
        ],
        [
            'key' => 'reports',
            'label' => 'Reports',
            'icon' => 'bi-bar-chart-line',
            'url' => $ph('Reports'),
            'perm' => ['reports', 'view'],
            'children' => [],
        ],
    ];
}

/**
 * Single source of truth for Setup Home left nav (exact slimmed groups requested in Task 4).
 */
function get_setup_sections(): array
{
    $ph = fn(string $label) => url_for('placeholder/placeholder.php?setup=1&module=' . urlencode($label));

    return [
        [
            'key' => 'general',
            'title' => 'General',
            'items' => [
                ['key' => 'organization_details', 'label' => 'Organization Details', 'url' => url_for('Settings/Organization/organization.html')],
                ['key' => 'currency', 'label' => 'Currency', 'url' => url_for('Settings/Currency/currency.html')],
                ['key' => 'service_locations', 'label' => 'Service Locations', 'url' => url_for('Settings/ServiceLocations/service_locations.html')],
            ],
        ],
        [
            'key' => 'workforce',
            'title' => 'Workforce',
            'items' => [
                ['key' => 'setup_users', 'label' => 'Users', 'url' => url_for('workforce/users/users.php')],
                ['key' => 'territories', 'label' => 'Territories', 'url' => url_for('setup/territories/territories.php')],
                ['key' => 'skills', 'label' => 'Skills', 'url' => url_for('setup/skills/skills.php')],
            ],
        ],
        [
            'key' => 'security_control',
            'title' => 'Security Control',
            'items' => [
                ['key' => 'profiles', 'label' => 'Profiles', 'url' => url_for('setup/profiles/profiles.php'), 'perm' => ['manage_profiles', 'view']],
                ['key' => 'field_level_permissions', 'label' => 'Field Level Permissions', 'url' => url_for('setup/profiles/field_permissions.php'), 'badge' => 'sparkle', 'perm' => ['manage_profiles', 'view']],
                ['key' => 'pii_fields', 'label' => 'PII Fields', 'url' => url_for('setup/profiles/pii_fields.php'), 'perm' => ['manage_profiles', 'view']],
            ],
        ],
        [
            'key' => 'channels',
            'title' => 'Channels',
            'items' => [
                ['key' => 'notifications', 'label' => 'Notifications', 'url' => $ph('Notifications')],
            ],
        ],
        [
            'key' => 'maintenance_plans',
            'title' => 'Maintenance Plans',
            'items' => [
                ['key' => 'scheduled_maintenances_setup', 'label' => 'Scheduled Maintenances', 'url' => url_for('work_order_management/scheduled_maintenances/scheduled_maintenances.php?setup=1'), 'perm' => ['scheduled_maintenances', 'view']],
            ],
        ],
        [
            'key' => 'billing_setup',
            'title' => 'Billing',
            'items' => [
                ['key' => 'billing_setup_item', 'label' => 'Billing Setup', 'url' => $ph('Billing Setup')],
                ['key' => 'tax_setting', 'label' => 'Tax Setting', 'url' => url_for('Tax/tax.html')],
            ],
        ],
    ];
}
