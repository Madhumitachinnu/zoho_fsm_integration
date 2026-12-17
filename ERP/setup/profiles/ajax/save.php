<?php
// AJAX endpoint to save a custom profile's metadata and dependency-validated permission matrix.

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';
require_once __DIR__ . '/_rules.php';

require_post_csrf();
require_perm_ajax('manage_profiles', 'edit');

$orgId          = active_org_id();
$profileId      = (int) ($_POST['profile_id'] ?? 0);
$name           = trim((string) ($_POST['name'] ?? ''));
$desc           = trim((string) ($_POST['description'] ?? ''));
$territoryBased = !empty($_POST['territory_based']) ? 1 : 0;
$permsJson      = (string) ($_POST['permissions_json'] ?? '{}');

if ($profileId <= 0 || $name === '') {
    json_response(false, 'Profile ID and Profile Name are required.', [], 422);
}

$profile = org_query('SELECT * FROM profiles WHERE profile_id = :pid AND org_id = :org_id LIMIT 1', [':pid' => $profileId])->fetch();
if (!$profile) {
    json_response(false, 'Profile not found.', [], 404);
}
if ((int) $profile['is_system'] === 1) {
    json_response(false, 'Built-in system profiles are read-only and cannot be modified.', [], 403);
}

$dup = org_query('SELECT profile_id FROM profiles WHERE org_id = :org_id AND name = :name AND profile_id != :pid LIMIT 1', [':name' => $name, ':pid' => $profileId])->fetch();
if ($dup) {
    json_response(false, 'Another profile with this name already exists.', [], 422);
}

$submitted = json_decode($permsJson, true);
if (!is_array($submitted)) {
    json_response(false, 'Invalid permission payload.', [], 422);
}

$defs = org_query('SELECT permission_id, module_key, action_key, scope FROM permission_definitions WHERE org_id = :org_id')->fetchAll();

$matrix = [];
$idLookup = [];
foreach ($defs as $d) {
    $mk = $d['module_key'];
    $sc = $d['scope'];
    $ak = $d['action_key'];
    $idLookup[$mk][$sc][$ak] = (int) $d['permission_id'];
    $matrix[$mk][$sc][$ak] = !empty($submitted[$mk][$sc][$ak]);
}

$matrix = enforce_profile_dependencies($matrix);

$actorId = (int) current_user()['user_id'];
$pdo = db();
$pdo->beginTransaction();
try {
    org_query(
        'UPDATE profiles SET name = :name, description = :descr, territory_based = :tb, modified_by = :mb, modified_at = NOW() WHERE profile_id = :pid AND org_id = :org_id',
        [':name' => $name, ':descr' => $desc, ':tb' => $territoryBased, ':mb' => $actorId, ':pid' => $profileId]
    );

    $upsert = $pdo->prepare(
        'INSERT INTO profile_permissions (org_id, profile_id, permission_id, allowed, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE allowed = VALUES(allowed)'
    );

    foreach ($matrix as $mk => $scopes) {
        foreach ($scopes as $sc => $actions) {
            foreach ($actions as $ak => $allowed) {
                $permId = $idLookup[$mk][$sc][$ak] ?? 0;
                if ($permId > 0) {
                    $upsert->execute([$orgId, $profileId, $permId, $allowed ? 1 : 0, $actorId]);
                }
            }
        }
    }

    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    json_response(false, 'Failed to save profile: ' . $e->getMessage(), [], 500);
}

json_response(true, 'Profile permissions saved successfully.');
