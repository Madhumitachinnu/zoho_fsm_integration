<?php
// AJAX endpoint returning filtered Equipment list scoped by active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_perm_ajax('equipment', 'view');

$status = trim((string) ($_GET['status'] ?? ''));
$type   = trim((string) ($_GET['type'] ?? ''));
$search = trim((string) ($_GET['search'] ?? ''));

$where = ['e.org_id = :org_id'];
$params = [];

if ($status !== '') {
    $where[] = 'e.status = :st';
    $params[':st'] = $status;
}
if ($type !== '') {
    $where[] = 'e.type = :tp';
    $params[':tp'] = $type;
}
if ($search !== '') {
    $where[] = '(e.name LIKE :s1 OR COALESCE(e.serial_number,"") LIKE :s2 OR COALESCE(e.model_number,"") LIKE :s3)';
    $like = '%' . $search . '%';
    $params[':s1'] = $like;
    $params[':s2'] = $like;
    $params[':s3'] = $like;
}

$sql = "SELECT e.*, TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS created_by_name
        FROM equipment e
        LEFT JOIN users cb ON cb.user_id = e.created_by AND cb.org_id = e.org_id
        WHERE " . implode(' AND ', $where) . "
        ORDER BY e.created_time DESC, e.equipment_id DESC";

$rows = org_query($sql, $params)->fetchAll();

foreach ($rows as &$r) {
    $r['purchase_date_fmt'] = format_fsm_ddmmyy($r['purchase_date']);
    $r['warranty_expiry_fmt'] = format_fsm_ddmmyy($r['warranty_expiry_date']);
    $r['created_time_fmt'] = format_fsm_ddmmyy_time($r['created_time']);
    $r['created_by_name'] = $r['created_by_name'] ?: current_user()['full_name'];
}

json_response(true, 'OK', ['equipment' => $rows]);
