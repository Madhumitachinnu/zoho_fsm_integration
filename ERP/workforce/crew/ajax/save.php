<?php
// AJAX endpoint to create or update a Crew scoped by active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();
if (!can_manage_crew()) {
    json_response(false, 'You do not have permission to create or edit crews.', [], 403);
}

$orgId   = active_org_id();
$id      = (int) ($_POST['id'] ?? 0);
$name    = trim((string) ($_POST['name'] ?? ''));
$sizeRaw = trim((string) ($_POST['size'] ?? ''));
$size    = $sizeRaw !== '' ? max(1, (int) $sizeRaw) : null;
$desc    = trim((string) ($_POST['description'] ?? ''));

if ($name === '') {
    json_response(false, 'Crew Name is required.', [], 422);
}

$dup = org_query('SELECT crew_id FROM crews WHERE org_id = :org_id AND name = :name AND crew_id != :cid LIMIT 1', [
    ':name' => $name, ':cid' => $id,
])->fetch();
if ($dup) {
    json_response(false, 'A crew with this name already exists.', [], 422);
}

$actorId = (int) current_user()['user_id'];

if ($id > 0) {
    if ($size !== null) {
        $cnt = (int) org_query(
            'SELECT COUNT(*) FROM crew_members WHERE crew_id = :cid AND org_id = :org_id AND (end_dt IS NULL OR end_dt >= NOW())',
            [':cid' => $id]
        )->fetchColumn();
        if ($cnt > $size) {
            json_response(false, 'Crew Size cannot be smaller than the current number of active members.', [], 422);
        }
    }
    org_query(
        'UPDATE crews SET name = :name, size = :sz, description = :descr, modified_by = :mb, modified_at = NOW() WHERE crew_id = :cid AND org_id = :org_id',
        [':name' => $name, ':sz' => $size, ':descr' => $desc, ':mb' => $actorId, ':cid' => $id]
    );
    json_response(true, 'Crew updated successfully.', ['id' => $id]);
} else {
    $ins = db()->prepare('INSERT INTO crews (org_id, name, size, description, is_active, created_by, created_at) VALUES (?, ?, ?, ?, 1, ?, NOW())');
    $ins->execute([$orgId, $name, $size, $desc, $actorId]);
    $newId = (int) db()->lastInsertId();
    json_response(true, 'Crew created successfully.', ['id' => $newId]);
}
