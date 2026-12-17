<?php
// AJAX endpoint to save Field Level Permissions for a custom profile.

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();
require_perm_ajax('manage_profiles', 'edit');

$profileId   = (int) ($_POST['profile_id'] ?? 0);
$updatesJson = (string) ($_POST['updates_json'] ?? '{}');
$updates     = json_decode($updatesJson, true);

$prof = org_query('SELECT is_system FROM profiles WHERE profile_id = :pid AND org_id = :org_id LIMIT 1', [':pid' => $profileId])->fetch();
if (!$prof) {
    json_response(false, 'Profile not found.', [], 404);
}
if ((int) $prof['is_system'] === 1) {
    json_response(false, 'System-defined profiles cannot be modified.', [], 403);
}
if (!is_array($updates)) {
    json_response(false, 'Invalid payload.', [], 422);
}

$allowed = ['read_write', 'read_only', 'dont_show'];
foreach ($updates as $fid => $acc) {
    if (in_array($acc, $allowed, true)) {
        org_query(
            'UPDATE field_permissions SET access = :acc1 WHERE id = :fid AND profile_id = :pid AND org_id = :org_id AND NOT (is_required = 1 AND :acc2 = "dont_show")',
            [':acc1' => $acc, ':fid' => (int) $fid, ':pid' => $profileId, ':acc2' => $acc]
        );
    }
}

json_response(true, 'Field-level permissions saved.');
