<?php
// Work Order Management > Scheduled Maintenances controller, due-job generator, and JSON endpoints.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';
require_once __DIR__ . '/../../includes/lookup_adapters.php';
require_once __DIR__ . '/../../includes/work_order_api.php';

function sm_compute_next_date(string $currentDate, string $freq, int $interval): string
{
    $dt = new DateTimeImmutable($currentDate);
    $interval = max(1, $interval);
    return match ($freq) {
        'Daily'   => $dt->modify("+{$interval} days")->format('Y-m-d'),
        'Weekly'  => $dt->modify("+{$interval} weeks")->format('Y-m-d'),
        'Yearly'  => $dt->modify("+{$interval} years")->format('Y-m-d'),
        default   => $dt->modify("+{$interval} months")->format('Y-m-d'),
    };
}

/**
 * Generates due Work Orders for all Active Scheduled Maintenance plans in an organization.
 * Idempotent: never creates duplicate jobs for the same (org_id, plan_id, scheduled_date).
 */
function generate_due_maintenance_jobs(int $orgId): array
{
    $today = date('Y-m-d');
    $pdo = db();
    $plans = org_query(
        "SELECT * FROM scheduled_maintenances
         WHERE org_id = :org_id AND status = 'Active' AND next_run_date IS NOT NULL AND next_run_date <= :today",
        [':today' => $today]
    )->fetchAll();

    $createdCount = 0;
    $results = [];

    foreach ($plans as $plan) {
        $planId = (int) $plan['plan_id'];
        $dueDate = (string) $plan['next_run_date'];

        // Check if already generated for this date
        $exists = $pdo->prepare('SELECT job_id FROM scheduled_maintenance_jobs WHERE org_id = ? AND plan_id = ? AND scheduled_date = ? LIMIT 1');
        $exists->execute([$orgId, $planId, $dueDate]);
        if ($exists->fetch()) {
            continue;
        }

        $lines = json_decode((string) ($plan['wo_lines_json'] ?? '[]'), true);
        $woId = create_work_order_from($orgId, 'maintenance', $planId, [
            'summary'    => $plan['wo_summary'] ?: $plan['name'],
            'type'       => $plan['wo_type'] ?: 'Scheduled Maintenance',
            'priority'   => $plan['wo_priority'] ?: null,
            'due_date'   => $dueDate,
            'company_id' => $plan['company_id'],
            'contact_id' => $plan['contact_id'],
            'asset_id'   => $plan['asset_id'],
            'lines'      => is_array($lines) ? $lines : [],
            'owner_id'   => $plan['owner_id'],
        ]);

        // Teammate appointments API is not present yet -> record appointment_status = 'pending'
        $apptStatus = function_exists('create_service_appointment_from_wo') ? 'created' : 'pending';
        $note = $apptStatus === 'pending'
            ? 'Work Order generated; appointment pending (Appointments module owned by teammate)'
            : 'Work Order and Appointment generated';

        $pdo->prepare(
            'INSERT INTO scheduled_maintenance_jobs (org_id, plan_id, scheduled_date, work_order_id, appointment_status, status, notes, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, NOW())'
        )->execute([$orgId, $planId, $dueDate, $woId, $apptStatus, 'Generated', $note]);

        $newBatches = (int) $plan['batches_generated'] + 1;
        $nextDate = sm_compute_next_date($dueDate, (string) $plan['frequency'], (int) $plan['interval_count']);
        $newStatus = 'Active';
        if (!empty($plan['max_batches']) && $newBatches >= (int) $plan['max_batches']) {
            $newStatus = 'Completed';
            $nextDate = null;
        } elseif (!empty($plan['end_date']) && $nextDate > (string) $plan['end_date']) {
            $newStatus = 'Completed';
            $nextDate = null;
        }

        $pdo->prepare('UPDATE scheduled_maintenances SET batches_generated = ?, next_run_date = ?, status = ?, modified_time = NOW() WHERE plan_id = ? AND org_id = ?')
            ->execute([$newBatches, $nextDate, $newStatus, $planId, $orgId]);

        $createdCount++;
        $results[] = ['plan_id' => $planId, 'work_order_id' => $woId, 'scheduled_date' => $dueDate, 'appointment_status' => $apptStatus];
    }

    return ['generated' => $createdCount, 'jobs' => $results];
}

function sm_require_admin_or_dispatcher(): void
{
    $prof = (string) (current_user()['profile_name'] ?? '');
    if (!in_array($prof, ['Administrator', 'Dispatcher'], true) && !can('scheduled_maintenances', 'view', 'all')) {
        json_response(false, 'Scheduled Maintenances is restricted to Administrator and Dispatcher.', [], 403);
    }
}

function sm_handle_list(): never
{
    require_perm_ajax('scheduled_maintenances', 'view', 'all');
    sm_require_admin_or_dispatcher();

    $fStatus = trim((string) ($_GET['status'] ?? ''));
    $fFreq   = trim((string) ($_GET['frequency'] ?? ''));
    $search  = trim((string) ($_GET['search'] ?? ''));

    $where = ['sm.org_id = :org_id'];
    $params = [];
    if ($fStatus !== '') {
        $where[] = 'sm.status = :st';
        $params[':st'] = $fStatus;
    }
    if ($fFreq !== '') {
        $where[] = 'sm.frequency = :fr';
        $params[':fr'] = $fFreq;
    }
    if ($search !== '') {
        $where[] = '(sm.name LIKE :s1 OR sm.plan_no LIKE :s2)';
        $like = '%' . $search . '%';
        $params[':s1'] = $like;
        $params[':s2'] = $like;
    }

    $rows = org_query(
        "SELECT sm.*, c.name AS company_name,
                TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS created_by_name
         FROM scheduled_maintenances sm
         LEFT JOIN companies c ON c.company_id = sm.company_id AND c.org_id = sm.org_id
         LEFT JOIN users cb ON cb.user_id = sm.created_by AND cb.org_id = sm.org_id
         WHERE " . implode(' AND ', $where) . "
         ORDER BY sm.plan_id DESC",
        $params
    )->fetchAll();

    foreach ($rows as &$r) {
        $r['created_time_fmt'] = format_fsm_dt($r['created_time']);
        $r['created_by_name']  = $r['created_by_name'] ?: current_user()['full_name'];
    }

    json_response(true, 'OK', ['plans' => $rows]);
}

function sm_handle_save(): never
{
    require_post_csrf();
    require_perm_ajax('scheduled_maintenances', 'create', 'all');
    sm_require_admin_or_dispatcher();

    $orgId     = active_org_id();
    $actorId   = (int) current_user()['user_id'];
    $name      = trim((string) ($_POST['name'] ?? ''));
    $desc      = trim((string) ($_POST['description'] ?? '')) ?: null;
    $freq      = trim((string) ($_POST['frequency'] ?? 'Monthly'));
    if (!in_array($freq, ['Daily', 'Weekly', 'Monthly', 'Yearly'], true)) {
        $freq = 'Monthly';
    }
    $interval  = max(1, (int) ($_POST['interval_count'] ?? 1));
    $startDate = trim((string) ($_POST['start_date'] ?? date('Y-m-d')));
    $endDate   = trim((string) ($_POST['end_date'] ?? '')) ?: null;
    $maxBatch  = ((int) ($_POST['max_batches'] ?? 0)) ?: null;
    $compId    = ((int) ($_POST['company_id'] ?? 0)) ?: null;
    $contactId = ((int) ($_POST['contact_id'] ?? 0)) ?: null;
    $assetId   = ((int) ($_POST['asset_id'] ?? 0)) ?: null;
    $woSummary = trim((string) ($_POST['wo_summary'] ?? '')) ?: $name;
    $woPrio    = trim((string) ($_POST['wo_priority'] ?? '')) ?: null;
    $itemId    = ((int) ($_POST['item_id'] ?? 0)) ?: null;
    $apptNote  = trim((string) ($_POST['appt_duration'] ?? '60'));

    if ($name === '' || $startDate === '') {
        json_response(false, 'Plan Name and Start Date are required.', [], 422);
    }

    $linesJson = $itemId ? json_encode([['item_id' => $itemId, 'qty' => 1]]) : '[]';
    $apptJson  = json_encode(['duration_minutes' => max(15, (int) $apptNote)]);

    $seq = (int) org_query('SELECT COALESCE(MAX(plan_seq), 0) + 1 FROM scheduled_maintenances WHERE org_id = :org_id')->fetchColumn();
    $planNo = 'SM-' . $seq;

    db()->prepare(
        'INSERT INTO scheduled_maintenances
         (org_id, plan_seq, plan_no, name, description, status, frequency, interval_count, start_date, end_date, max_batches,
          next_run_date, company_id, contact_id, asset_id, wo_summary, wo_type, wo_priority, wo_lines_json, appt_template_json, owner_id, created_by, created_time)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())'
    )->execute([
        $orgId, $seq, $planNo, $name, $desc, 'Active', $freq, $interval, $startDate, $endDate, $maxBatch,
        $startDate, $compId, $contactId, $assetId, $woSummary, 'Scheduled Maintenance', $woPrio, $linesJson, $apptJson, $actorId, $actorId,
    ]);

    json_response(true, 'Scheduled Maintenance plan created.', ['id' => (int) db()->lastInsertId()]);
}

function sm_handle_run_now(): never
{
    require_post_csrf();
    require_perm_ajax('scheduled_maintenances', 'edit', 'all');
    sm_require_admin_or_dispatcher();

    $res = generate_due_maintenance_jobs(active_org_id());
    json_response(true, 'Generated ' . $res['generated'] . ' due maintenance Work Order(s).', $res);
}

function sm_handle_delete(): never
{
    require_post_csrf();
    require_perm_ajax('scheduled_maintenances', 'delete', 'all');
    sm_require_admin_or_dispatcher();

    $id = (int) ($_POST['plan_id'] ?? 0);
    org_query('DELETE FROM scheduled_maintenances WHERE plan_id = :id AND org_id = :org_id', [':id' => $id]);
    json_response(true, 'Scheduled Maintenance deleted.');
}

$action = trim((string) ($_REQUEST['action'] ?? ''));
if ($action !== '' && basename((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === 'scheduled_maintenances.php') {
    switch ($action) {
        case 'list':
            sm_handle_list();
        case 'save':
            sm_handle_save();
        case 'run_now':
            sm_handle_run_now();
        case 'delete':
            sm_handle_delete();
        default:
            json_response(false, 'Unknown action.', [], 400);
    }
}

if (PHP_SAPI === 'cli' || basename((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) !== 'scheduled_maintenances.php') {
    return;
}

$isSetupMode = !empty($_GET['setup']);
render_app_start([
    'title'         => 'Scheduled Maintenances | Zoho FSM',
    'parent_crumb'  => $isSetupMode ? 'Maintenance Plans' : 'Work Order Management',
    'current_crumb' => 'Scheduled Maintenances',
    'active_nav'    => 'scheduled_maintenances',
    'is_setup'      => $isSetupMode,
    'setup_active'  => 'scheduled_maintenances_setup',
    'extra_styles'  => [module_asset_url('work_order_management/scheduled_maintenances/scheduled_maintenances.css')],
]);

$prof = (string) (current_user()['profile_name'] ?? '');
if (!can('scheduled_maintenances', 'view', 'all') || !in_array($prof, ['Administrator', 'Dispatcher'], true)) {
    render_access_denied_page('Only Administrator and Dispatcher profiles can access Scheduled Maintenances.');
}

$orgId     = active_org_id();
$canCreate = can('scheduled_maintenances', 'create', 'all');
$canEdit   = can('scheduled_maintenances', 'edit', 'all');
$canDelete = can('scheduled_maintenances', 'delete', 'all');
$companies = org_query('SELECT company_id, name FROM companies WHERE org_id = :org_id ORDER BY name ASC')->fetchAll();
$contacts  = lookup_contacts($orgId);
$assets    = lookup_assets($orgId);
$items     = lookup_services_parts($orgId);
$totalSM   = (int) org_query('SELECT COUNT(*) FROM scheduled_maintenances WHERE org_id = :org_id')->fetchColumn();

require __DIR__ . '/scheduled_maintenances.html';

render_app_end([module_asset_url('work_order_management/scheduled_maintenances/scheduled_maintenances.js')]);
