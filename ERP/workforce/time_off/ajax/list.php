<?php
// AJAX endpoint returning filtered Time Off list scoped by active_org_id() and permission scope.

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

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
    $row['start_fmt'] = $row['time_off_type'] === 'Date' ? format_fsm_ddmmyy($row['from_datetime']) : format_fsm_ddmmyy_time($row['from_datetime']);
    $row['end_fmt']   = $row['time_off_type'] === 'Date' ? format_fsm_ddmmyy($row['to_datetime']) : format_fsm_ddmmyy_time($row['to_datetime']);
    $row['created_time_fmt'] = format_fsm_ddmmyy_time($row['created_time']);
    $row['created_by_name'] = $row['created_by_name'] ?: current_user()['full_name'];
}

json_response(true, 'OK', ['records' => $rows]);
