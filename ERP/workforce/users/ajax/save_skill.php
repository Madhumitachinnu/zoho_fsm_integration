<?php
// AJAX endpoint to assign or update a skill with proficiency rating for a user within active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();

$userId = (int) ($_POST['user_id'] ?? 0);
$scope  = ($userId === (int) current_user()['user_id']) ? 'own' : 'all';
require_perm_ajax('users', 'manage_skills', $scope);

$skillId = (int) ($_POST['skill_id'] ?? 0);
$rating  = max(1, min(5, (int) ($_POST['rating'] ?? 3)));
$desc    = trim((string) ($_POST['description'] ?? ''));
$certId  = trim((string) ($_POST['certificate_id'] ?? ''));
$auth    = trim((string) ($_POST['issuing_authority'] ?? ''));
$issueDt = trim((string) ($_POST['issue_date'] ?? '')) ?: null;
$expDt   = trim((string) ($_POST['expiry_date'] ?? '')) ?: null;
$renStat = trim((string) ($_POST['renewal_status'] ?? 'Not Required')) ?: 'Not Required';
$certTyp = trim((string) ($_POST['certificate_type'] ?? 'Optional')) ?: 'Optional';

if ($userId <= 0 || $skillId <= 0) {
    json_response(false, 'Skill is required.', [], 422);
}

$skill = org_query('SELECT skill_id, name FROM skills WHERE skill_id = :sid AND org_id = :org_id LIMIT 1', [':sid' => $skillId])->fetch();
if (!$skill) {
    json_response(false, 'Skill not found.', [], 404);
}
if (!org_query('SELECT user_id FROM users WHERE user_id = :uid AND org_id = :org_id LIMIT 1', [':uid' => $userId])->fetch()) {
    json_response(false, 'User not found in this organization.', [], 404);
}

$stmt = db()->prepare(
    'INSERT INTO user_skills (org_id, user_id, skill_id, rating, description, certificate_id, issuing_authority, issue_date, expiry_date, renewal_status, certificate_type, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE rating = VALUES(rating), description = VALUES(description), certificate_id = VALUES(certificate_id),
       issuing_authority = VALUES(issuing_authority), issue_date = VALUES(issue_date), expiry_date = VALUES(expiry_date),
       renewal_status = VALUES(renewal_status), certificate_type = VALUES(certificate_type)'
);
$stmt->execute([
    active_org_id(), $userId, $skillId, $rating, $desc, $certId, $auth,
    $issueDt, $expDt, $renStat, $certTyp, (int) current_user()['user_id'],
]);

log_user_timeline($userId, 'skill_assigned', 'Skill "' . $skill['name'] . '" assigned (Level ' . $rating . '/5)');

json_response(true, 'Skill assigned successfully.');
