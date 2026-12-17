<?php
// AJAX endpoint to delete a user note within active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();

$id = (int) ($_POST['id'] ?? 0);
$row = org_query('SELECT user_id, created_by FROM user_notes WHERE note_id = :id AND org_id = :org_id LIMIT 1', [':id' => $id])->fetch();
if (!$row) {
    json_response(false, 'Note not found.', [], 404);
}

$scope = ((int) $row['created_by'] === (int) current_user()['user_id']) ? 'own' : 'all';
require_perm_ajax('notes', 'delete', $scope);

org_query('DELETE FROM user_notes WHERE note_id = :id AND org_id = :org_id', [':id' => $id]);
json_response(true, 'Note deleted.');
