<?php
// AJAX endpoint to invite/create an Unconfirmed user with transactional per-org employee_no and single-admin enforcement.

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();
require_perm_ajax('user_management', 'add_user');

$orgId      = active_org_id();
$firstName  = trim((string) ($_POST['first_name'] ?? ''));
$lastName   = trim((string) ($_POST['last_name'] ?? ''));
$employeeId = trim((string) ($_POST['employee_id'] ?? ''));
$email      = strtolower(trim((string) ($_POST['email'] ?? '')));
$profileId  = (int) ($_POST['profile_id'] ?? 0);
$language   = trim((string) ($_POST['language'] ?? 'English - United States')) ?: 'English - United States';

if ($lastName === '' || $email === '' || $profileId <= 0) {
    json_response(false, 'Last Name, Email, and Profile are required.', [], 422);
}
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    json_response(false, 'Please enter a valid email address.', [], 422);
}

$profile = org_query('SELECT profile_id, name FROM profiles WHERE profile_id = :pid AND org_id = :org_id LIMIT 1', [':pid' => $profileId])->fetch();
if (!$profile) {
    json_response(false, 'Selected profile does not exist in this organization.', [], 422);
}

$isTargetAdminProfile = ($profile['name'] === 'Administrator');
if ($isTargetAdminProfile && org_has_admin()) {
    json_response(false, 'This organization already has an Administrator. Only one Administrator is allowed per organization.', [], 422);
}

if (org_query('SELECT user_id FROM users WHERE org_id = :org_id AND email = :email LIMIT 1', [':email' => $email])->fetch()) {
    json_response(false, 'A user with this email already exists in the organization.', [], 422);
}

if ($employeeId !== '') {
    if (org_query('SELECT user_id FROM users WHERE org_id = :org_id AND employee_id = :eid LIMIT 1', [':eid' => $employeeId])->fetch()) {
        json_response(false, 'A user with this Employee Id already exists in the organization.', [], 422);
    }
}

$token = bin2hex(random_bytes(24));
$actorId = (int) current_user()['user_id'];
$pdo = db();
$pdo->beginTransaction();

try {
    $seqStmt = $pdo->prepare('SELECT next_employee_no FROM organizations WHERE org_id = ? FOR UPDATE');
    $seqStmt->execute([$orgId]);
    $employeeNo = (int) ($seqStmt->fetchColumn() ?: 1);

    $pdo->prepare('UPDATE organizations SET next_employee_no = next_employee_no + 1 WHERE org_id = ?')->execute([$orgId]);

    $finalEmpId = $employeeId !== '' ? $employeeId : (string) $employeeNo;
    if (org_query('SELECT user_id FROM users WHERE org_id = :org_id AND employee_id = :eid LIMIT 1', [':eid' => $finalEmpId])->fetch()) {
        $finalEmpId = (string) $employeeNo . '-' . substr($token, 0, 4);
    }

    $isOrgAdminVal = $isTargetAdminProfile ? 1 : null;
    $ins = $pdo->prepare(
        "INSERT INTO users (org_id, employee_no, employee_id, first_name, last_name, email, language, profile_id, status, is_super_admin, is_org_admin, invite_token, invite_sent_at, invite_expires_at, created_by, created_time)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Unconfirmed', ?, ?, ?, NOW(), DATE_ADD(NOW(), INTERVAL 7 DAY), ?, NOW())"
    );
    $ins->execute([
        $orgId,
        $employeeNo,
        $finalEmpId,
        $firstName,
        $lastName,
        $email,
        $language,
        $profileId,
        $isTargetAdminProfile ? 1 : 0,
        $isOrgAdminVal,
        $token,
        $actorId,
    ]);
    $newId = (int) $pdo->lastInsertId();
    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    json_response(false, 'Unable to invite user: ' . $e->getMessage(), [], 422);
}

log_user_timeline($newId, 'created', 'User invited with profile "' . $profile['name'] . '" (Employee #' . $employeeNo . ')');

$scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
$host   = $_SERVER['HTTP_HOST'] ?? 'localhost';
$inviteUrl = $scheme . '://' . $host . url_for('workforce/users/accept_invite.php?token=' . urlencode($token));

json_response(true, 'User invited successfully.', [
    'id'          => $newId,
    'employee_no' => $employeeNo,
    'invite_url'  => $inviteUrl,
]);
