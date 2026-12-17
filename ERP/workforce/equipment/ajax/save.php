<?php
// AJAX endpoint to create or update Equipment within active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();

$id = (int) ($_POST['equipment_id'] ?? 0);
require_perm_ajax('equipment', $id > 0 ? 'edit' : 'create');

$name           = trim((string) ($_POST['name'] ?? ''));
$desc           = trim((string) ($_POST['description'] ?? ''));
$status         = trim((string) ($_POST['status'] ?? 'Active')) ?: 'Active';
$type           = trim((string) ($_POST['type'] ?? ''));
$serial         = trim((string) ($_POST['serial_number'] ?? ''));
$model          = trim((string) ($_POST['model_number'] ?? ''));
$warrantyStatus = trim((string) ($_POST['warranty_status'] ?? ''));
$warrantyExpiry = trim((string) ($_POST['warranty_expiry_date'] ?? '')) ?: null;
$purchaseDate   = trim((string) ($_POST['purchase_date'] ?? '')) ?: null;

if ($name === '') {
    json_response(false, 'Equipment Name is required.', [], 422);
}

$allowedStatuses = ['Active', 'Inactive', 'Out of Service', 'Under Maintenance'];
if (!in_array($status, $allowedStatuses, true)) {
    $status = 'Active';
}

$actorId = (int) current_user()['user_id'];

if ($id > 0) {
    $existing = org_query('SELECT equipment_id FROM equipment WHERE equipment_id = :id AND org_id = :org_id LIMIT 1', [':id' => $id])->fetch();
    if (!$existing) {
        json_response(false, 'Equipment not found.', [], 404);
    }
    org_query(
        'UPDATE equipment SET name=:n, description=:d, status=:st, type=:tp, serial_number=:sn, model_number=:mn,
         warranty_status=:ws, warranty_expiry_date=:we, purchase_date=:pd, modified_by=:mb, modified_time=NOW()
         WHERE equipment_id=:id AND org_id=:org_id',
        [
            ':n' => $name, ':d' => $desc, ':st' => $status, ':tp' => $type !== '' ? $type : null,
            ':sn' => $serial !== '' ? $serial : null, ':mn' => $model !== '' ? $model : null,
            ':ws' => $warrantyStatus !== '' ? $warrantyStatus : null, ':we' => $warrantyExpiry, ':pd' => $purchaseDate,
            ':mb' => $actorId, ':id' => $id,
        ]
    );
    json_response(true, 'Equipment updated successfully.', ['id' => $id]);
} else {
    $ins = db()->prepare(
        'INSERT INTO equipment (org_id, name, description, status, type, serial_number, model_number, warranty_status, warranty_expiry_date, purchase_date, created_by, created_time)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())'
    );
    $ins->execute([
        active_org_id(), $name, $desc, $status, $type !== '' ? $type : null,
        $serial !== '' ? $serial : null, $model !== '' ? $model : null,
        $warrantyStatus !== '' ? $warrantyStatus : null, $warrantyExpiry, $purchaseDate,
        $actorId,
    ]);
    json_response(true, 'Equipment created successfully.', ['id' => (int) db()->lastInsertId()]);
}
