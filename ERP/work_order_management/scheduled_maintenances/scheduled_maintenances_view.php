<?php
// Work Order Management > Scheduled Maintenances detail page controller (Suspend/Resume, Run Now, Job Timeline).

declare(strict_types=1);

require_once __DIR__ . '/scheduled_maintenances.php';

function sm_view_handle_toggle_status(): never
{
    require_post_csrf();
    require_perm_ajax('scheduled_maintenances', 'edit', 'all');
    sm_require_admin_or_dispatcher();

    $planId = (int) ($_POST['plan_id'] ?? 0);
    $target = $_POST['status'] === 'Suspended' ? 'Suspended' : 'Active';

    $plan = org_query('SELECT status FROM scheduled_maintenances WHERE plan_id = :id AND org_id = :org_id LIMIT 1', [':id' => $planId])->fetch();
    if (!$plan) {
        json_response(false, 'Plan not found.', [], 404);
    }
    if ($plan['status'] === 'Completed') {
        json_response(false, 'Completed plans cannot be resumed or suspended.', [], 422);
    }

    org_query('UPDATE scheduled_maintenances SET status = :st, modified_time = NOW() WHERE plan_id = :id AND org_id = :org_id', [
        ':st' => $target, ':id' => $planId,
    ]);
    json_response(true, 'Plan status updated to ' . $target);
}

$action = trim((string) ($_REQUEST['action'] ?? ''));
if ($action === 'toggle_status') {
    sm_view_handle_toggle_status();
}

$planId = (int) ($_GET['id'] ?? 0);
if ($planId <= 0) {
    header('Location: ' . url_for('work_order_management/scheduled_maintenances/scheduled_maintenances.php'));
    exit;
}

render_app_start([
    'title'         => 'Scheduled Maintenance Details | Zoho FSM',
    'parent_crumb'  => 'Work Order Management',
    'current_crumb' => 'Scheduled Maintenances',
    'active_nav'    => 'scheduled_maintenances',
    'extra_styles'  => [module_asset_url('work_order_management/scheduled_maintenances/scheduled_maintenances_view.css')],
]);

$prof = (string) (current_user()['profile_name'] ?? '');
if (!can('scheduled_maintenances', 'view', 'all') || !in_array($prof, ['Administrator', 'Dispatcher'], true)) {
    render_access_denied_page('Only Administrator and Dispatcher profiles can access Scheduled Maintenances.');
}

$plan = org_query(
    "SELECT sm.*, c.name AS company_name
     FROM scheduled_maintenances sm
     LEFT JOIN companies c ON c.company_id = sm.company_id AND c.org_id = sm.org_id
     WHERE sm.plan_id = :id AND sm.org_id = :org_id LIMIT 1",
    [':id' => $planId]
)->fetch();

if (!$plan) {
    echo '<div class="fsm-card p-5 text-center my-4"><h5>Plan not found</h5><a href="' . e(url_for('work_order_management/scheduled_maintenances/scheduled_maintenances.php')) . '" class="btn fsm-btn-primary mt-2">Back</a></div>';
    render_app_end();
    exit;
}

$jobs = org_query(
    'SELECT j.*, w.work_order_no, w.status AS wo_status
     FROM scheduled_maintenance_jobs j
     LEFT JOIN work_orders w ON w.work_order_id = j.work_order_id AND w.org_id = j.org_id
     WHERE j.plan_id = :pid AND j.org_id = :org_id
     ORDER BY j.scheduled_date DESC, j.job_id DESC',
    [':pid' => $planId]
)->fetchAll();

// Compute upcoming 5 projected dates when Active
$upcoming = [];
if ($plan['status'] === 'Active' && !empty($plan['next_run_date'])) {
    $d = (string) $plan['next_run_date'];
    for ($i = 0; $i < 5; $i++) {
        if (!empty($plan['end_date']) && $d > (string) $plan['end_date']) {
            break;
        }
        if (!empty($plan['max_batches']) && ((int) $plan['batches_generated'] + $i) >= (int) $plan['max_batches']) {
            break;
        }
        $upcoming[] = $d;
        $d = sm_compute_next_date($d, (string) $plan['frequency'], (int) $plan['interval_count']);
    }
}

$canEdit   = can('scheduled_maintenances', 'edit', 'all');
$canDelete = can('scheduled_maintenances', 'delete', 'all');

require __DIR__ . '/scheduled_maintenances_view.html';

render_app_end([module_asset_url('work_order_management/scheduled_maintenances/scheduled_maintenances_view.js')]);
