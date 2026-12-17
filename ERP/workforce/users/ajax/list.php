<?php
// AJAX endpoint returning paginated, filtered Users list scoped by active_org_id() and permission scope.

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_perm_ajax('users', 'view');

$status = (string) ($_GET['status'] ?? 'Active');
$allowedStatuses = ['Active', 'Inactive', 'Unconfirmed', 'Deleted'];
if (!in_array($status, $allowedStatuses, true)) {
    $status = 'Active';
}

$page    = max(1, (int) ($_GET['page'] ?? 1));
$perPage = (int) ($_GET['per_page'] ?? 10);
if (!in_array($perPage, [10, 25, 50], true)) {
    $perPage = 10;
}

$where = ['u.org_id = :org_id', 'u.status = :status'];
$params = [':status' => $status];

if (!can('users', 'view', 'all')) {
    $where[] = 'u.user_id = :own_uid';
    $params[':own_uid'] = (int) current_user()['user_id'];
}

$headerProfileId = (int) ($_GET['header_profile_id'] ?? 0);
$filterProfileId = (int) ($_GET['profile_id'] ?? 0);
$effProfileId = $headerProfileId > 0 ? $headerProfileId : $filterProfileId;
if ($effProfileId > 0) {
    $where[] = 'u.profile_id = :pid';
    $params[':pid'] = $effProfileId;
}

$likeFields = ['first_name', 'last_name', 'email', 'employee_id', 'city', 'country', 'mobile', 'phone', 'state', 'street', 'zip'];
foreach ($likeFields as $f) {
    $val = trim((string) ($_GET[$f] ?? ''));
    if ($val !== '') {
        $where[] = "COALESCE(u.$f, '') LIKE :f_$f";
        $params[":f_$f"] = '%' . $val . '%';
    }
}

$whereSql = implode(' AND ', $where);
$total = (int) org_query("SELECT COUNT(*) FROM users u WHERE $whereSql", $params)->fetchColumn();

$totalPages = max(1, (int) ceil($total / $perPage));
if ($page > $totalPages) {
    $page = $totalPages;
}
$offset = ($page - 1) * $perPage;

$sql = "SELECT u.*, u.user_id AS id, p.name AS profile_name,
               TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) AS full_name,
               TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS created_by_name
        FROM users u
        INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
        LEFT JOIN users cb ON cb.user_id = u.created_by AND cb.org_id = u.org_id
        WHERE $whereSql
        ORDER BY u.created_time DESC, u.user_id DESC
        LIMIT $perPage OFFSET $offset";

$rows = org_query($sql, $params)->fetchAll();

$scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
$host   = $_SERVER['HTTP_HOST'] ?? 'localhost';

foreach ($rows as &$r) {
    $r['created_by_name'] = $r['created_by_name'] ?: current_user()['full_name'];
    $r['created_time_fmt'] = format_fsm_dt($r['created_time']);
    $r['initials'] = user_initials($r['full_name']);
    $r['invite_url'] = ($r['status'] === 'Unconfirmed' && !empty($r['invite_token']))
        ? $scheme . '://' . $host . url_for('workforce/users/accept_invite.php?token=' . urlencode($r['invite_token']))
        : '';
    $r['invite_expires_fmt'] = !empty($r['invite_expires_at']) ? format_fsm_dt($r['invite_expires_at']) : '';
}

json_response(true, 'OK', [
    'users'       => $rows,
    'total'       => $total,
    'page'        => $page,
    'per_page'    => $perPage,
    'total_pages' => $totalPages,
]);
