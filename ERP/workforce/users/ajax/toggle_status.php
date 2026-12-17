<?php
// AJAX endpoint to deactivate or reactivate a user (protects org Administrator and open appointments).

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();
require_perm_ajax('user_management', 'remove_user');

$userId    = (int) ($_POST['user_id'] ?? 0);
$newStatus = (string) ($_POST['status'] ?? '');

if (!in_array($newStatus, ['Active', 'Inactive'], true)) {
    json_response(false, 'Invalid target status.', [], 422);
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
    json_response(false, 'The organization Administrator cannot be deactivated.', [], 422);
}
if ($newStatus === 'Inactive') {
    $isFieldAgent = in_array($u['profile_name'], ['Field Agent', 'Limited Field Agent'], true);
    if ($isFieldAgent && has_open_appointments($userId)) {
        json_response(false, 'Cannot deactivate a Field Agent who has open service appointments.', [], 422);
    }
}

org_query(
    'UPDATE users SET status = :st, modified_by = :mb, modified_time = NOW() WHERE user_id = :uid AND org_id = :org_id',
    [':st' => $newStatus, ':mb' => (int) current_user()['user_id'], ':uid' => $userId]
);

log_user_timeline($userId, 'status_changed', 'User status changed from ' . $u['status'] . ' to ' . $newStatus);

json_response(true, 'User ' . ($newStatus === 'Inactive' ? 'deactivated' : 'activated') . ' successfully.');
