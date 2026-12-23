<?php
// Work Order Management > Service Reports controller and JSON action endpoints.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';
require_once __DIR__ . '/../../includes/lookup_adapters.php';

function sr_handle_list(): never
{
    require_perm_ajax('service_reports', 'view', 'own');

    $orgId   = active_org_id();
    $userId  = (int) current_user()['user_id'];
    $search  = trim((string) ($_GET['search'] ?? ''));
    $fStatus = trim((string) ($_GET['status'] ?? ''));

    $where  = ['sr.org_id = :org_id'];
    $params = [];

    if (!can('service_reports', 'view', 'all')) {
        $where[] = 'sr.owner_id = :uid';
        $params[':uid'] = $userId;
    }
    if ($fStatus !== '') {
        $where[] = 'sr.status = :st';
        $params[':st'] = $fStatus;
    }
    if ($search !== '') {
        $where[] = '(sr.report_no LIKE :s1 OR sr.problem_statement LIKE :s2 OR w.work_order_no LIKE :s3)';
        $like = '%' . $search . '%';
        $params[':s1'] = $like;
        $params[':s2'] = $like;
        $params[':s3'] = $like;
    }

    $sql = "SELECT sr.*, w.work_order_no, c.name AS company_name,
                   TRIM(CONCAT(COALESCE(ow.first_name,''), ' ', COALESCE(ow.last_name,''))) AS owner_name
            FROM service_reports sr
            INNER JOIN work_orders w ON w.work_order_id = sr.work_order_id AND w.org_id = sr.org_id
            LEFT JOIN companies c ON c.company_id = w.company_id AND c.org_id = w.org_id
            LEFT JOIN users ow ON ow.user_id = sr.owner_id AND ow.org_id = sr.org_id
            WHERE " . implode(' AND ', $where) . "
            ORDER BY sr.report_id DESC";

    $rows = org_query($sql, $params)->fetchAll();
    $apptsById = [];
    foreach (lookup_appointments($orgId) as $ap) {
        $apptsById[(int) $ap['appointment_id']] = $ap['appointment_no'];
    }

    $fpMap = field_permissions_map('Service Reports', 'service_reports');
    foreach ($rows as &$r) {
        $r['appointment_no']   = $apptsById[(int) ($r['appointment_id'] ?? 0)] ?? '-';
        $r['created_time_fmt'] = format_fsm_dt($r['created_time']);
        if (field_is_hidden($fpMap, 'problem_statement')) {
            $r['problem_statement'] = '';
        }
        if (field_is_hidden($fpMap, 'customer_rating')) {
            $r['rating'] = null;
        }
    }

    json_response(true, 'OK', ['reports' => $rows]);
}

function sr_handle_save(): never
{
    require_post_csrf();
    $id = (int) ($_POST['report_id'] ?? 0);
    if ($id > 0) {
        require_perm_ajax('service_reports', 'edit', 'all');
    } else {
        require_perm_ajax('service_reports', 'create', 'own');
    }

    $orgId   = active_org_id();
    $actorId = (int) current_user()['user_id'];
    $fpMap   = field_permissions_map('Service Reports', 'service_reports');

    $existing = $id > 0 ? org_query('SELECT * FROM service_reports WHERE report_id = :id AND org_id = :org_id LIMIT 1', [':id' => $id])->fetch() : null;
    if ($id > 0 && !$existing) {
        json_response(false, 'Service Report not found.', [], 404);
    }

    $g = function (string $field, $posted, $default = null) use ($fpMap, $existing) {
        if (field_is_hidden($fpMap, $field) || field_is_readonly($fpMap, $field)) {
            return $existing ? ($existing[$field] ?? $default) : $default;
        }
        return $posted;
    };

    $woId = (int) ($_POST['work_order_id'] ?? ($existing['work_order_id'] ?? 0));
    if ($woId <= 0 || !org_query('SELECT 1 FROM work_orders WHERE work_order_id = :id AND org_id = :org_id LIMIT 1', [':id' => $woId])->fetch()) {
        json_response(false, 'Please select a valid Work Order.', [], 422);
    }

    $apptId  = ((int) ($_POST['appointment_id'] ?? 0)) ?: null;
    $prob    = $g('problem_statement', trim((string) ($_POST['problem_statement'] ?? '')) ?: null, null);
    $summary = $g('service_summary', trim((string) ($_POST['service_summary'] ?? '')) ?: null, null);
    $endTime = $g('end_time', trim((string) ($_POST['end_time'] ?? '')) ?: null, null);
    $endDt   = $endTime ? date('Y-m-d H:i:s', strtotime($endTime)) : null;
    $fb      = $g('customer_feedback', trim((string) ($_POST['customer_feedback'] ?? '')) ?: null, null);
    $rating  = $g('customer_rating', isset($_POST['rating']) && $_POST['rating'] !== '' ? min(5, max(0, (int) $_POST['rating'])) : null, null);
    $techSig = trim((string) ($_POST['technician_signature'] ?? '')) ?: null;
    $custSig = trim((string) ($_POST['customer_signature'] ?? '')) ?: null;
    $status  = ($_POST['status'] ?? 'Draft') === 'Final' ? 'Final' : 'Draft';

    if ($id > 0) {
        org_query(
            'UPDATE service_reports SET work_order_id=:wo, appointment_id=:ap, problem_statement=:ps, service_summary=:ss,
             end_time=:et, rating=:rt, customer_feedback=:cf, technician_signature=:ts, customer_signature=:cs, status=:st,
             modified_by=:mb, modified_time=NOW()
             WHERE report_id=:id AND org_id=:org_id',
            [
                ':wo' => $woId, ':ap' => $apptId, ':ps' => $prob, ':ss' => $summary, ':et' => $endDt,
                ':rt' => $rating, ':cf' => $fb,
                ':ts' => $techSig ?: $existing['technician_signature'],
                ':cs' => $custSig ?: $existing['customer_signature'],
                ':st' => $status, ':mb' => $actorId, ':id' => $id,
            ]
        );
        db()->prepare('INSERT INTO service_report_timeline (org_id, report_id, event_type, description, actor_id, actor_name, created_at) VALUES (?, ?, ?, ?, ?, ?, NOW())')
            ->execute([$orgId, $id, 'updated', 'Service Report updated (' . $status . ')', $actorId, current_user()['full_name']]);
        json_response(true, 'Service Report updated.', ['id' => $id]);
    }

    $seq = (int) org_query('SELECT COALESCE(MAX(report_seq), 0) + 1 FROM service_reports WHERE org_id = :org_id')->fetchColumn();
    $repNo = 'REP-' . $seq;

    db()->prepare(
        'INSERT INTO service_reports (org_id, report_seq, report_no, work_order_id, appointment_id, problem_statement, service_summary, end_time, rating, customer_feedback, technician_signature, customer_signature, status, owner_id, created_by, created_time)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())'
    )->execute([
        $orgId, $seq, $repNo, $woId, $apptId, $prob, $summary, $endDt, $rating, $fb, $techSig, $custSig, $status, $actorId, $actorId,
    ]);
    $newId = (int) db()->lastInsertId();
    db()->prepare('INSERT INTO service_report_timeline (org_id, report_id, event_type, description, actor_id, actor_name, created_at) VALUES (?, ?, ?, ?, ?, ?, NOW())')
        ->execute([$orgId, $newId, 'created', "Service Report {$repNo} created ({$status})", $actorId, current_user()['full_name']]);

    json_response(true, 'Service Report created.', ['id' => $newId]);
}

function sr_handle_delete(): never
{
    require_post_csrf();
    require_perm_ajax('service_reports', 'delete', 'all');

    $id = (int) ($_POST['report_id'] ?? 0);
    org_query('DELETE FROM service_reports WHERE report_id = :id AND org_id = :org_id', [':id' => $id]);
    json_response(true, 'Service Report deleted.');
}

$action = trim((string) ($_REQUEST['action'] ?? ''));
if ($action !== '') {
    switch ($action) {
        case 'list':
            sr_handle_list();
        case 'save':
            sr_handle_save();
        case 'delete':
            sr_handle_delete();
        default:
            json_response(false, 'Unknown action.', [], 400);
    }
}

render_app_start([
    'title'         => 'Work Order Management - Service Reports | Zoho FSM',
    'parent_crumb'  => 'Work Order Management',
    'current_crumb' => 'Service Reports',
    'active_nav'    => 'service_reports',
    'extra_styles'  => [module_asset_url('work_order_management/service_reports/service_reports.css')],
]);

if (!can('service_reports', 'view', 'own')) {
    render_access_denied_page();
}

$orgId        = active_org_id();
$canCreate    = can('service_reports', 'create', 'own');
$canEdit      = can('service_reports', 'edit', 'all');
$canDelete    = can('service_reports', 'delete', 'all');
$isAdmin      = (current_user()['profile_name'] ?? '') === 'Administrator';
$fpMap        = field_permissions_map('Service Reports', 'service_reports');
$workOrders   = org_query('SELECT work_order_id, work_order_no, summary FROM work_orders WHERE org_id = :org_id ORDER BY work_order_id DESC')->fetchAll();
$appts        = lookup_appointments($orgId);
$totalReports = (int) org_query('SELECT COUNT(*) FROM service_reports WHERE org_id = :org_id')->fetchColumn();

require __DIR__ . '/service_reports.html';

render_app_end([module_asset_url('work_order_management/service_reports/service_reports.js')]);
