<?php
// AJAX endpoint to add or update a territory assignment for a user within active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();

$userId = (int) ($_POST['user_id'] ?? 0);
$scope  = ($userId === (int) current_user()['user_id']) ? 'own' : 'all';
require_perm_ajax('users', 'manage_territory', $scope);

$id          = (int) ($_POST['id'] ?? 0);
$territoryId = (int) ($_POST['territory_id'] ?? 0);
$startRaw    = trim((string) ($_POST['start_dt'] ?? ''));
$endRaw      = trim((string) ($_POST['end_dt'] ?? ''));

if ($userId <= 0 || $territoryId <= 0 || $startRaw === '') {
    json_response(false, 'Territory and Start Date Time are required.', [], 422);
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

$terr = org_query('SELECT territory_id, name FROM territories WHERE territory_id = :tid AND org_id = :org_id LIMIT 1', [':tid' => $territoryId])->fetch();
if (!$terr) {
    json_response(false, 'Territory not found.', [], 404);
}
if (!org_query('SELECT user_id FROM users WHERE user_id = :uid AND org_id = :org_id LIMIT 1', [':uid' => $userId])->fetch()) {
    json_response(false, 'User not found in this organization.', [], 404);
}

$ov = org_query(
    "SELECT id FROM user_territories
     WHERE org_id = :org_id AND user_id = :uid AND territory_id = :tid AND id != :id
       AND start_dt <= COALESCE(:end_dt, '9999-12-31 23:59:59')
       AND COALESCE(end_dt, '9999-12-31 23:59:59') >= :start_dt
     LIMIT 1",
    [':uid' => $userId, ':tid' => $territoryId, ':id' => $id, ':end_dt' => $endSql, ':start_dt' => $startSql]
)->fetch();
if ($ov) {
    json_response(false, 'User already has an overlapping assignment in this territory.', [], 422);
}

if ($id > 0) {
    org_query('UPDATE user_territories SET territory_id = :tid, start_dt = :sd, end_dt = :ed WHERE id = :id AND user_id = :uid AND org_id = :org_id', [
        ':tid' => $territoryId, ':sd' => $startSql, ':ed' => $endSql, ':id' => $id, ':uid' => $userId,
    ]);
    log_user_timeline($userId, 'territory_added', 'Territory "' . $terr['name'] . '" updated');
    json_response(true, 'Territory assignment updated.');
} else {
    $ins = db()->prepare(
        'INSERT INTO user_territories (org_id, user_id, territory_id, start_dt, end_dt, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, NOW())'
    );
    $ins->execute([active_org_id(), $userId, $territoryId, $startSql, $endSql, (int) current_user()['user_id']]);
    log_user_timeline($userId, 'territory_added', 'Territory "' . $terr['name'] . '" assigned');
    json_response(true, 'Territory assigned to user.');
}
