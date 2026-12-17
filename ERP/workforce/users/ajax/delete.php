<?php
// AJAX endpoint to permanently delete a user with ownership and Crew Lead transfer within active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();
require_perm_ajax('user_management', 'remove_user');

$userId     = (int) ($_POST['user_id'] ?? 0);
$transferTo = (int) ($_POST['transfer_to_user_id'] ?? 0);

if ($userId <= 0 || $transferTo <= 0 || $userId === $transferTo) {
    json_response(false, 'Please select a valid user to transfer ownership to.', [], 422);
}

$u = org_query(
    "SELECT u.*, p.name AS profile_name
     FROM users u
     INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
     WHERE u.user_id = :uid AND u.org_id = :org_id LIMIT 1",
    [':uid' => $userId]
)->fetch();

if (!$u || $u['status'] === 'Deleted') {
    json_response(false, 'User not found.', [], 404);
}
if ((int) $u['is_org_admin'] === 1 || (int) $u['is_super_admin'] === 1) {
    json_response(false, 'The organization Administrator cannot be deleted.', [], 422);
}
$isFieldAgent = in_array($u['profile_name'], ['Field Agent', 'Limited Field Agent'], true);
if ($isFieldAgent && has_open_appointments($userId)) {
    json_response(false, 'Cannot delete a Field Agent who has open service appointments.', [], 422);
}

$targetOwner = org_query(
    "SELECT user_id, TRIM(CONCAT(COALESCE(first_name,''), ' ', last_name)) AS full_name
     FROM users WHERE user_id = :tid AND org_id = :org_id AND status = 'Active' LIMIT 1",
    [':tid' => $transferTo]
)->fetch();
if (!$targetOwner) {
    json_response(false, 'Ownership transfer target must be an Active user in this organization.', [], 422);
}

$actorId = (int) current_user()['user_id'];
$pdo = db();
$pdo->beginTransaction();
try {
    $leadCrews = org_query('SELECT crew_id FROM crews WHERE org_id = :org_id AND lead_user_id = :uid', [':uid' => $userId])->fetchAll();
    foreach ($leadCrews as $c) {
        $cid = (int) $c['crew_id'];
        org_query('UPDATE crews SET lead_user_id = :tto, modified_by = :mb, modified_at = NOW() WHERE crew_id = :cid AND org_id = :org_id', [
            ':tto' => $transferTo, ':mb' => $actorId, ':cid' => $cid,
        ]);
        org_query('UPDATE crew_members SET is_lead = 0 WHERE crew_id = :cid AND org_id = :org_id AND user_id = :uid', [
            ':cid' => $cid, ':uid' => $userId,
        ]);
        org_query('UPDATE crew_members SET is_lead = 1 WHERE crew_id = :cid AND org_id = :org_id AND user_id = :tto AND end_dt IS NULL', [
            ':cid' => $cid, ':tto' => $transferTo,
        ]);
    }

    org_query('UPDATE crew_members SET end_dt = NOW() WHERE org_id = :org_id AND user_id = :uid AND (end_dt IS NULL OR end_dt > NOW())', [':uid' => $userId]);
    org_query('UPDATE user_territories SET end_dt = NOW() WHERE org_id = :org_id AND user_id = :uid AND (end_dt IS NULL OR end_dt > NOW())', [':uid' => $userId]);
    org_query('UPDATE user_notes SET created_by = :tto WHERE org_id = :org_id AND created_by = :uid', [':tto' => $transferTo, ':uid' => $userId]);
    org_query("UPDATE users SET status = 'Deleted', invite_token = NULL, modified_by = :mb, modified_time = NOW() WHERE user_id = :uid AND org_id = :org_id", [
        ':mb' => $actorId, ':uid' => $userId,
    ]);

    log_user_timeline($userId, 'status_changed', 'User deleted permanently; ownership transferred to ' . $targetOwner['full_name']);
    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    json_response(false, 'Failed to delete user: ' . $e->getMessage(), [], 500);
}

json_response(true, 'User deleted and ownership transferred to ' . $targetOwner['full_name'] . '.');
