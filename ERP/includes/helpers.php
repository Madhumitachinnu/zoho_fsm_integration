<?php
// Shared identity/org helpers, CSRF protection, permission checks, org-scoped query helper, and navigation config.

declare(strict_types=1);

require_once __DIR__ . '/../../DB/config.php';

if (session_status() === PHP_SESSION_NONE && !headers_sent()) {
    session_start();
}

set_exception_handler(function (Throwable $ex): void {
    $isAjax = (strpos(str_replace('\\', '/', $_SERVER['SCRIPT_NAME'] ?? ''), '/ajax/') !== false)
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
    return APP_BASE_URL . ($rel !== '' ? '/' . $rel : '');
}

function app_asset_url(string $relativePath): string
{
    $rel = ltrim($relativePath, '/');
    $disk = __DIR__ . '/../app/' . $rel;
    $ver = file_exists($disk) ? ('?v=' . filemtime($disk)) : '';
    return ERP_APP_URL . '/' . $rel . $ver;
}

function format_fsm_ddmmyy(?string $dt): string
{
    if (!$dt) {
        return '-';
    }
    $ts = strtotime($dt);
    return $ts ? date('d-m-y', $ts) : $dt;
}

function format_fsm_ddmmyy_time(?string $dt): string
{
    if (!$dt) {
        return '-';
    }
    $ts = strtotime($dt);
    return $ts ? date('d-m-y h:i A', $ts) : $dt;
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
       . '<a href="' . e(url_for('home/dashboard.php')) . '" class="btn fsm-btn-primary">Back to Dashboard</a>'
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

function get_all_organizations(): array
{
    try {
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
    $ph = fn(string $label) => url_for('placeholder.php?module=' . urlencode($label));

    return [
        [
            'key' => 'home',
            'label' => 'Home',
            'icon' => 'bi-house',
            'children' => [
                ['key' => 'inbox', 'label' => 'Inbox', 'icon' => 'bi-inbox', 'url' => $ph('Inbox')],
                ['key' => 'dashboard', 'label' => 'Dashboard', 'icon' => 'bi-speedometer2', 'url' => url_for('home/dashboard.php')],
                ['key' => 'reminders', 'label' => 'Reminders', 'icon' => 'bi-alarm', 'url' => $ph('Reminders')],
            ],
        ],
        [
            'key' => 'customers',
            'label' => 'Customers',
            'icon' => 'bi-person-vcard',
            'children' => [
                ['key' => 'contacts', 'label' => 'Contacts', 'icon' => 'bi-person-lines-fill', 'url' => $ph('Contacts')],
                ['key' => 'companies', 'label' => 'Companies', 'icon' => 'bi-buildings', 'url' => $ph('Companies')],
                ['key' => 'assets', 'label' => 'Assets', 'icon' => 'bi-box-seam', 'url' => $ph('Assets')],
            ],
        ],
        [
            'key' => 'work_order_management',
            'label' => 'Work Order Management',
            'icon' => 'bi-clipboard2-check',
            'children' => [
                ['key' => 'requests', 'label' => 'Requests', 'icon' => 'bi-chat-square-text', 'url' => $ph('Requests')],
                ['key' => 'estimates', 'label' => 'Estimates', 'icon' => 'bi-calculator', 'url' => $ph('Estimates')],
                ['key' => 'work_orders', 'label' => 'Work Orders', 'icon' => 'bi-file-earmark-text', 'url' => $ph('Work Orders')],
                ['key' => 'service_appointments', 'label' => 'Service Appointments', 'icon' => 'bi-calendar2-check', 'url' => $ph('Service Appointments')],
                ['key' => 'service_reports', 'label' => 'Service Reports', 'icon' => 'bi-file-earmark-medical', 'url' => $ph('Service Reports')],
                ['key' => 'scheduled_maintenances', 'label' => 'Scheduled Maintenances', 'icon' => 'bi-calendar-range', 'url' => $ph('Scheduled Maintenances')],
            ],
        ],
        [
            'key' => 'work_plan',
            'label' => 'Work Plan',
            'icon' => 'bi-card-checklist',
            'children' => [
                ['key' => 'dispatch_console', 'label' => 'Dispatch Console', 'icon' => 'bi-grid-1x2', 'url' => $ph('Dispatch Console'), 'perm' => ['dispatch_console', 'view']],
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
                ['key' => 'services_and_parts', 'label' => 'Services And Parts', 'icon' => 'bi-tools', 'url' => $ph('Services And Parts')],
                ['key' => 'price_books', 'label' => 'Price Books', 'icon' => 'bi-journal-bookmark', 'url' => $ph('Price Books'), 'perm' => ['price_books', 'view']],
            ],
        ],
        [
            'key' => 'workforce',
            'label' => 'Workforce',
            'icon' => 'bi-briefcase',
            'children' => [
                ['key' => 'users', 'label' => 'Users', 'icon' => 'bi-person-circle', 'url' => url_for('workforce/users/index.php'), 'perm' => ['users', 'view']],
                ['key' => 'crew', 'label' => 'Crew', 'icon' => 'bi-people', 'url' => url_for('workforce/crew/index.php'), 'perm' => ['crew', 'view']],
                ['key' => 'equipment', 'label' => 'Equipment', 'icon' => 'bi-wrench-adjustable', 'url' => url_for('workforce/equipment/index.php'), 'perm' => ['equipment', 'view']],
                ['key' => 'attendance', 'label' => 'Attendance', 'icon' => 'bi-fingerprint', 'url' => url_for('workforce/attendance/index.php'), 'perm' => ['attendance_logs', 'view', 'own']],
                ['key' => 'time_off', 'label' => 'Time Off', 'icon' => 'bi-calendar-x', 'url' => url_for('workforce/time_off/index.php'), 'perm' => ['time_off', 'view', 'own']],
                ['key' => 'trips', 'label' => 'Trips', 'icon' => 'bi-geo-alt', 'url' => $ph('Trips')],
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
    $ph = fn(string $label) => url_for('placeholder.php?setup=1&module=' . urlencode($label));

    return [
        [
            'key' => 'general',
            'title' => 'General',
            'items' => [
                ['key' => 'organization_details', 'label' => 'Organization Details', 'url' => $ph('Organization Details')],
                ['key' => 'currency', 'label' => 'Currency', 'url' => $ph('Currency')],
                ['key' => 'service_locations', 'label' => 'Service Locations', 'url' => $ph('Service Locations')],
            ],
        ],
        [
            'key' => 'workforce',
            'title' => 'Workforce',
            'items' => [
                ['key' => 'setup_users', 'label' => 'Users', 'url' => url_for('workforce/users/index.php')],
                ['key' => 'territories', 'label' => 'Territories', 'url' => url_for('setup/territories/index.php')],
                ['key' => 'skills', 'label' => 'Skills', 'url' => url_for('setup/skills/index.php')],
            ],
        ],
        [
            'key' => 'security_control',
            'title' => 'Security Control',
            'items' => [
                ['key' => 'profiles', 'label' => 'Profiles', 'url' => url_for('setup/profiles/index.php'), 'perm' => ['manage_profiles', 'view']],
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
                ['key' => 'scheduled_maintenances_setup', 'label' => 'Scheduled Maintenances', 'url' => $ph('Scheduled Maintenances')],
            ],
        ],
        [
            'key' => 'billing_setup',
            'title' => 'Billing',
            'items' => [
                ['key' => 'billing_setup_item', 'label' => 'Billing Setup', 'url' => $ph('Billing Setup')],
                ['key' => 'tax_setting', 'label' => 'Tax Setting', 'url' => $ph('Tax Setting')],
            ],
        ],
    ];
}
