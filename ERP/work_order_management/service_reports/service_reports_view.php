<?php
// Work Order Management > Service Reports detail, printable preview, and Send/Status controller.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';
require_once __DIR__ . '/../../includes/lookup_adapters.php';

function sr_view_handle_mark_status(): never
{
    require_post_csrf();
    $orgId  = active_org_id();
    $repId  = (int) ($_POST['report_id'] ?? 0);
    $action = trim((string) ($_POST['status_action'] ?? ''));

    $rep = org_query('SELECT * FROM service_reports WHERE report_id = :id AND org_id = :org_id LIMIT 1', [':id' => $repId])->fetch();
    if (!$rep) {
        json_response(false, 'Service Report not found.', [], 404);
    }

    $actorId = (int) current_user()['user_id'];
    if ($action === 'send') {
        if (!can('service_reports', 'send', 'all') && !(can('service_reports', 'send', 'own') && (int) $rep['owner_id'] === $actorId)) {
            json_response(false, 'Permission denied to send this report.', [], 403);
        }
        org_query("UPDATE service_reports SET status = 'Sent', sent_at = NOW(), modified_time = NOW() WHERE report_id = :id AND org_id = :org_id", [':id' => $repId]);
        db()->prepare('INSERT INTO service_report_timeline (org_id, report_id, event_type, description, actor_id, actor_name, created_at) VALUES (?, ?, ?, ?, ?, ?, NOW())')
            ->execute([$orgId, $repId, 'sent', 'Service Report marked as Sent (simulated, no email dispatched)', $actorId, current_user()['full_name']]);
        json_response(true, 'Service Report marked as Sent (no email dispatched).');
    } elseif ($action === 'final') {
        require_perm_ajax('service_reports', 'edit', 'all');
        org_query("UPDATE service_reports SET status = 'Final', modified_time = NOW() WHERE report_id = :id AND org_id = :org_id", [':id' => $repId]);
        db()->prepare('INSERT INTO service_report_timeline (org_id, report_id, event_type, description, actor_id, actor_name, created_at) VALUES (?, ?, ?, ?, ?, ?, NOW())')
            ->execute([$orgId, $repId, 'finalized', 'Service Report finalized', $actorId, current_user()['full_name']]);
        json_response(true, 'Service Report marked as Final.');
    }

    json_response(false, 'Invalid action.', [], 422);
}

$action = trim((string) ($_REQUEST['action'] ?? ''));
if ($action === 'mark_status') {
    sr_view_handle_mark_status();
}

$repId = (int) ($_GET['id'] ?? 0);
if ($repId <= 0) {
    header('Location: ' . url_for('work_order_management/service_reports/service_reports.php'));
    exit;
}

render_app_start([
    'title'         => 'Service Report Details | Zoho FSM',
    'parent_crumb'  => 'Work Order Management',
    'current_crumb' => 'Service Reports',
    'active_nav'    => 'service_reports',
    'extra_styles'  => [module_asset_url('work_order_management/service_reports/service_reports_view.css')],
]);

if (!can('service_reports', 'view', 'own')) {
    render_access_denied_page();
}

$orgId = active_org_id();
$rep = org_query(
    "SELECT sr.*, w.work_order_no, w.summary AS wo_summary, w.sub_total, w.tax_total, w.grand_total,
            c.name AS company_name, TRIM(CONCAT(COALESCE(ow.first_name,''), ' ', COALESCE(ow.last_name,''))) AS owner_name
     FROM service_reports sr
     INNER JOIN work_orders w ON w.work_order_id = sr.work_order_id AND w.org_id = sr.org_id
     LEFT JOIN companies c ON c.company_id = w.company_id AND c.org_id = w.org_id
     LEFT JOIN users ow ON ow.user_id = sr.owner_id AND ow.org_id = sr.org_id
     WHERE sr.report_id = :id AND sr.org_id = :org_id LIMIT 1",
    [':id' => $repId]
)->fetch();

if (!$rep) {
    echo '<div class="fsm-card p-5 text-center my-4"><h5>Service Report not found</h5><a href="' . e(url_for('work_order_management/service_reports/service_reports.php')) . '" class="btn fsm-btn-primary mt-2">Back</a></div>';
    render_app_end();
    exit;
}

$actorId = (int) current_user()['user_id'];
if (!can('service_reports', 'view', 'all') && (int) $rep['owner_id'] !== $actorId) {
    render_access_denied_page('You only have permission to view your own service reports.');
}

$fpMap     = field_permissions_map('Service Reports', 'service_reports');
$canEdit   = can('service_reports', 'edit', 'all');
$canDelete = can('service_reports', 'delete', 'all');
$canSend   = can('service_reports', 'send', 'all') || (can('service_reports', 'send', 'own') && (int) $rep['owner_id'] === $actorId);

$lines     = org_query('SELECT * FROM work_order_lines WHERE work_order_id = :woid AND org_id = :org_id ORDER BY line_id ASC', [':woid' => (int) $rep['work_order_id']])->fetchAll();
$timeline  = org_query('SELECT * FROM service_report_timeline WHERE report_id = :rid AND org_id = :org_id ORDER BY created_at DESC', [':rid' => $repId])->fetchAll();
$apptNo    = '-';
foreach (lookup_appointments($orgId) as $ap) {
    if ((int) $ap['appointment_id'] === (int) ($rep['appointment_id'] ?? 0)) {
        $apptNo = $ap['appointment_no'];
        break;
    }
}

require __DIR__ . '/service_reports_view.html';

render_app_end([module_asset_url('work_order_management/service_reports/service_reports_view.js')]);
