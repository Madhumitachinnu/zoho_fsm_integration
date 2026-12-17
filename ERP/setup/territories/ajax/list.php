<?php
// AJAX endpoint returning Territories list with active resource summaries scoped by active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_perm_ajax('territories', 'view');

$orgId    = active_org_id();
$isActive = (int) ($_GET['is_active'] ?? 1);
$search   = trim((string) ($_GET['search'] ?? ''));

$sql = "SELECT t.*, t.territory_id AS id,
               TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS created_by_name
        FROM territories t
        LEFT JOIN users cb ON cb.user_id = t.created_by AND cb.org_id = t.org_id
        WHERE t.org_id = :org_id AND t.is_active = :act";
$params = [':act' => $isActive];

if ($search !== '') {
    $sql .= " AND (t.name LIKE :s1 OR t.description LIKE :s2 OR t.city LIKE :s3)";
    $like = '%' . $search . '%';
    $params[':s1'] = $like;
    $params[':s2'] = $like;
    $params[':s3'] = $like;
}
$sql .= " ORDER BY t.territory_id ASC";

$rows = org_query($sql, $params)->fetchAll();

$resRows = org_query(
    "SELECT ut.territory_id, u.user_id, TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) AS full_name,
            p.name AS profile_name
     FROM user_territories ut
     INNER JOIN users u ON u.user_id = ut.user_id AND u.org_id = ut.org_id
     INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
     WHERE ut.org_id = :org_id AND u.status = 'Active'
       AND ut.start_dt <= NOW() AND (ut.end_dt IS NULL OR ut.end_dt >= NOW())
     ORDER BY full_name ASC"
)->fetchAll();

$byTerr = [];
foreach ($resRows as $r) {
    $byTerr[(int) $r['territory_id']][] = $r;
}

foreach ($rows as &$t) {
    $tid = (int) $t['territory_id'];
    $t['created_time_fmt'] = format_fsm_dt($t['created_at']);
    $t['created_by_name'] = $t['created_by_name'] ?: current_user()['full_name'];
    $t['active_resources'] = $byTerr[$tid] ?? [];
}

json_response(true, 'OK', ['territories' => $rows]);
