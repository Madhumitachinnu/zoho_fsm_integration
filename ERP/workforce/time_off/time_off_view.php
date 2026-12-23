<?php
// Workforce > Time Off detail view controller.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

$toId = (int) ($_GET['id'] ?? 0);
$to = org_query(
    "SELECT t.*, r.name AS reason_name,
            TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) AS resource_name,
            u.email AS resource_email,
            TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS created_by_name
     FROM time_off t
     INNER JOIN users u ON u.user_id = t.user_id AND u.org_id = t.org_id
     INNER JOIN time_off_reasons r ON r.reason_id = t.reason_id AND r.org_id = t.org_id
     LEFT JOIN users cb ON cb.user_id = t.created_by AND cb.org_id = t.org_id
     WHERE t.time_off_id = :id AND t.org_id = :org_id LIMIT 1",
    [':id' => $toId]
)->fetch();

render_app_start([
    'title'         => ($to['time_off_code'] ?? 'Time Off') . ' - Time Off | Zoho FSM',
    'parent_crumb'  => 'Time Off',
    'current_crumb' => $to['time_off_code'] ?? 'Detail',
    'active_nav'    => 'time_off',
    'extra_styles'  => [module_asset_url('workforce/time_off/time_off_view.css')],
]);

if (!$to) {
    echo '<div class="fsm-content"><div class="fsm-card p-5 text-center"><h5>Time Off not found</h5><a href="' . e(url_for('workforce/time_off/time_off.php')) . '" class="btn fsm-btn-primary mt-3">Back to Time Off</a></div></div>';
    render_app_end();
    exit;
}

$isOwn = ((int) $to['user_id'] === (int) current_user()['user_id']);
$scope = $isOwn ? 'own' : 'all';
if (!can('time_off', 'view', $scope)) {
    render_access_denied_page();
}

$canDel    = can('time_off', 'delete', $scope);
$startDisp = $to['time_off_type'] === 'Date' ? format_fsm_ddmmyy($to['from_datetime']) : format_fsm_ddmmyy_time($to['from_datetime']);
$endDisp   = $to['time_off_type'] === 'Date' ? format_fsm_ddmmyy($to['to_datetime']) : format_fsm_ddmmyy_time($to['to_datetime']);

require __DIR__ . '/time_off_view.html';

render_app_end([module_asset_url('workforce/time_off/time_off_view.js')]);

