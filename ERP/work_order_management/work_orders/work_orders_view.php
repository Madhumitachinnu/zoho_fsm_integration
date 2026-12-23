<?php
// Work Order Management > Work Orders detail page controller and JSON endpoints.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';
require_once __DIR__ . '/../../includes/lookup_adapters.php';
require_once __DIR__ . '/../../includes/work_order_api.php';

function wo_view_handle_status(): never
{
    require_post_csrf();
    require_perm_ajax('work_orders', 'edit', 'own');

    $orgId  = active_org_id();
    $woId   = (int) ($_POST['work_order_id'] ?? 0);
    $status = trim((string) ($_POST['status'] ?? ''));
    $reason = trim((string) ($_POST['reason'] ?? ''));

    $row = org_query('SELECT owner_id FROM work_orders WHERE work_order_id = :id AND org_id = :org_id LIMIT 1', [':id' => $woId])->fetch();
    if (!$row) {
        json_response(false, 'Work Order not found.', [], 404);
    }
    if (!can('work_orders', 'edit', 'all') && (int) $row['owner_id'] !== (int) current_user()['user_id']) {
        json_response(false, 'You can only update work orders you own.', [], 403);
    }

    if (in_array($status, ['Completed', 'Closed'], true)) {
        $profName = (string) (current_user()['profile_name'] ?? '');
        if (!in_array($profName, ['Administrator', 'Dispatcher'], true) && !can('work_orders', 'delete', 'all')) {
            json_response(false, 'Only Administrator or Dispatcher can mark a Work Order Completed or Closed.', [], 403);
        }
    }
    if ($status === 'Terminated' && $reason === '') {
        json_response(false, 'Termination reason is required.', [], 422);
    }

    try {
        mark_work_order_status($orgId, $woId, $status, $reason);
        json_response(true, 'Status updated to ' . $status);
    } catch (Throwable $e) {
        json_response(false, $e->getMessage(), [], 422);
    }
}

function wo_view_handle_billing_status(): never
{
    require_post_csrf();
    require_perm_ajax('work_orders', 'view', 'own');

    $orgId = active_org_id();
    $woId  = (int) ($_POST['work_order_id'] ?? 0);
    $bStat = trim((string) ($_POST['billing_status'] ?? ''));
    if (!in_array($bStat, ['Non-Billable', 'Void'], true)) {
        json_response(false, 'Invalid billing status.', [], 422);
    }

    $permAct = $bStat === 'Non-Billable' ? 'non_billable' : 'void';
    if (!can('work_orders', $permAct, 'own') && !can('work_orders', 'edit', 'own')) {
        json_response(false, 'Permission denied.', [], 403);
    }

    org_query('UPDATE work_orders SET billing_status = :bs, modified_time = NOW() WHERE work_order_id = :id AND org_id = :org_id', [
        ':bs' => $bStat, ':id' => $woId,
    ]);
    $actor = current_user();
    db()->prepare('INSERT INTO work_order_timeline (org_id, work_order_id, event_type, description, actor_id, actor_name, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())')
        ->execute([$orgId, $woId, 'billing_status', 'Billing status marked as ' . $bStat, (int) $actor['user_id'], $actor['full_name'], (int) $actor['user_id']]);

    json_response(true, 'Marked as ' . $bStat);
}

function wo_view_handle_save_note(): never
{
    require_post_csrf();
    require_perm_ajax('work_orders', 'edit', 'own');

    $orgId   = active_org_id();
    $woId    = (int) ($_POST['work_order_id'] ?? 0);
    $title   = trim((string) ($_POST['title'] ?? ''));
    $content = trim((string) ($_POST['content'] ?? ''));
    if ($content === '') {
        json_response(false, 'Note content is required.', [], 422);
    }

    db()->prepare('INSERT INTO work_order_notes (org_id, work_order_id, title, content, created_by, created_at) VALUES (?, ?, ?, ?, ?, NOW())')
        ->execute([$orgId, $woId, $title ?: null, $content, (int) current_user()['user_id']]);
    db()->prepare('INSERT INTO work_order_timeline (org_id, work_order_id, event_type, description, actor_id, actor_name, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())')
        ->execute([$orgId, $woId, 'note_added', 'Note added', (int) current_user()['user_id'], current_user()['full_name'], (int) current_user()['user_id']]);

    json_response(true, 'Note added.');
}

function wo_view_handle_delete_note(): never
{
    require_post_csrf();
    require_perm_ajax('work_orders', 'edit', 'own');
    $woId   = (int) ($_POST['work_order_id'] ?? 0);
    $noteId = (int) ($_POST['note_id'] ?? 0);
    org_query('DELETE FROM work_order_notes WHERE note_id = :nid AND work_order_id = :woid AND org_id = :org_id', [':nid' => $noteId, ':woid' => $woId]);
    json_response(true, 'Note deleted.');
}

$action = trim((string) ($_REQUEST['action'] ?? ''));
if ($action !== '') {
    switch ($action) {
        case 'set_status':
            wo_view_handle_status();
        case 'set_billing_status':
            wo_view_handle_billing_status();
        case 'save_note':
            wo_view_handle_save_note();
        case 'delete_note':
            wo_view_handle_delete_note();
        default:
            json_response(false, 'Unknown action.', [], 400);
    }
}

$woId = (int) ($_GET['id'] ?? 0);
if ($woId <= 0) {
    header('Location: ' . url_for('work_order_management/work_orders/work_orders.php'));
    exit;
}

render_app_start([
    'title'         => 'Work Order Details | Zoho FSM',
    'parent_crumb'  => 'Work Order Management',
    'current_crumb' => 'Work Orders',
    'active_nav'    => 'work_orders',
    'extra_styles'  => [module_asset_url('work_order_management/work_orders/work_orders_view.css')],
]);

if (!can('work_orders', 'view', 'own')) {
    render_access_denied_page();
}

$orgId = active_org_id();
$wo = org_query(
    "SELECT w.*, c.name AS company_name, t.name AS territory_name,
            TRIM(CONCAT(COALESCE(ow.first_name,''), ' ', COALESCE(ow.last_name,''))) AS owner_name
     FROM work_orders w
     LEFT JOIN companies c ON c.company_id = w.company_id AND c.org_id = w.org_id
     LEFT JOIN territories t ON t.territory_id = w.territory_id AND t.org_id = w.org_id
     LEFT JOIN users ow ON ow.user_id = w.owner_id AND ow.org_id = w.org_id
     WHERE w.work_order_id = :id AND w.org_id = :org_id LIMIT 1",
    [':id' => $woId]
)->fetch();

if (!$wo) {
    echo '<div class="fsm-card p-5 text-center my-4"><h5>Work Order not found</h5><a href="' . e(url_for('work_order_management/work_orders/work_orders.php')) . '" class="btn fsm-btn-primary mt-2">Back to Work Orders</a></div>';
    render_app_end();
    exit;
}

if (!can('work_orders', 'view', 'all') && (int) $wo['owner_id'] !== (int) current_user()['user_id']) {
    render_access_denied_page('You only have permission to view work orders you own.');
}

$fpMap = field_permissions_map('Work Orders', 'work_orders');
$canEdit = can('work_orders', 'edit', 'all') || (can('work_orders', 'edit', 'own') && (int) $wo['owner_id'] === (int) current_user()['user_id']);
$canCompleteClose = in_array((string) (current_user()['profile_name'] ?? ''), ['Administrator', 'Dispatcher'], true) || can('work_orders', 'delete', 'all');

$contactName = '-';
foreach (lookup_contacts($orgId) as $ct) {
    if ((int) $ct['contact_id'] === (int) ($wo['contact_id'] ?? 0)) {
        $contactName = $ct['full_name'];
        break;
    }
}
$assetName = '-';
foreach (lookup_assets($orgId) as $as) {
    if ((int) $as['asset_id'] === (int) ($wo['asset_id'] ?? 0)) {
        $assetName = $as['name'];
        break;
    }
}

$lines    = org_query('SELECT * FROM work_order_lines WHERE work_order_id = :id AND org_id = :org_id ORDER BY line_id ASC', [':id' => $woId])->fetchAll();
$woSkills = org_query('SELECT s.name FROM work_order_skills ws INNER JOIN skills s ON s.skill_id = ws.skill_id AND s.org_id = ws.org_id WHERE ws.work_order_id = :id AND ws.org_id = :org_id', [':id' => $woId])->fetchAll(PDO::FETCH_COLUMN);
$notes    = org_query("SELECT n.*, TRIM(CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,''))) AS author_name FROM work_order_notes n LEFT JOIN users u ON u.user_id = n.created_by AND u.org_id = n.org_id WHERE n.work_order_id = :id AND n.org_id = :org_id ORDER BY n.created_at DESC", [':id' => $woId])->fetchAll();
$timeline = org_query('SELECT * FROM work_order_timeline WHERE work_order_id = :id AND org_id = :org_id ORDER BY created_at DESC, timeline_id DESC', [':id' => $woId])->fetchAll();
$appts    = lookup_appointments($orgId, ['work_order_id' => $woId]);
$invoices = lookup_invoices($orgId, ['work_order_id' => $woId]);
$reports  = adapter_table_exists('service_reports')
    ? org_query('SELECT report_id, report_no, status, rating, created_time FROM service_reports WHERE org_id = :org_id AND work_order_id = :id ORDER BY report_id DESC', [':id' => $woId])->fetchAll()
    : [];

require __DIR__ . '/work_orders_view.html';

render_app_end([module_asset_url('work_order_management/work_orders/work_orders_view.js')]);
