<?php
// Dev-only invite acceptance page that activates an Unconfirmed user if the 7-day token is valid.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/helpers.php';

$org = current_org();
$token = trim((string) ($_GET['token'] ?? $_POST['token'] ?? ''));
$message = '';
$error = '';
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
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Accept Invitation | Zoho FSM Replica</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css" rel="stylesheet">
  <link href="<?= e(app_asset_url('app.css')) ?>" rel="stylesheet">
</head>
<body class="bg-light d-flex align-items-center justify-content-center min-vh-100 p-3">
  <div class="fsm-card p-4 shadow-sm" style="max-width:480px;width:100%;">
    <div class="d-flex align-items-center gap-2 mb-3">
      <span class="fsm-brand-logo"><i class="bi bi-truck"></i></span>
      <div>
        <div class="fw-semibold" style="font-size:16px;">Zoho FSM Replica (Dev Invite)</div>
        <div class="text-muted" style="font-size:12px;">Organization: <?= e($org['name']) ?> (<?= (int) $org['org_id'] ?>)</div>
      </div>
    </div>

    <?php if ($message): ?>
      <div class="alert alert-success"><i class="bi bi-check-circle me-2"></i><?= e($message) ?></div>
      <a href="<?= e(url_for('workforce/users/index.php')) ?>" class="btn fsm-btn-primary w-100 justify-content-center">Go to Users List</a>
    <?php elseif ($error): ?>
      <div class="alert alert-danger"><i class="bi bi-exclamation-triangle me-2"></i><?= e($error) ?></div>
      <a href="<?= e(url_for('workforce/users/index.php')) ?>" class="btn fsm-btn-secondary w-100 justify-content-center">Back to Users</a>
    <?php elseif (!$invitedUser): ?>
      <div class="alert alert-warning">Invitation link is invalid or expired.</div>
      <a href="<?= e(url_for('workforce/users/index.php')) ?>" class="btn fsm-btn-secondary w-100 justify-content-center">Back to Users</a>
    <?php elseif ($invitedUser['status'] !== 'Unconfirmed'): ?>
      <div class="alert alert-info">This user is already <strong><?= e($invitedUser['status']) ?></strong>.</div>
      <a href="<?= e(url_for('workforce/users/view.php?id=' . (int) $invitedUser['user_id'])) ?>" class="btn fsm-btn-primary w-100 justify-content-center">View User</a>
    <?php elseif (!empty($invitedUser['invite_expires_at']) && strtotime($invitedUser['invite_expires_at']) < time()): ?>
      <div class="alert alert-danger">This invitation expired on <?= e(format_fsm_dt($invitedUser['invite_expires_at'])) ?>.</div>
      <a href="<?= e(url_for('workforce/users/index.php')) ?>" class="btn fsm-btn-secondary w-100 justify-content-center">Back to Users</a>
    <?php else: ?>
      <p class="mb-3" style="font-size:14px;">
        You have been invited to join <strong><?= e($org['name']) ?></strong> as <strong><?= e($invitedUser['profile_name']) ?></strong>.
      </p>
      <div class="p-3 rounded bg-light border mb-3" style="font-size:13.5px;">
        <div><strong>Name:</strong> <?= e(trim(($invitedUser['first_name'] ?? '') . ' ' . $invitedUser['last_name'])) ?></div>
        <div><strong>Email:</strong> <?= e($invitedUser['email']) ?></div>
        <div><strong>Expires:</strong> <?= e(format_fsm_dt($invitedUser['invite_expires_at'])) ?></div>
      </div>
      <form method="post">
        <input type="hidden" name="csrf_token" value="<?= e(csrf_token()) ?>">
        <input type="hidden" name="token" value="<?= e($token) ?>">
        <button type="submit" class="btn fsm-btn-primary w-100 justify-content-center">Accept Invitation &amp; Activate</button>
      </form>
    <?php endif; ?>
  </div>
</body>
</html>
