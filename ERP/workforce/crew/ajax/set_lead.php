<?php
// AJAX endpoint to change the designated Crew Lead among active members within active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();
if (!can_manage_crew()) {
    json_response(false, 'You do not have permission to change the crew lead.', [], 403);
}

$crewId = (int) ($_POST['crew_id'] ?? 0);
$userId = (int) ($_POST['user_id'] ?? 0);

$chk = org_query(
    'SELECT id FROM crew_members WHERE crew_id = :cid AND user_id = :uid AND org_id = :org_id AND (end_dt IS NULL OR end_dt >= NOW()) LIMIT 1',
    [':cid' => $crewId, ':uid' => $userId]
)->fetch();
if (!$chk) {
    json_response(false, 'Selected user is not an active member of this crew.', [], 422);
}

$pdo = db();
$pdo->beginTransaction();
try {
    org_query('UPDATE crew_members SET is_lead = 0 WHERE crew_id = :cid AND org_id = :org_id', [':cid' => $crewId]);
    org_query('UPDATE crew_members SET is_lead = 1 WHERE crew_id = :cid AND user_id = :uid AND org_id = :org_id AND (end_dt IS NULL OR end_dt >= NOW())', [
        ':cid' => $crewId, ':uid' => $userId,
    ]);
    org_query('UPDATE crews SET lead_user_id = :uid, modified_by = :mb, modified_at = NOW() WHERE crew_id = :cid AND org_id = :org_id', [
        ':uid' => $userId, ':mb' => (int) current_user()['user_id'], ':cid' => $crewId,
    ]);
    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    json_response(false, 'Failed to change lead: ' . $e->getMessage(), [], 500);
}

json_response(true, 'Crew Lead updated.');
