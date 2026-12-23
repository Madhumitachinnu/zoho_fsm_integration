<?php
// Workforce > Equipment detail view controller.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';
require_once __DIR__ . '/../../includes/partials/empty_state.php';

$eqId = (int) ($_GET['id'] ?? 0);
$eq = org_query(
    "SELECT e.*, TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS created_by_name
     FROM equipment e
     LEFT JOIN users cb ON cb.user_id = e.created_by AND cb.org_id = e.org_id
     WHERE e.equipment_id = :id AND e.org_id = :org_id LIMIT 1",
    [':id' => $eqId]
)->fetch();

render_app_start([
    'title'         => ($eq['name'] ?? 'Equipment') . ' - Equipment | Zoho FSM',
    'parent_crumb'  => 'Equipment',
    'current_crumb' => $eq['name'] ?? 'Equipment Detail',
    'active_nav'    => 'equipment',
    'extra_styles'  => [module_asset_url('workforce/equipment/equipment_view.css')],
]);

if (!can('equipment', 'view')) {
    render_access_denied_page();
}

if (!$eq) {
    echo '<div class="fsm-content"><div class="fsm-card p-5 text-center"><h5>Equipment not found</h5><a href="' . e(url_for('workforce/equipment/equipment.php')) . '" class="btn fsm-btn-primary mt-3">Back to Equipment</a></div></div>';
    render_app_end();
    exit;
}

$canEdit   = can('equipment', 'edit');
$canDelete = can('equipment', 'delete');

require __DIR__ . '/equipment_view.html';

render_app_end([module_asset_url('workforce/equipment/equipment_view.js')]);

