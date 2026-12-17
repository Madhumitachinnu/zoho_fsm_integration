<?php
// AJAX endpoint to create or update a Skill scoped by active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();

$id = (int) ($_POST['id'] ?? 0);
require_perm_ajax('skills', $id > 0 ? 'edit' : 'create');

$name = trim((string) ($_POST['name'] ?? ''));
$desc = trim((string) ($_POST['description'] ?? ''));

if ($name === '') {
    json_response(false, 'Skill Name is required.', [], 422);
}

$chk = org_query('SELECT skill_id FROM skills WHERE org_id = :org_id AND name = :name AND skill_id != :sid LIMIT 1', [
    ':name' => $name, ':sid' => $id,
])->fetch();
if ($chk) {
    json_response(false, 'A skill with this name already exists.', [], 422);
}

if ($id > 0) {
    org_query('UPDATE skills SET name = :name, description = :descr WHERE skill_id = :sid AND org_id = :org_id', [
        ':name' => $name, ':descr' => $desc, ':sid' => $id,
    ]);
    json_response(true, 'Skill updated successfully.');
} else {
    $stmt = db()->prepare('INSERT INTO skills (org_id, name, description, created_by, created_at) VALUES (?, ?, ?, ?, NOW())');
    $stmt->execute([active_org_id(), $name, $desc, (int) current_user()['user_id']]);
    json_response(true, 'Skill created successfully.');
}
