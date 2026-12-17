<?php
// AJAX endpoint to assign a user resource to a territory (with date validation & timeline logging).

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();
require_perm_ajax('territories', 'edit');

$orgId       = active_org_id();
$territoryId = (int) ($_POST['territory_id'] ?? 0);
$userId      = (int) ($_POST['user_id'] ?? 0);
$startRaw    = trim((string) ($_POST['start_dt'] ?? ''));
$endRaw      = trim((string) ($_POST['end_dt'] ?? ''));

if ($territoryId <= 0 || $userId <= 0 || $startRaw === '') {
    json_response(false, 'Territory, User, and Start Date are required.', [], 422);
}

$startTs = strtotime($startRaw);
$endTs   = $endRaw !== '' ? strtotime($endRaw) : null;
if (!$startTs || ($endRaw !== '' && !$endTs)) {
    json_response(false, 'Invalid date/time format.', [], 422);
}
if ($endTs !== null && $endTs < $startTs) {
    json_response(false, 'End Date cannot be earlier than Start Date.', [], 422);
}

$startSql = date('Y-m-d H:i:s', $startTs);
$endSql   = $endTs !== null ? date('Y-m-d H:i:s', $endTs) : null;

$terr = org_query('SELECT territory_id, name FROM territories WHERE territory_id = :tid AND org_id = :org_id LIMIT 1', [':tid' => $territoryId])->fetch();
if (!$terr) {
    json_response(false, 'Territory not found.', [], 404);
}
$usr = org_query("SELECT user_id FROM users WHERE user_id = :uid AND org_id = :org_id AND status = 'Active' LIMIT 1", [':uid' => $userId])->fetch();
if (!$usr) {
    json_response(false, 'Active user not found in this organization.', [], 404);
}

$ov = org_query(
    "SELECT id FROM user_territories
     WHERE org_id = :org_id AND user_id = :uid AND territory_id = :tid
       AND start_dt <= COALESCE(:end_dt, '9999-12-31 23:59:59')
       AND COALESCE(end_dt, '9999-12-31 23:59:59') >= :start_dt
     LIMIT 1",
    [':uid' => $userId, ':tid' => $territoryId, ':end_dt' => $endSql, ':start_dt' => $startSql]
)->fetch();
if ($ov) {
    json_response(false, 'This user is already assigned to this territory during an overlapping period.', [], 422);
}

$actorId = (int) current_user()['user_id'];
$ins = db()->prepare(
    'INSERT INTO user_territories (org_id, user_id, territory_id, start_dt, end_dt, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, NOW())'
);
$ins->execute([$orgId, $userId, $territoryId, $startSql, $endSql, $actorId]);

log_user_timeline($userId, 'territory_added', 'Territory "' . $terr['name'] . '" assigned');

json_response(true, 'Resource added to territory.');
