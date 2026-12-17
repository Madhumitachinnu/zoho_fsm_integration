<?php
// AJAX endpoint returning full Territory detail and its active/inactive resources.

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_perm_ajax('territories', 'view');

$id = (int) ($_GET['id'] ?? 0);
$terr = org_query(
    "SELECT t.*, t.territory_id AS id,
            TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS created_by_name
     FROM territories t
     LEFT JOIN users cb ON cb.user_id = t.created_by AND cb.org_id = t.org_id
     WHERE t.territory_id = :tid AND t.org_id = :org_id LIMIT 1",
    [':tid' => $id]
)->fetch();

if (!$terr) {
    json_response(false, 'Territory not found.', [], 404);
}
$terr['created_time_fmt'] = format_fsm_dt($terr['created_at']);
$terr['created_by_name'] = $terr['created_by_name'] ?: current_user()['full_name'];

$rows = org_query(
    "SELECT ut.id, ut.user_id, ut.start_dt, ut.end_dt,
            TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) AS full_name,
            p.name AS profile_name
     FROM user_territories ut
     INNER JOIN users u ON u.user_id = ut.user_id AND u.org_id = ut.org_id
     INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
     WHERE ut.territory_id = :tid AND ut.org_id = :org_id AND u.status != 'Deleted'
     ORDER BY ut.start_dt DESC",
    [':tid' => $id]
)->fetchAll();

$now = time();
$activeRes = [];
$inactiveRes = [];
foreach ($rows as $r) {
    $r['start_fmt'] = format_fsm_date($r['start_dt']);
    $r['end_fmt']   = $r['end_dt'] ? format_fsm_date($r['end_dt']) : '-';
    $endTs = $r['end_dt'] ? strtotime($r['end_dt']) : null;
    if ($endTs !== null && $endTs < $now) {
        $inactiveRes[] = $r;
    } else {
        $activeRes[] = $r;
    }
}

json_response(true, 'OK', [
    'territory'          => $terr,
    'active_resources'   => $activeRes,
    'inactive_resources' => $inactiveRes,
]);
