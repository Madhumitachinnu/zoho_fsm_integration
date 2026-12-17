<?php
// AJAX endpoint to update user details, address, and profile (enforcing one Administrator per organization).

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();

$userId = (int) ($_POST['id'] ?? 0);
$scope = ($userId === (int) current_user()['user_id']) ? 'own' : 'all';
require_perm_ajax('users', 'edit', $scope);

$existing = org_query(
    "SELECT u.*, p.name AS profile_name
     FROM users u
     INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
     WHERE u.user_id = :uid AND u.org_id = :org_id LIMIT 1",
    [':uid' => $userId]
)->fetch();

if (!$existing || $existing['status'] === 'Deleted') {
    json_response(false, 'User not found.', [], 404);
}

$firstName  = trim((string) ($_POST['first_name'] ?? ''));
$lastName   = trim((string) ($_POST['last_name'] ?? ''));
$employeeId = trim((string) ($_POST['employee_id'] ?? ''));
$newProfId  = (int) ($_POST['profile_id'] ?? $existing['profile_id']);
$phone      = trim((string) ($_POST['phone'] ?? ''));
$mobile     = trim((string) ($_POST['mobile'] ?? ''));
$language   = trim((string) ($_POST['language'] ?? 'English - United States')) ?: 'English - United States';
$street     = trim((string) ($_POST['street'] ?? ''));
$city       = trim((string) ($_POST['city'] ?? ''));
$state      = trim((string) ($_POST['state'] ?? ''));
$zip        = trim((string) ($_POST['zip'] ?? ''));
$country    = trim((string) ($_POST['country'] ?? ''));

if ($lastName === '') {
    json_response(false, 'Last Name is required.', [], 422);
}

$finalEmpId = $employeeId !== '' ? $employeeId : (string) $existing['employee_no'];
if (org_query('SELECT user_id FROM users WHERE org_id = :org_id AND employee_id = :eid AND user_id != :uid LIMIT 1', [':eid' => $finalEmpId, ':uid' => $userId])->fetch()) {
    json_response(false, 'Another user in this organization already has this Employee Id.', [], 422);
}

$profileChanged = ($newProfId !== (int) $existing['profile_id']);
$newProfileName = $existing['profile_name'];

if ($profileChanged) {
    if (!can('user_management', 'change_profile')) {
        json_response(false, 'You do not have permission to change user profiles.', [], 403);
    }
    if ((int) $existing['is_org_admin'] === 1 || (int) $existing['is_super_admin'] === 1) {
        json_response(false, 'The organization Administrator profile cannot be changed.', [], 422);
    }
    $isFieldAgent = in_array($existing['profile_name'], ['Field Agent', 'Limited Field Agent'], true);
    if ($isFieldAgent && has_open_appointments($userId)) {
        json_response(false, 'Cannot change profile of a Field Agent with open service appointments.', [], 422);
    }
    $np = org_query('SELECT profile_id, name FROM profiles WHERE profile_id = :pid AND org_id = :org_id LIMIT 1', [':pid' => $newProfId])->fetch();
    if (!$np) {
        json_response(false, 'Selected profile not found in this organization.', [], 422);
    }
    if ($np['name'] === 'Administrator' && org_has_admin()) {
        json_response(false, 'This organization already has an Administrator. Only one Administrator is allowed per organization.', [], 422);
    }
    $newProfileName = $np['name'];
}

org_query(
    'UPDATE users
     SET first_name=:fn, last_name=:ln, employee_id=:eid, profile_id=:pid, phone=:ph, mobile=:mob, language=:lang, street=:st, city=:ct, state=:stt, zip=:zp, country=:co, modified_by=:mb, modified_time=NOW()
     WHERE user_id=:uid AND org_id=:org_id',
    [
        ':fn' => $firstName, ':ln' => $lastName, ':eid' => $finalEmpId, ':pid' => $newProfId,
        ':ph' => $phone, ':mob' => $mobile, ':lang' => $language,
        ':st' => $street, ':ct' => $city, ':stt' => $state, ':zp' => $zip, ':co' => $country,
        ':mb' => (int) current_user()['user_id'], ':uid' => $userId,
    ]
);

if ($profileChanged) {
    log_user_timeline($userId, 'profile_changed', 'Profile changed from "' . $existing['profile_name'] . '" to "' . $newProfileName . '"');
}
log_user_timeline($userId, 'updated', 'User information updated');

json_response(true, 'User updated successfully.');
