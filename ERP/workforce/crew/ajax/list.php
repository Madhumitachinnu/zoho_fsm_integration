<?php
// AJAX endpoint returning Active/Inactive Crews list scoped by active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_perm_ajax('crew', 'view');

$isActive = (int) ($_GET['is_active'] ?? 1);
$search   = trim((string) ($_GET['search'] ?? ''));

$sql = "SELECT c.*, c.crew_id AS id,
               TRIM(CONCAT(COALESCE(lu.first_name,''), ' ', COALESCE(lu.last_name,''))) AS lead_name,
               TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS created_by_name,
               (SELECT COUNT(*) FROM crew_members cm WHERE cm.crew_id = c.crew_id AND cm.org_id = c.org_id AND (cm.end_dt IS NULL OR cm.end_dt >= NOW())) AS active_member_count
        FROM crews c
        LEFT JOIN users lu ON lu.user_id = c.lead_user_id AND lu.org_id = c.org_id
        LEFT JOIN users cb ON cb.user_id = c.created_by AND cb.org_id = c.org_id
        WHERE c.org_id = :org_id AND c.is_active = :act";
$params = [':act' => $isActive];

if ($search !== '') {
    $sql .= " AND (c.name LIKE :s1 OR c.description LIKE :s2)";
    $like = '%' . $search . '%';
    $params[':s1'] = $like;
    $params[':s2'] = $like;
}
$sql .= " ORDER BY c.created_at DESC, c.crew_id DESC";

$crews = org_query($sql, $params)->fetchAll();

$tRows = org_query(
    "SELECT ct.crew_id, t.name
     FROM crew_territories ct
     INNER JOIN territories t ON t.territory_id = ct.territory_id AND t.org_id = ct.org_id
     WHERE ct.org_id = :org_id AND (ct.end_dt IS NULL OR ct.end_dt >= NOW())"
)->fetchAll();

$terrByCrew = [];
foreach ($tRows as $r) {
    $terrByCrew[(int) $r['crew_id']][] = $r['name'];
}

foreach ($crews as &$c) {
    $c['created_by_name'] = $c['created_by_name'] ?: current_user()['full_name'];
    $c['created_time_fmt'] = format_fsm_dt($c['created_at']);
    $c['territories'] = $terrByCrew[(int) $c['crew_id']] ?? [];
}

json_response(true, 'OK', ['crews' => $crews]);
