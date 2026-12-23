<?php
// Work Order Management > Work Orders controller and JSON action endpoints.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';
require_once __DIR__ . '/../../includes/lookup_adapters.php';
require_once __DIR__ . '/../../includes/work_order_api.php';

function wo_handle_list(): never
{
    require_perm_ajax('work_orders', 'view', 'own');

    $orgId   = active_org_id();
    $userId  = (int) current_user()['user_id'];
    $view    = trim((string) ($_GET['view'] ?? 'all'));
    $search  = trim((string) ($_GET['search'] ?? ''));
    $fNo     = trim((string) ($_GET['f_no'] ?? ''));
    $fStatus = trim((string) ($_GET['f_status'] ?? ''));
    $fComp   = (int) ($_GET['f_company'] ?? 0);
    $page    = max(1, (int) ($_GET['page'] ?? 1));
    $perPage = min(50, max(10, (int) ($_GET['per_page'] ?? 10)));

    $where  = ['w.org_id = :org_id'];
    $params = [];

    if (!can('work_orders', 'view', 'all') || $view === 'my') {
        $where[] = 'w.owner_id = :uid';
        $params[':uid'] = $userId;
    }
    if ($search !== '') {
        $where[] = '(w.work_order_no LIKE :s1 OR w.summary LIKE :s2)';
        $like = '%' . $search . '%';
        $params[':s1'] = $like;
        $params[':s2'] = $like;
    }
    if ($fNo !== '') {
        $where[] = 'w.work_order_no LIKE :fn';
        $params[':fn'] = '%' . $fNo . '%';
    }
    if ($fStatus !== '') {
        $where[] = 'w.status = :fst';
        $params[':fst'] = $fStatus;
    }
    if ($fComp > 0) {
        $where[] = 'w.company_id = :fc';
        $params[':fc'] = $fComp;
    }

    $whereSql = implode(' AND ', $where);
    $total = (int) org_query("SELECT COUNT(*) FROM work_orders w WHERE {$whereSql}", $params)->fetchColumn();
    $totalPages = max(1, (int) ceil($total / $perPage));
    $page = min($page, $totalPages);
    $offset = ($page - 1) * $perPage;

    $sql = "SELECT w.*, w.work_order_id AS id,
                   c.name AS company_name,
                   t.name AS territory_name,
                   TRIM(CONCAT(COALESCE(ow.first_name,''), ' ', COALESCE(ow.last_name,''))) AS owner_name
            FROM work_orders w
            LEFT JOIN companies c ON c.company_id = w.company_id AND c.org_id = w.org_id
            LEFT JOIN territories t ON t.territory_id = w.territory_id AND t.org_id = w.org_id
            LEFT JOIN users ow ON ow.user_id = w.owner_id AND ow.org_id = w.org_id
            WHERE {$whereSql}
            ORDER BY w.work_order_id DESC
            LIMIT {$perPage} OFFSET {$offset}";

    $rows = org_query($sql, $params)->fetchAll();

    $contactsById = [];
    foreach (lookup_contacts($orgId) as $ct) {
        $contactsById[(int) $ct['contact_id']] = $ct['full_name'];
    }
    $assetsById = [];
    foreach (lookup_assets($orgId) as $as) {
        $assetsById[(int) $as['asset_id']] = $as['name'];
    }

    $fpMap = field_permissions_map('Work Orders', 'work_orders');
    foreach ($rows as &$r) {
        $r['contact_name'] = $contactsById[(int) ($r['contact_id'] ?? 0)] ?? '-';
        $r['asset_name'] = $assetsById[(int) ($r['asset_id'] ?? 0)] ?? '-';
        $r['owner_name'] = $r['owner_name'] ?: current_user()['full_name'];
        $r['created_time_fmt'] = format_fsm_dt($r['created_time']);
        foreach (['priority', 'company_id', 'asset_id', 'territory_id', 'email', 'phone', 'mobile'] as $fk) {
            if (field_is_hidden($fpMap, $fk)) {
                $r[$fk] = null;
            }
        }
    }

    json_response(true, 'OK', [
        'work_orders' => $rows,
        'total'       => $total,
        'page'        => $page,
        'per_page'    => $perPage,
        'total_pages' => $totalPages,
    ]);
}

function wo_handle_save(): never
{
    require_post_csrf();
    $id = (int) ($_POST['work_order_id'] ?? 0);
    if ($id > 0) {
        require_perm_ajax('work_orders', 'edit', 'own');
    } else {
        require_perm_ajax('work_orders', 'create', 'own');
    }

    $orgId   = active_org_id();
    $actorId = (int) current_user()['user_id'];
    $fpMap   = field_permissions_map('Work Orders', 'work_orders');

    $existing = null;
    if ($id > 0) {
        $existing = org_query('SELECT * FROM work_orders WHERE work_order_id = :id AND org_id = :org_id LIMIT 1', [':id' => $id])->fetch();
        if (!$existing) {
            json_response(false, 'Work Order not found.', [], 404);
        }
        if (!can('work_orders', 'edit', 'all') && (int) $existing['owner_id'] !== $actorId) {
            json_response(false, 'You can only edit work orders you own.', [], 403);
        }
    }

    $g = function (string $field, $posted, $default = null) use ($fpMap, $existing) {
        if (field_is_hidden($fpMap, $field) || field_is_readonly($fpMap, $field)) {
            return $existing ? ($existing[$field] ?? $default) : $default;
        }
        return $posted;
    };

    $summary = trim((string) ($_POST['summary'] ?? ''));
    if ($id > 0 && (field_is_hidden($fpMap, 'summary') || field_is_readonly($fpMap, 'summary'))) {
        $summary = (string) $existing['summary'];
    }
    $contactId = $g('contact_id', ((int) ($_POST['contact_id'] ?? 0)) ?: null, null);
    if ($summary === '' || !$contactId) {
        json_response(false, 'Summary and Contact are required.', [], 422);
    }

    $type      = $g('type', trim((string) ($_POST['type'] ?? 'Service')) ?: 'Service', 'Service');
    $priority  = $g('priority', trim((string) ($_POST['priority'] ?? '')) ?: null, null);
    $dueDate   = $g('due_date', trim((string) ($_POST['due_date'] ?? '')) ?: null, null);
    $companyId = $g('company_id', ((int) ($_POST['company_id'] ?? 0)) ?: null, null);
    $email     = $g('email', trim((string) ($_POST['email'] ?? '')) ?: null, null);
    $phone     = $g('phone', trim((string) ($_POST['phone'] ?? '')) ?: null, null);
    $mobile    = $g('mobile', trim((string) ($_POST['mobile'] ?? '')) ?: null, null);
    $assetId   = $g('asset_id', ((int) ($_POST['asset_id'] ?? 0)) ?: null, null);
    $svcAddr   = $g('service_address', trim((string) ($_POST['service_address'] ?? '')) ?: null, null);
    $billAddr  = $g('billing_address', trim((string) ($_POST['billing_address'] ?? '')) ?: null, null);
    $terrId    = $g('territory_id', ((int) ($_POST['territory_id'] ?? 0)) ?: null, null);
    $pref1     = $g('preferred_date_1', trim((string) ($_POST['preferred_date_1'] ?? '')) ?: null, null);
    $pref2     = $g('preferred_date_2', trim((string) ($_POST['preferred_date_2'] ?? '')) ?: null, null);
    $prefTime  = $g('preferred_time', trim((string) ($_POST['preferred_time'] ?? '')) ?: null, null);
    $prefNote  = $g('preference_note', trim((string) ($_POST['preference_note'] ?? '')) ?: null, null);
    $desc      = $g('description', trim((string) ($_POST['description'] ?? '')) ?: null, null);

    $priceBookId = ((int) ($_POST['price_book_id'] ?? 0)) ?: null;
    $taxRateId   = ((int) ($_POST['tax_rate_id'] ?? 0)) ?: null;
    $discType    = ((string) ($_POST['discount_type'] ?? 'percent')) === 'flat' ? 'flat' : 'percent';
    $discVal     = (float) ($_POST['discount_value'] ?? 0);
    $adjustment  = (float) ($_POST['adjustment'] ?? 0);
    $linesInput  = json_decode((string) ($_POST['lines_json'] ?? '[]'), true);
    if (!is_array($linesInput)) {
        $linesInput = [];
    }

    $skillsInput = $_POST['skill_ids'] ?? [];
    if (!is_array($skillsInput)) {
        $skillsInput = [];
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        if ($id > 0) {
            $canEditLines = can('work_orders', 'edit_line_items', 'own');
            if ($canEditLines) {
                $pricing = wo_compute_pricing($orgId, $priceBookId, $linesInput, $discType, $discVal, $taxRateId, $adjustment);
            } else {
                $pricing = [
                    'lines' => null,
                    'sub_total' => (float) $existing['sub_total'],
                    'tax_total' => (float) $existing['tax_total'],
                    'grand_total' => (float) $existing['grand_total'],
                ];
            }

            org_query(
                'UPDATE work_orders SET summary=:sm, type=:tp, priority=:pr, due_date=:dd, company_id=:cid, contact_id=:ctid,
                 email=:em, phone=:ph, mobile=:mb, asset_id=:aid, service_address=:sa, billing_address=:ba, territory_id=:tid,
                 preferred_date_1=:p1, preferred_date_2=:p2, preferred_time=:pt, preference_note=:pn, description=:ds,
                 price_book_id=:pb, tax_rate_id=:tr, discount_type=:dt, discount_value=:dv, adjustment=:adj,
                 sub_total=:st, tax_total=:tt, grand_total=:gt, modified_by=:modb, modified_time=NOW()
                 WHERE work_order_id=:id AND org_id=:org_id',
                [
                    ':sm' => $summary, ':tp' => $type, ':pr' => $priority, ':dd' => $dueDate,
                    ':cid' => $companyId, ':ctid' => $contactId, ':em' => $email, ':ph' => $phone, ':mb' => $mobile,
                    ':aid' => $assetId, ':sa' => $svcAddr, ':ba' => $billAddr, ':tid' => $terrId,
                    ':p1' => $pref1, ':p2' => $pref2, ':pt' => $prefTime, ':pn' => $prefNote, ':ds' => $desc,
                    ':pb' => $priceBookId, ':tr' => $taxRateId, ':dt' => $discType, ':dv' => $discVal, ':adj' => $adjustment,
                    ':st' => $pricing['sub_total'], ':tt' => $pricing['tax_total'], ':gt' => $pricing['grand_total'],
                    ':modb' => $actorId, ':id' => $id,
                ]
            );

            if ($canEditLines && is_array($pricing['lines'])) {
                org_query('DELETE FROM work_order_lines WHERE work_order_id = :id AND org_id = :org_id', [':id' => $id]);
                $insL = $pdo->prepare('INSERT INTO work_order_lines (org_id, work_order_id, line_type, item_id, item_name, description, unit, qty, unit_price, line_total) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
                foreach ($pricing['lines'] as $l) {
                    $insL->execute([$orgId, $id, $l['line_type'], $l['item_id'], $l['item_name'], $l['description'], $l['unit'], $l['qty'], $l['unit_price'], $l['line_total']]);
                }
            }

            org_query('DELETE FROM work_order_skills WHERE work_order_id = :id AND org_id = :org_id', [':id' => $id]);
            $insSk = $pdo->prepare('INSERT IGNORE INTO work_order_skills (org_id, work_order_id, skill_id) VALUES (?, ?, ?)');
            foreach ($skillsInput as $skId) {
                if ((int) $skId > 0) {
                    $insSk->execute([$orgId, $id, (int) $skId]);
                }
            }

            $pdo->prepare('INSERT INTO work_order_timeline (org_id, work_order_id, event_type, description, actor_id, actor_name, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())')
                ->execute([$orgId, $id, 'updated', 'Work Order details updated', $actorId, current_user()['full_name'], $actorId]);
            $pdo->commit();
            json_response(true, 'Work Order updated.', ['id' => $id]);
        }

        $newId = create_work_order_from($orgId, '', 0, [
            'summary' => $summary, 'type' => $type, 'priority' => $priority, 'due_date' => $dueDate,
            'company_id' => $companyId, 'contact_id' => $contactId, 'email' => $email, 'phone' => $phone, 'mobile' => $mobile,
            'asset_id' => $assetId, 'service_address' => $svcAddr, 'billing_address' => $billAddr, 'territory_id' => $terrId,
            'preferred_date_1' => $pref1, 'preferred_date_2' => $pref2, 'preferred_time' => $prefTime, 'preference_note' => $prefNote,
            'description' => $desc, 'price_book_id' => $priceBookId, 'tax_rate_id' => $taxRateId,
            'discount_type' => $discType, 'discount_value' => $discVal, 'adjustment' => $adjustment,
            'lines' => $linesInput, 'owner_id' => $actorId,
        ]);

        $insSk = $pdo->prepare('INSERT IGNORE INTO work_order_skills (org_id, work_order_id, skill_id) VALUES (?, ?, ?)');
        foreach ($skillsInput as $skId) {
            if ((int) $skId > 0) {
                $insSk->execute([$orgId, $newId, (int) $skId]);
            }
        }

        $pdo->commit();
        json_response(true, 'Work Order created successfully.', ['id' => $newId]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_response(false, 'Failed to save work order: ' . $e->getMessage(), [], 500);
    }
}

function wo_handle_delete(): never
{
    require_post_csrf();
    require_perm_ajax('work_orders', 'delete', 'own');

    $id = (int) ($_POST['work_order_id'] ?? 0);
    $actorId = (int) current_user()['user_id'];
    $row = org_query('SELECT owner_id FROM work_orders WHERE work_order_id = :id AND org_id = :org_id LIMIT 1', [':id' => $id])->fetch();
    if (!$row) {
        json_response(false, 'Work Order not found.', [], 404);
    }
    if (!can('work_orders', 'delete', 'all') && (int) $row['owner_id'] !== $actorId) {
        json_response(false, 'You can only delete work orders you own.', [], 403);
    }
    org_query('DELETE FROM work_orders WHERE work_order_id = :id AND org_id = :org_id', [':id' => $id]);
    json_response(true, 'Work Order deleted.');
}

function wo_handle_calc_preview(): never
{
    require_perm_ajax('work_orders', 'view', 'own');
    $orgId = active_org_id();
    $pbId  = ((int) ($_POST['price_book_id'] ?? 0)) ?: null;
    $trId  = ((int) ($_POST['tax_rate_id'] ?? 0)) ?: null;
    $dt    = ((string) ($_POST['discount_type'] ?? 'percent')) === 'flat' ? 'flat' : 'percent';
    $dv    = (float) ($_POST['discount_value'] ?? 0);
    $adj   = (float) ($_POST['adjustment'] ?? 0);
    $lines = json_decode((string) ($_POST['lines_json'] ?? '[]'), true);
    $pricing = wo_compute_pricing($orgId, $pbId, is_array($lines) ? $lines : [], $dt, $dv, $trId, $adj);
    json_response(true, 'OK', $pricing);
}

$action = trim((string) ($_REQUEST['action'] ?? ''));
if ($action !== '') {
    switch ($action) {
        case 'list':
            wo_handle_list();
        case 'save':
            wo_handle_save();
        case 'delete':
            wo_handle_delete();
        case 'calc_preview':
            wo_handle_calc_preview();
        default:
            json_response(false, 'Unknown action.', [], 400);
    }
}

render_app_start([
    'title'         => 'Work Order Management - Work Orders | Zoho FSM',
    'parent_crumb'  => 'Work Order Management',
    'current_crumb' => 'Work Orders',
    'active_nav'    => 'work_orders',
    'extra_styles'  => [module_asset_url('work_order_management/work_orders/work_orders.css')],
]);

if (!can('work_orders', 'view', 'own')) {
    render_access_denied_page();
}

$orgId        = active_org_id();
$canCreate    = can('work_orders', 'create', 'own');
$canEdit      = can('work_orders', 'edit', 'own');
$canDelete    = can('work_orders', 'delete', 'own');
$canEditLines = can('work_orders', 'edit_line_items', 'own');
$fpMap        = field_permissions_map('Work Orders', 'work_orders');

$companies    = org_query('SELECT company_id, name, price_book_id FROM companies WHERE org_id = :org_id ORDER BY name ASC')->fetchAll();
$contacts     = lookup_contacts($orgId);
$assets       = lookup_assets($orgId);
$catalogItems = lookup_services_parts($orgId);
$priceBooks   = lookup_price_books($orgId);
$taxRates     = lookup_tax_rates($orgId);
$territories  = org_query('SELECT territory_id, name FROM territories WHERE org_id = :org_id AND is_active = 1 ORDER BY name ASC')->fetchAll();
$skills       = org_query('SELECT skill_id, name FROM skills WHERE org_id = :org_id ORDER BY name ASC')->fetchAll();
$totalWO      = (int) org_query('SELECT COUNT(*) FROM work_orders WHERE org_id = :org_id')->fetchColumn();

$woTypes      = ['Service', 'Inspection', 'Installation', 'Maintenance', 'Emergency', 'Scheduled Maintenance', 'Standard'];
$woPriorities = ['Low', 'Medium', 'Critical', 'High'];
$woStatuses   = ['New', 'Scheduled Appointment', 'In Progress', 'Completed', 'Closed', 'Cannot Complete', 'Cancelled', 'Terminated'];

require __DIR__ . '/work_orders.html';

render_app_end([module_asset_url('work_order_management/work_orders/work_orders.js')]);
