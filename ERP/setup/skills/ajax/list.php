<?php
// AJAX endpoint returning Skills list with assigned user counts scoped by active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_perm_ajax('skills', 'view');

$search = trim((string) ($_GET['search'] ?? ''));
$sql = "SELECT s.*, s.skill_id AS id,
               TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS created_by_name,
               (SELECT COUNT(*) FROM user_skills us WHERE us.skill_id = s.skill_id AND us.org_id = s.org_id) AS assigned_count
        FROM skills s
        LEFT JOIN users cb ON cb.user_id = s.created_by AND cb.org_id = s.org_id
        WHERE s.org_id = :org_id";
$params = [];

if ($search !== '') {
    $sql .= " AND (s.name LIKE :s1 OR s.description LIKE :s2)";
    $like = '%' . $search . '%';
    $params[':s1'] = $like;
    $params[':s2'] = $like;
}
$sql .= " ORDER BY s.name ASC";

$rows = org_query($sql, $params)->fetchAll();

foreach ($rows as &$r) {
    $r['created_by_name'] = $r['created_by_name'] ?: current_user()['full_name'];
    $r['created_time_fmt'] = format_fsm_dt($r['created_at']);
}

json_response(true, 'OK', ['skills' => $rows]);
