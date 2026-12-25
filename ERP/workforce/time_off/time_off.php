<?php
// Workforce > Time Off controller and JSON action endpoints.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

function time_off_handle_list(): never
{
    if (!can('time_off', 'view', 'own') && !can('time_off', 'view', 'all')) {
        json_response(false, 'Permission denied.', [], 403);
    }

    $scopeView = (string) ($_GET['scope'] ?? 'all');
    $code      = trim((string) ($_GET['code'] ?? ''));
    $type      = trim((string) ($_GET['type'] ?? ''));
    $resource  = trim((string) ($_GET['resource'] ?? ''));

    $where = ['t.org_id = :org_id'];
    $params = [];

    if (!can('time_off', 'view', 'all') || $scopeView === 'my') {
        $where[] = 't.user_id = :uid';
        $params[':uid'] = (int) current_user()['user_id'];
    }
    if ($code !== '') {
        $where[] = 't.time_off_code LIKE :cd';
        $params[':cd'] = '%' . $code . '%';
    }
    if ($type !== '') {
        $where[] = 't.time_off_type = :tp';
        $params[':tp'] = $type;
    }
    if ($resource !== '') {
        $where[] = "TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) LIKE :res";
        $params[':res'] = '%' . $resource . '%';
    }

    $sql = "SELECT t.*, r.name AS reason_name,
                   TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) AS resource_name,
                   TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS created_by_name
            FROM time_off t
            INNER JOIN users u ON u.user_id = t.user_id AND u.org_id = t.org_id
            INNER JOIN time_off_reasons r ON r.reason_id = t.reason_id AND r.org_id = t.org_id
            LEFT JOIN users cb ON cb.user_id = t.created_by AND cb.org_id = t.org_id
            WHERE " . implode(' AND ', $where) . "
            ORDER BY t.from_datetime DESC, t.time_off_id DESC";

    $rows = org_query($sql, $params)->fetchAll();

    foreach ($rows as &$row) {
        $row['start_fmt']        = $row['time_off_type'] === 'Date' ? format_fsm_ddmmyy($row['from_datetime']) : format_fsm_ddmmyy_time($row['from_datetime']);
        $row['end_fmt']          = $row['time_off_type'] === 'Date' ? format_fsm_ddmmyy($row['to_datetime']) : format_fsm_ddmmyy_time($row['to_datetime']);
        $row['created_time_fmt'] = format_fsm_ddmmyy_time($row['created_time']);
        $row['created_by_name']  = $row['created_by_name'] ?: current_user()['full_name'];
    }

    json_response(true, 'OK', ['records' => $rows]);
}

function time_off_handle_save(): never
{
    require_post_csrf();

    $orgId     = active_org_id();
    $id        = (int) ($_POST['time_off_id'] ?? 0);
    $userId    = (int) ($_POST['user_id'] ?? 0);
    $type      = trim((string) ($_POST['time_off_type'] ?? 'DateTime'));
    $fromRaw   = trim((string) ($_POST['from_datetime'] ?? ''));
    $toRaw     = trim((string) ($_POST['to_datetime'] ?? ''));
    $reasonId  = (int) ($_POST['reason_id'] ?? 0);
    $comments  = trim((string) ($_POST['comments'] ?? ''));

    $currentUid = (int) current_user()['user_id'];
    if ($id > 0) {
        $existing = org_query('SELECT * FROM time_off WHERE time_off_id = :id AND org_id = :org_id LIMIT 1', [':id' => $id])->fetch();
        if (!$existing) {
            json_response(false, 'Time Off record not found.', [], 404);
        }
        $scope = ((int) $existing['user_id'] === $currentUid) ? 'own' : 'all';
        require_perm_ajax('time_off', 'edit', $scope);
        if (!can('time_off', 'edit', 'all')) {
            $userId = $currentUid;
        }
    } else {
        if ($userId <= 0) {
            $userId = $currentUid;
        }
        $scope = ($userId === $currentUid) ? 'own' : 'all';
        require_perm_ajax('time_off', 'create', $scope);
    }

    if ($userId <= 0 || $fromRaw === '' || $toRaw === '' || $reasonId <= 0) {
        json_response(false, 'Service Resource, Start, End, and Reason are required.', [], 422);
    }
    if (!in_array($type, ['DateTime', 'Date'], true)) {
        $type = 'DateTime';
    }

    $fromTs = strtotime($fromRaw);
    $toTs   = strtotime($toRaw);
    if (!$fromTs || !$toTs) {
        json_response(false, 'Invalid date/time format.', [], 422);
    }

    if ($type === 'Date') {
        $fromSql = date('Y-m-d 00:00:00', $fromTs);
        $toSql   = date('Y-m-d 23:59:59', $toTs);
        if (strtotime(date('Y-m-d', $toTs)) < strtotime(date('Y-m-d', $fromTs))) {
            json_response(false, 'End Date cannot be earlier than Start Date.', [], 422);
        }
    } else {
        $fromSql = date('Y-m-d H:i:s', $fromTs);
        $toSql   = date('Y-m-d H:i:s', $toTs);
        if ($toTs <= $fromTs) {
            json_response(false, 'End Date Time must be after Start Date Time.', [], 422);
        }
    }

    if (!org_query("SELECT user_id FROM users WHERE user_id = :uid AND org_id = :org_id AND status = 'Active' LIMIT 1", [':uid' => $userId])->fetch()) {
        json_response(false, 'Selected Service Resource is not an Active user in this organization.', [], 422);
    }

    if (!org_query('SELECT reason_id FROM time_off_reasons WHERE reason_id = :rid AND org_id = :org_id LIMIT 1', [':rid' => $reasonId])->fetch()) {
        json_response(false, 'Invalid Reason selected.', [], 422);
    }

    $ov = org_query(
        'SELECT time_off_code, from_datetime, to_datetime FROM time_off
         WHERE org_id = :org_id AND user_id = :uid AND time_off_id != :id
           AND from_datetime <= :to_dt AND to_datetime >= :from_dt
         LIMIT 1',
        [':uid' => $userId, ':id' => $id, ':to_dt' => $toSql, ':from_dt' => $fromSql]
    )->fetch();
    if ($ov) {
        json_response(
            false,
            'Time Off overlaps with existing record ' . $ov['time_off_code'] . ' (' . format_fsm_ddmmyy_time($ov['from_datetime']) . ' to ' . format_fsm_ddmmyy_time($ov['to_datetime']) . ').',
            [],
            422
        );
    }

    if ($id > 0) {
        org_query(
            'UPDATE time_off SET user_id = :uid, time_off_type = :tp, from_datetime = :fdt, to_datetime = :tdt, reason_id = :rid, comments = :cm, modified_by = :mb, modified_time = NOW()
             WHERE time_off_id = :id AND org_id = :org_id',
            [':uid' => $userId, ':tp' => $type, ':fdt' => $fromSql, ':tdt' => $toSql, ':rid' => $reasonId, ':cm' => $comments, ':mb' => $currentUid, ':id' => $id]
        );
        json_response(true, 'Time Off updated successfully.', ['id' => $id]);
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        $nextNum = ((int) org_query('SELECT COUNT(*) FROM time_off WHERE org_id = :org_id')->fetchColumn()) + 1;
        $code = 'AB-' . $nextNum;
        $ins = $pdo->prepare(
            'INSERT INTO time_off (org_id, time_off_code, user_id, time_off_type, from_datetime, to_datetime, reason_id, comments, created_by, created_time)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())'
        );
        $ins->execute([$orgId, $code, $userId, $type, $fromSql, $toSql, $reasonId, $comments, $currentUid]);
        $newId = (int) $pdo->lastInsertId();
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_response(false, 'Failed to create Time Off: ' . $e->getMessage(), [], 500);
    }
    json_response(true, 'Time Off created successfully (' . $code . ').', ['id' => $newId]);
}

function time_off_handle_delete(): never
{
    require_post_csrf();

    $id = (int) ($_POST['time_off_id'] ?? 0);
    $row = org_query('SELECT user_id FROM time_off WHERE time_off_id = :id AND org_id = :org_id LIMIT 1', [':id' => $id])->fetch();
    if (!$row) {
        json_response(false, 'Time Off record not found.', [], 404);
    }

    $scope = ((int) $row['user_id'] === (int) current_user()['user_id']) ? 'own' : 'all';
    require_perm_ajax('time_off', 'delete', $scope);

    org_query('DELETE FROM time_off WHERE time_off_id = :id AND org_id = :org_id', [':id' => $id]);
    json_response(true, 'Time Off deleted.');
}

$action = trim((string) ($_REQUEST['action'] ?? ''));
if ($action !== '') {
    switch ($action) {
        case 'list':
            time_off_handle_list();
        case 'save':
            time_off_handle_save();
        case 'delete':
            time_off_handle_delete();
        default:
            json_response(false, 'Unknown action.', [], 400);
    }
}

render_app_start([
    'title'         => 'Workforce - Time Off | Zoho FSM',
    'parent_crumb'  => 'Workforce',
    'current_crumb' => 'Time Off',
    'active_nav'    => 'time_off',
    'extra_styles'  => [module_asset_url('workforce/time_off/time_off.css')],
]);

if (!can('time_off', 'view', 'own') && !can('time_off', 'view', 'all')) {
    render_access_denied_page();
}

$user         = current_user();
$canViewAll   = can('time_off', 'view', 'all');
$canCreateAll = can('time_off', 'create', 'all');
$canCreate    = can('time_off', 'create', 'own') || $canCreateAll;
$canEditAll   = can('time_off', 'edit', 'all');
$canEditOwn   = can('time_off', 'edit', 'own');
$canDelAll    = can('time_off', 'delete', 'all');
$canDelOwn    = can('time_off', 'delete', 'own');

$totalTo = (int) org_query('SELECT COUNT(*) FROM time_off WHERE org_id = :org_id')->fetchColumn();

$srRows = org_query(
    "SELECT DISTINCT u.user_id, u.employee_no, TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) AS full_name,
            u.email, p.name AS profile_name
     FROM users u
     INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
     INNER JOIN user_territories ut ON ut.user_id = u.user_id AND ut.org_id = u.org_id
     WHERE u.org_id = :org_id AND u.status = 'Active'
       AND (ut.end_dt IS NULL OR ut.end_dt >= NOW())
     ORDER BY full_name ASC"
)->fetchAll();

if (!$canCreateAll) {
    $srRows = array_values(array_filter($srRows, fn($r) => (int) $r['user_id'] === (int) $user['user_id']));
    if (empty($srRows)) {
        $srRows = [[
            'user_id'      => (int) $user['user_id'],
            'employee_no'  => (int) ($user['employee_no'] ?? 1),
            'full_name'    => $user['full_name'],
            'email'        => $user['email'],
            'profile_name' => $user['profile_name'],
        ]];
    }
}

$reasons = org_query('SELECT reason_id, name FROM time_off_reasons WHERE org_id = :org_id ORDER BY reason_id ASC')->fetchAll();

require __DIR__ . '/time_off.html';

render_app_end([module_asset_url('workforce/time_off/time_off.js')]);

