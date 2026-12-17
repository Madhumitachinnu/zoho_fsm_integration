<?php
// AJAX endpoint to remove a skill from a crew within active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();
if (!can_manage_crew()) {
    json_response(false, 'You do not have permission to edit crew skills.', [], 403);
}

$id = (int) ($_POST['id'] ?? 0);
org_query('DELETE FROM crew_skills WHERE id = :id AND org_id = :org_id', [':id' => $id]);
json_response(true, 'Skill removed from crew.');
