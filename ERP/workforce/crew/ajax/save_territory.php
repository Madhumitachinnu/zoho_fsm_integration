<?php
// AJAX endpoint to assign a territory to a crew while rejecting overlapping periods within active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();
if (!can_manage_crew()) {
    json_response(false, 'You do not have permission to assign territories to a crew.', [], 403);
}

$crewId      = (int) ($_POST['crew_id'] ?? 0);
$territoryId = (int) ($_POST['territory_id'] ?? 0);
$startRaw    = trim((string) ($_POST['start_dt'] ?? ''));
$endRaw      = trim((string) ($_POST['end_dt'] ?? ''));

if ($crewId <= 0 || $territoryId <= 0 || $startRaw === '') {
    json_response(false, 'Crew, Territory, and Start Date Time are required.', [], 422);
}

if (!org_query('SELECT crew_id FROM crews WHERE crew_id = :cid AND org_id = :org_id LIMIT 1', [':cid' => $crewId])->fetch()) {
    json_response(false, 'Crew not found.', [], 404);
}
if (!org_query('SELECT territory_id FROM territories WHERE territory_id = :tid AND org_id = :org_id LIMIT 1', [':tid' => $territoryId])->fetch()) {
    json_response(false, 'Territory not found.', [], 404);
}

$startTs = strtotime($startRaw);
$endTs   = $endRaw !== '' ? strtotime($endRaw) : null;
if (!$startTs || ($endRaw !== '' && !$endTs)) {
    json_response(false, 'Invalid date/time format.', [], 422);
}
if ($endTs !== null && $endTs < $startTs) {
    json_response(false, 'End Date Time cannot be earlier than Start Date Time.', [], 422);
}

$startSql = date('Y-m-d H:i:s', $startTs);
$endSql   = $endTs !== null ? date('Y-m-d H:i:s', $endTs) : null;

$hit = org_query(
    "SELECT ct.id, t.name AS territory_name
     FROM crew_territories ct
     INNER JOIN territories t ON t.territory_id = ct.territory_id AND t.org_id = ct.org_id
     WHERE ct.org_id = :org_id AND ct.crew_id = :cid
       AND ct.start_dt <= COALESCE(:ed, '9999-12-31 23:59:59')
       AND COALESCE(ct.end_dt, '9999-12-31 23:59:59') >= :sd
     LIMIT 1",
    [':cid' => $crewId, ':ed' => $endSql, ':sd' => $startSql]
)->fetch();
if ($hit) {
    json_response(false, 'This crew already has an overlapping territory assignment (' . $hit['territory_name'] . ').', [], 422);
}

$ins = db()->prepare(
    'INSERT INTO crew_territories (org_id, crew_id, territory_id, start_dt, end_dt, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, NOW())'
);
$ins->execute([active_org_id(), $crewId, $territoryId, $startSql, $endSql, (int) current_user()['user_id']]);

json_response(true, 'Territory assigned to crew. Crew is now available as a resource.');
