<?php
// AJAX endpoint to delete a Skill scoped by active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();
require_perm_ajax('skills', 'delete');

$id = (int) ($_POST['id'] ?? 0);
org_query('DELETE FROM skills WHERE skill_id = :sid AND org_id = :org_id', [':sid' => $id]);

json_response(true, 'Skill deleted.');
