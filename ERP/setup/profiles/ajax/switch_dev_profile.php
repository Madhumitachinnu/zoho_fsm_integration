<?php
// DEV-ONLY AJAX endpoint to switch the active preview profile in session for role testing.

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();

$profileId = (int) ($_POST['profile_id'] ?? 0);
if ($profileId <= 0) {
    json_response(false, 'Invalid profile selected.', [], 422);
}

$profile = org_query('SELECT profile_id, name FROM profiles WHERE profile_id = :pid AND org_id = :org_id LIMIT 1', [':pid' => $profileId])->fetch();
if (!$profile) {
    json_response(false, 'Profile not found in current organization.', [], 404);
}

$_SESSION['dev_view_profile_id'] = (int) $profile['profile_id'];
json_response(true, 'Switched preview profile to ' . $profile['name'], ['profile' => $profile]);
