<?php
// AJAX endpoint to remove an assigned skill from a user within active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();

$id = (int) ($_POST['id'] ?? 0);
$row = org_query(
    'SELECT us.user_id, s.name AS skill_name FROM user_skills us INNER JOIN skills s ON s.skill_id = us.skill_id AND s.org_id = us.org_id WHERE us.id = :id AND us.org_id = :org_id LIMIT 1',
    [':id' => $id]
)->fetch();
if (!$row) {
    json_response(false, 'Skill assignment not found.', [], 404);
}

$scope = ((int) $row['user_id'] === (int) current_user()['user_id']) ? 'own' : 'all';
require_perm_ajax('users', 'manage_skills', $scope);

org_query('DELETE FROM user_skills WHERE id = :id AND org_id = :org_id', [':id' => $id]);
log_user_timeline((int) $row['user_id'], 'skill_assigned', 'Skill "' . $row['skill_name'] . '" removed');

json_response(true, 'Skill removed.');
