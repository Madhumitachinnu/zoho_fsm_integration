<?php
// AJAX endpoint to toggle a territory between Active and Inactive.

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();
require_perm_ajax('territories', 'edit');

$id       = (int) ($_POST['id'] ?? 0);
$isActive = (int) ($_POST['is_active'] ?? 0) ? 1 : 0;

org_query(
    'UPDATE territories SET is_active = :act, modified_by = :mb, modified_at = NOW() WHERE territory_id = :tid AND org_id = :org_id',
    [':act' => $isActive, ':mb' => (int) current_user()['user_id'], ':tid' => $id]
);

json_response(true, $isActive ? 'Territory activated.' : 'Territory deactivated.');
