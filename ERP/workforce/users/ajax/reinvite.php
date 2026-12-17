<?php
// AJAX endpoint to regenerate a 7-day invite token for an Unconfirmed user.

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();
require_perm_ajax('user_management', 'add_user');

$userId = (int) ($_POST['user_id'] ?? 0);
$u = org_query('SELECT user_id, status FROM users WHERE user_id = :uid AND org_id = :org_id LIMIT 1', [':uid' => $userId])->fetch();

if (!$u) {
    json_response(false, 'User not found.', [], 404);
}
if ($u['status'] !== 'Unconfirmed') {
    json_response(false, 'Only Unconfirmed users can be reinvited.', [], 422);
}

$token = bin2hex(random_bytes(24));
org_query(
    'UPDATE users SET invite_token = :tok, invite_sent_at = NOW(), invite_expires_at = DATE_ADD(NOW(), INTERVAL 7 DAY), modified_by = :mb, modified_time = NOW()
     WHERE user_id = :uid AND org_id = :org_id',
    [':tok' => $token, ':mb' => (int) current_user()['user_id'], ':uid' => $userId]
);

log_user_timeline($userId, 'invite_sent', 'Invitation resent (valid 7 days)');

$scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
$host   = $_SERVER['HTTP_HOST'] ?? 'localhost';
$inviteUrl = $scheme . '://' . $host . url_for('workforce/users/accept_invite.php?token=' . urlencode($token));

json_response(true, 'Invitation regenerated successfully.', ['invite_url' => $inviteUrl]);
