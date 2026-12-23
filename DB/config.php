<?php
// Database connection (PDO) and static multi-org identity configuration for the Zoho FSM replica.

declare(strict_types=1);

// connection settings come from DB/.env (same file DB/db.php reads); the defaults are used when there is no .env
$__env = file_exists(__DIR__ . '/.env') ? (parse_ini_file(__DIR__ . '/.env', false, INI_SCANNER_RAW) ?: []) : [];
define('DB_HOST', getenv('DB_HOST') ?: ($__env['DB_HOST'] ?? 'localhost'));
define('DB_PORT', $__env['DB_PORT'] ?? '3306');
define('DB_NAME', getenv('DB_NAME') ?: ($__env['DB_NAME'] ?? 'zoho_fsm'));
define('DB_USER', $__env['DB_USER'] ?? 'root');
define('DB_PASS', $__env['DB_PASS'] ?? '');
define('DB_CHARSET', 'utf8mb4');

// FSM_STANDALONE=1 in DB/.env keeps the Workforce / Work Orders pages usable without signing in, exactly as before the
// integration: the ORG_ID / USER_ID constants below act as the identity, seed.sql + seed_demo.sql data is reachable, and the
// dev switchers (organization, "view as" profile) may cross organizations. Leave it unset for the integrated app.
define('FSM_STANDALONE', filter_var(getenv('FSM_STANDALONE') ?: ($__env['FSM_STANDALONE'] ?? '0'), FILTER_VALIDATE_BOOLEAN));

// Static fallback organization & identity constants (auth module owned by another teammate)
define('ORG_ID', 1);
define('ORG_NAME', 'Field Service');

define('USER_ID', 1);
define('USER_FIRST_NAME', '');
define('USER_LAST_NAME', 'Aishwarya Saravanan');
define('USER_FULL_NAME', 'Aishwarya Saravanan');
define('USER_EMAIL', 'me.aishwaryasaravanan@gmail.com');
define('USER_PHONE', '91-6382263373');
define('USER_PROFILE_NAME', 'Administrator');
define('USER_STATUS', 'Active');
define('USER_IS_SUPER_ADMIN', 1);
define('USER_CREATED_TIME', '2026-12-02 12:47:00');

// Base URL auto-detection for Apache/XAMPP (/ZohoFSM_Task/ERP or /ERP)
if (!defined('ERP_BASE_URL')) {
    $scriptName = str_replace('\\', '/', $_SERVER['SCRIPT_NAME'] ?? '');
    if (preg_match('#^(.*?/ERP)(?:/|$)#', $scriptName, $m)) {
        define('ERP_BASE_URL', rtrim($m[1], '/'));
    } else {
        define('ERP_BASE_URL', '');
    }
}
if (!defined('ERP_APP_URL')) {
    define('ERP_APP_URL', ERP_BASE_URL . '/app');
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dsn = sprintf(
        'mysql:host=%s;port=%s;dbname=%s;charset=%s',
        DB_HOST,
        DB_PORT,
        DB_NAME,
        DB_CHARSET
    );

    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);

    return $pdo;
}

function current_org(): array
{
    if (session_status() === PHP_SESSION_NONE && !headers_sent()) {
        session_start();
    }

    // the signed-in account's organization (set at sign-in by DB/tenant.php); a page that already released the session
    // lock passes its identity in $GLOBALS['FSM_ACTOR'] instead. ORG_ID / dev switcher remain as the stand-alone fallback.
    if (!empty($GLOBALS['FSM_ACTOR']['org_id'])) {
        $targetOrgId = (int) $GLOBALS['FSM_ACTOR']['org_id'];
    } elseif (FSM_STANDALONE && !empty($_SESSION['dev_view_org_id'])) {
        $targetOrgId = (int) $_SESSION['dev_view_org_id'];
    } elseif (!empty($_SESSION['org_id'])) {
        $targetOrgId = (int) $_SESSION['org_id'];
    } else {
        $targetOrgId = !empty($_SESSION['dev_view_org_id']) ? (int) $_SESSION['dev_view_org_id'] : ORG_ID;
    }

    try {
        $stmt = db()->prepare('SELECT org_id, name, next_employee_no, created_at FROM organizations WHERE org_id = ? LIMIT 1');
        $stmt->execute([$targetOrgId]);
        $row = $stmt->fetch();
        if ($row) {
            $row['id'] = (int) $row['org_id'];
            return $row;
        }
    } catch (Throwable $e) {
        // Fallback to static constants if DB isn't initialized yet
    }

    return [
        'org_id'           => ORG_ID,
        'id'               => ORG_ID,
        'name'             => ORG_NAME,
        'next_employee_no' => 2,
        'created_at'       => USER_CREATED_TIME,
    ];
}

function current_user(): array
{
    if (session_status() === PHP_SESSION_NONE && !headers_sent()) {
        session_start();
    }

    $org = current_org();
    $orgId = (int) $org['org_id'];

    $user = [
        'user_id'                 => USER_ID,
        'id'                      => USER_ID,
        'org_id'                  => $orgId,
        'employee_no'             => 1,
        'employee_id'             => '1',
        'first_name'              => USER_FIRST_NAME,
        'last_name'               => USER_LAST_NAME,
        'full_name'               => USER_FULL_NAME,
        'email'                   => USER_EMAIL,
        'phone'                   => USER_PHONE,
        'mobile'                  => USER_PHONE,
        'profile_id'              => 1,
        'profile_name'            => USER_PROFILE_NAME,
        'status'                  => USER_STATUS,
        'is_super_admin'          => USER_IS_SUPER_ADMIN,
        'is_org_admin'            => 1,
        'created_time'            => USER_CREATED_TIME,
        'is_impersonated_profile' => false,
    ];

    try {
        // The signed-in workforce user of the active org; without a session identity, the org's Administrator (is_org_admin = 1)
        $actorId = (int) ($GLOBALS['FSM_ACTOR']['user_id'] ?? ($_SESSION['fsm_user_id'] ?? 0));
        $stmt = db()->prepare(
            'SELECT u.*, p.name AS profile_name
             FROM users u
             INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
             WHERE u.org_id = ? AND (u.user_id = ? OR (? = 0 AND u.is_org_admin = 1))
             ORDER BY (u.user_id = ?) DESC LIMIT 1'
        );
        $stmt->execute([$orgId, $actorId, $actorId, $actorId]);
        $row = $stmt->fetch();
        if ($row) {
            $row['id'] = (int) $row['user_id'];
            $row['user_id'] = (int) $row['user_id'];
            $row['org_id'] = (int) $row['org_id'];
            $full = trim(($row['first_name'] ?? '') . ' ' . ($row['last_name'] ?? ''));
            $row['full_name'] = $full !== '' ? $full : USER_FULL_NAME;
            $row['is_impersonated_profile'] = false;
            $user = $row;
        }

        // DEV-ONLY "View as profile" switcher support (scoped to active org)
        if (!empty($_SESSION['dev_view_profile_id'])) {
            $pid = (int) $_SESSION['dev_view_profile_id'];
            $pStmt = db()->prepare('SELECT profile_id, name FROM profiles WHERE profile_id = ? AND org_id = ? LIMIT 1');
            $pStmt->execute([$pid, $orgId]);
            $prof = $pStmt->fetch();
            if ($prof) {
                $user['is_impersonated_profile'] = ($pid !== (int) $user['profile_id']);
                $user['profile_id'] = (int) $prof['profile_id'];
                $user['profile_name'] = $prof['name'];
            }
        }
    } catch (Throwable $e) {
        // Fallback to static constants
    }

    return $user;
}
