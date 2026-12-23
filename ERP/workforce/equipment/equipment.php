<?php
// Workforce > Equipment controller and JSON action endpoints.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

function equipment_handle_list(): never
{
    require_perm_ajax('equipment', 'view');

    $status = trim((string) ($_GET['status'] ?? ''));
    $type   = trim((string) ($_GET['type'] ?? ''));
    $search = trim((string) ($_GET['search'] ?? ''));

    $where = ['e.org_id = :org_id'];
    $params = [];

    if ($status !== '') {
        $where[] = 'e.status = :st';
        $params[':st'] = $status;
    }
    if ($type !== '') {
        $where[] = 'e.type = :tp';
        $params[':tp'] = $type;
    }
    if ($search !== '') {
        $where[] = '(e.name LIKE :s1 OR COALESCE(e.serial_number,"") LIKE :s2 OR COALESCE(e.model_number,"") LIKE :s3)';
        $like = '%' . $search . '%';
        $params[':s1'] = $like;
        $params[':s2'] = $like;
        $params[':s3'] = $like;
    }

    $sql = "SELECT e.*, TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS created_by_name
            FROM equipment e
            LEFT JOIN users cb ON cb.user_id = e.created_by AND cb.org_id = e.org_id
            WHERE " . implode(' AND ', $where) . "
            ORDER BY e.created_time DESC, e.equipment_id DESC";

    $rows = org_query($sql, $params)->fetchAll();

    foreach ($rows as &$r) {
        $r['purchase_date_fmt']   = format_fsm_ddmmyy($r['purchase_date']);
        $r['warranty_expiry_fmt'] = format_fsm_ddmmyy($r['warranty_expiry_date']);
        $r['created_time_fmt']    = format_fsm_ddmmyy_time($r['created_time']);
        $r['created_by_name']     = $r['created_by_name'] ?: current_user()['full_name'];
    }

    json_response(true, 'OK', ['equipment' => $rows]);
}

function equipment_handle_save(): never
{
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

    $fpMap       = field_permissions_map('Equipment', 'equipment');
    $actorId     = (int) current_user()['user_id'];
    $existingRow = null;
    if ($id > 0) {
        $existingRow = org_query('SELECT * FROM equipment WHERE equipment_id = :id AND org_id = :org_id LIMIT 1', [':id' => $id])->fetch();
        if (!$existingRow) {
            json_response(false, 'Equipment not found.', [], 404);
        }
    }

    $guard = function (string $field, $posted, $default = null) use ($fpMap, $existingRow) {
        if (field_is_hidden($fpMap, $field) || field_is_readonly($fpMap, $field)) {
            return $existingRow ? $existingRow[$field] : $default;
        }
        return $posted;
    };

    $desc           = $guard('description', $desc, '');
    $status         = $guard('status', $status, 'Active');
    $type           = $guard('type', $type !== '' ? $type : null, 'Power Tools');
    $serial         = $guard('serial_number', $serial !== '' ? $serial : null, null);
    $model          = $guard('model_number', $model !== '' ? $model : null, null);
    $warrantyStatus = $guard('warranty_status', $warrantyStatus !== '' ? $warrantyStatus : null, 'Active');
    $warrantyExpiry = $guard('warranty_expiry_date', $warrantyExpiry, null);
    $purchaseDate   = $guard('purchase_date', $purchaseDate, null);

    if ($id > 0) {
        org_query(
            'UPDATE equipment SET name=:n, description=:d, status=:st, type=:tp, serial_number=:sn, model_number=:mn,
             warranty_status=:ws, warranty_expiry_date=:we, purchase_date=:pd, modified_by=:mb, modified_time=NOW()
             WHERE equipment_id=:id AND org_id=:org_id',
            [
                ':n' => $name, ':d' => $desc, ':st' => $status, ':tp' => $type,
                ':sn' => $serial, ':mn' => $model,
                ':ws' => $warrantyStatus, ':we' => $warrantyExpiry, ':pd' => $purchaseDate,
                ':mb' => $actorId, ':id' => $id,
            ]
        );
        json_response(true, 'Equipment updated successfully.', ['id' => $id]);
    }

    $ins = db()->prepare(
        'INSERT INTO equipment (org_id, name, description, status, type, serial_number, model_number, warranty_status, warranty_expiry_date, purchase_date, created_by, created_time)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())'
    );
    $ins->execute([
        active_org_id(), $name, $desc, $status, $type,
        $serial, $model, $warrantyStatus, $warrantyExpiry, $purchaseDate,
        $actorId,
    ]);
    json_response(true, 'Equipment created successfully.', ['id' => (int) db()->lastInsertId()]);
}

function equipment_handle_delete(): never
{
    require_post_csrf();
    require_perm_ajax('equipment', 'delete');

    $id = (int) ($_POST['equipment_id'] ?? 0);
    org_query('DELETE FROM equipment WHERE equipment_id = :id AND org_id = :org_id', [':id' => $id]);

    json_response(true, 'Equipment deleted.');
}

$action = trim((string) ($_REQUEST['action'] ?? ''));
if ($action !== '') {
    switch ($action) {
        case 'list':
            equipment_handle_list();
        case 'save':
            equipment_handle_save();
        case 'delete':
            equipment_handle_delete();
        default:
            json_response(false, 'Unknown action.', [], 400);
    }
}

render_app_start([
    'title'         => 'Workforce - Equipment | Zoho FSM',
    'parent_crumb'  => 'Workforce',
    'current_crumb' => 'Equipment',
    'active_nav'    => 'equipment',
    'extra_styles'  => [module_asset_url('workforce/equipment/equipment.css')],
]);

if (!can('equipment', 'view')) {
    render_access_denied_page();
}

$canCreate = can('equipment', 'create');
$canEdit   = can('equipment', 'edit');
$canDelete = can('equipment', 'delete');
$fpMap     = field_permissions_map('Equipment', 'equipment');
$totalEq   = (int) org_query('SELECT COUNT(*) FROM equipment WHERE org_id = :org_id')->fetchColumn();

require __DIR__ . '/equipment.html';

render_app_end([module_asset_url('workforce/equipment/equipment.js')]);

