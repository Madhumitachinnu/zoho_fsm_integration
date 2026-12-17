<?php
// AJAX endpoint to deactivate a Crew and end active members and territories as of NOW().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();
if (!can('crew', 'delete') || !can('user_management', 'any')) {
    json_response(false, 'You do not have permission to deactivate crews.', [], 403);
}

$crewId = (int) ($_POST['crew_id'] ?? 0);
$crew = org_query('SELECT crew_id, is_active FROM crews WHERE crew_id = :cid AND org_id = :org_id LIMIT 1', [':cid' => $crewId])->fetch();
if (!$crew) {
    json_response(false, 'Crew not found.', [], 404);
}

$actorId = (int) current_user()['user_id'];
$pdo = db();
$pdo->beginTransaction();
try {
    org_query('UPDATE crews SET is_active = 0, modified_by = :mb, modified_at = NOW() WHERE crew_id = :cid AND org_id = :org_id', [
        ':mb' => $actorId, ':cid' => $crewId,
    ]);
    org_query('UPDATE crew_members SET end_dt = NOW() WHERE crew_id = :cid AND org_id = :org_id AND (end_dt IS NULL OR end_dt > NOW())', [
        ':cid' => $crewId,
    ]);
    org_query('UPDATE crew_territories SET end_dt = NOW() WHERE crew_id = :cid AND org_id = :org_id AND (end_dt IS NULL OR end_dt > NOW())', [
        ':cid' => $crewId,
    ]);
    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    json_response(false, 'Failed to deactivate crew: ' . $e->getMessage(), [], 500);
}

json_response(true, 'Crew deactivated and moved to Inactive Crew.');
