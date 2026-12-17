<?php
// AJAX endpoint to assign or update a skill + rating on a crew within active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();
if (!can_manage_crew()) {
    json_response(false, 'You do not have permission to assign skills to a crew.', [], 403);
}

$crewId  = (int) ($_POST['crew_id'] ?? 0);
$skillId = (int) ($_POST['skill_id'] ?? 0);
$rating  = max(1, min(5, (int) ($_POST['rating'] ?? 3)));

if ($crewId <= 0 || $skillId <= 0) {
    json_response(false, 'Crew and Skill are required.', [], 422);
}

if (!org_query('SELECT crew_id FROM crews WHERE crew_id = :cid AND org_id = :org_id LIMIT 1', [':cid' => $crewId])->fetch()
    || !org_query('SELECT skill_id FROM skills WHERE skill_id = :sid AND org_id = :org_id LIMIT 1', [':sid' => $skillId])->fetch()) {
    json_response(false, 'Crew or Skill not found in this organization.', [], 404);
}

$ins = db()->prepare(
    'INSERT INTO crew_skills (org_id, crew_id, skill_id, rating, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE rating = VALUES(rating)'
);
$ins->execute([active_org_id(), $crewId, $skillId, $rating, (int) current_user()['user_id']]);

json_response(true, 'Skill assigned to crew.');
