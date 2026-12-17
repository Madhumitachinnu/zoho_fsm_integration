<?php
// AJAX endpoint to delete an Equipment record within active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();
require_perm_ajax('equipment', 'delete');

$id = (int) ($_POST['equipment_id'] ?? 0);
org_query('DELETE FROM equipment WHERE equipment_id = :id AND org_id = :org_id', [':id' => $id]);

json_response(true, 'Equipment deleted.');
