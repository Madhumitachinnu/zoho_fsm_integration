<?php
// AJAX endpoint to clone an existing profile (including all its permissions and field permissions) within active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();
require_perm_ajax('manage_profiles', 'create');

$orgId    = active_org_id();
$sourceId = (int) ($_POST['source_profile_id'] ?? 0);
$name     = trim((string) ($_POST['name'] ?? ''));
$desc     = trim((string) ($_POST['description'] ?? ''));

if ($sourceId <= 0 || $name === '') {
    json_response(false, 'Profile to clone and Profile Name are required.', [], 422);
}

$src = org_query('SELECT * FROM profiles WHERE profile_id = :sid AND org_id = :org_id LIMIT 1', [':sid' => $sourceId])->fetch();
if (!$src) {
    json_response(false, 'Source profile not found.', [], 404);
}

$dup = org_query('SELECT profile_id FROM profiles WHERE org_id = :org_id AND name = :name LIMIT 1', [':name' => $name])->fetch();
if ($dup) {
    json_response(false, 'A profile with this name already exists.', [], 422);
}

$actorId = (int) current_user()['user_id'];
$pdo = db();
$pdo->beginTransaction();
try {
    $ins = $pdo->prepare(
        'INSERT INTO profiles (org_id, name, description, is_system, territory_based, created_by, created_at)
         VALUES (?, ?, ?, 0, ?, ?, NOW())'
    );
    $ins->execute([$orgId, $name, $desc, (int) $src['territory_based'], $actorId]);
    $newId = (int) $pdo->lastInsertId();

    $copyPerm = $pdo->prepare(
        'INSERT INTO profile_permissions (org_id, profile_id, permission_id, allowed, created_by, created_at)
         SELECT org_id, ?, permission_id, allowed, ?, NOW()
         FROM profile_permissions
         WHERE profile_id = ? AND org_id = ?'
    );
    $copyPerm->execute([$newId, $actorId, $sourceId, $orgId]);

    $copyField = $pdo->prepare(
        'INSERT INTO field_permissions (org_id, profile_id, module, sub_tab, field, field_label, is_pii, is_required, access, created_by, created_at)
         SELECT org_id, ?, module, sub_tab, field, field_label, is_pii, is_required, access, ?, NOW()
         FROM field_permissions
         WHERE profile_id = ? AND org_id = ?'
    );
    $copyField->execute([$newId, $actorId, $sourceId, $orgId]);

    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    json_response(false, 'Failed to clone profile: ' . $e->getMessage(), [], 500);
}

json_response(true, 'Profile cloned successfully.', ['id' => $newId]);
