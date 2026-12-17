<?php
// DEV-ONLY AJAX endpoint to switch the active preview organization in session.

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();

$orgId = (int) ($_POST['org_id'] ?? 0);
if ($orgId <= 0) {
    json_response(false, 'Invalid organization selected.', [], 422);
}

$stmt = db()->prepare('SELECT org_id, name FROM organizations WHERE org_id = ? LIMIT 1');
$stmt->execute([$orgId]);
$org = $stmt->fetch();

if (!$org) {
    json_response(false, 'Organization not found.', [], 404);
}

$_SESSION['dev_view_org_id'] = (int) $org['org_id'];
unset($_SESSION['dev_view_profile_id']); // reset profile impersonation to target org's Administrator

json_response(true, 'Switched organization to ' . $org['name'], ['org' => $org]);
