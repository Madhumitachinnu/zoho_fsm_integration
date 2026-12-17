<?php
// AJAX endpoint to delete a Time Off record within active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();

$id = (int) ($_POST['time_off_id'] ?? 0);
$row = org_query('SELECT user_id FROM time_off WHERE time_off_id = :id AND org_id = :org_id LIMIT 1', [':id' => $id])->fetch();
if (!$row) {
    json_response(false, 'Time Off record not found.', [], 404);
}

$scope = ((int) $row['user_id'] === (int) current_user()['user_id']) ? 'own' : 'all';
require_perm_ajax('time_off', 'delete', $scope);

org_query('DELETE FROM time_off WHERE time_off_id = :id AND org_id = :org_id', [':id' => $id]);
json_response(true, 'Time Off deleted.');
