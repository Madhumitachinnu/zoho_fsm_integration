<?php
// Dev-only invite acceptance controller activating an Unconfirmed user if the 7-day token is valid.

declare(strict_types=1);

define('ERP_PUBLIC_PAGE', true); // invitees are not signed in
require_once __DIR__ . '/../../includes/helpers.php';

$org         = current_org();
$token       = trim((string) ($_GET['token'] ?? $_POST['token'] ?? ''));
$message     = '';
$error       = '';
$invitedUser = null;

if ($token !== '') {
    $stmt = org_query(
        "SELECT u.*, p.name AS profile_name
         FROM users u
         INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
         WHERE u.invite_token = :tok AND u.org_id = :org_id LIMIT 1",
        [':tok' => $token]
    );
    $invitedUser = $stmt->fetch();
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verify_csrf()) {
        $error = 'Invalid CSRF token.';
    } elseif (!$invitedUser) {
        $error = 'Invalid or already used invitation link.';
    } elseif ($invitedUser['status'] !== 'Unconfirmed') {
        $error = 'This invitation has already been processed (status: ' . $invitedUser['status'] . ').';
    } elseif (!empty($invitedUser['invite_expires_at']) && strtotime($invitedUser['invite_expires_at']) < time()) {
        $error = 'This invitation link has expired (7-day limit). Ask an administrator to reinvite.';
    } else {
        org_query(
            "UPDATE users SET status = 'Active', invite_token = NULL, modified_by = :mb, modified_time = NOW() WHERE user_id = :uid AND org_id = :org_id",
            [':mb' => (int) $invitedUser['user_id'], ':uid' => (int) $invitedUser['user_id']]
        );
        log_user_timeline((int) $invitedUser['user_id'], 'status_changed', 'Invitation accepted — User activated');
        $message = 'Invitation accepted! ' . trim(($invitedUser['first_name'] ?? '') . ' ' . $invitedUser['last_name']) . ' is now Active.';
        $invitedUser['status'] = 'Active';
    }
}

$usersUrl = url_for('workforce/users/users.php');
$isExpired = $invitedUser && !empty($invitedUser['invite_expires_at']) && strtotime($invitedUser['invite_expires_at']) < time();

require __DIR__ . '/accept_invite.html';
