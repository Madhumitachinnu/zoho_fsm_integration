<?php
// Customers > Companies controller and JSON action endpoints.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';
require_once __DIR__ . '/../../includes/lookup_adapters.php';

function company_types_list(): array
{
    return ['Analyst', 'Competitor', 'Customer', 'Distributor', 'Integrator', 'Investor', 'Other', 'Partner'];
}

function log_company_timeline(int $orgId, int $companyId, string $eventType, string $description): void
{
    $actor = current_user();
    db()->prepare(
        'INSERT INTO company_timeline (org_id, company_id, event_type, description, actor_id, actor_name, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NOW())'
    )->execute([$orgId, $companyId, $eventType, $description, (int) $actor['user_id'], $actor['full_name'], (int) $actor['user_id']]);
}

function companies_handle_list(): never
{
    require_perm_ajax('companies', 'view', 'own');

    $orgId   = active_org_id();
    $userId  = (int) current_user()['user_id'];
    $view    = trim((string) ($_GET['view'] ?? 'all'));
    $search  = trim((string) ($_GET['search'] ?? ''));
    $fName   = trim((string) ($_GET['f_name'] ?? ''));
    $fEmail  = trim((string) ($_GET['f_email'] ?? ''));
    $fPhone  = trim((string) ($_GET['f_phone'] ?? ''));
    $fMobile = trim((string) ($_GET['f_mobile'] ?? ''));
    $fWeb    = trim((string) ($_GET['f_website'] ?? ''));
    $fType   = trim((string) ($_GET['f_type'] ?? ''));
    $sortBy  = (string) ($_GET['sort'] ?? 'created_time');
    $sortDir = strtoupper((string) ($_GET['dir'] ?? 'DESC')) === 'ASC' ? 'ASC' : 'DESC';
    $page    = max(1, (int) ($_GET['page'] ?? 1));
    $perPage = min(50, max(10, (int) ($_GET['per_page'] ?? 10)));

    $allowedSort = [
        'name' => 'c.name',
        'company_type' => 'c.company_type',
        'created_time' => 'c.created_time',
    ];
    $orderCol = $allowedSort[$sortBy] ?? 'c.created_time';

    $where  = ['c.org_id = :org_id'];
    $params = [];

    if (!can('companies', 'view', 'all') || $view === 'my') {
        $where[] = 'c.owner_id = :uid';
        $params[':uid'] = $userId;
    }
    if ($search !== '') {
        $where[] = '(c.name LIKE :s1 OR c.email LIKE :s2 OR c.phone LIKE :s3 OR c.mobile LIKE :s4 OR c.website LIKE :s5)';
        $like = '%' . $search . '%';
        $params[':s1'] = $like;
        $params[':s2'] = $like;
        $params[':s3'] = $like;
        $params[':s4'] = $like;
        $params[':s5'] = $like;
    }
    if ($fName !== '') {
        $where[] = 'c.name LIKE :fn';
        $params[':fn'] = '%' . $fName . '%';
    }
    if ($fEmail !== '') {
        $where[] = 'c.email LIKE :fe';
        $params[':fe'] = '%' . $fEmail . '%';
    }
    if ($fPhone !== '') {
        $where[] = 'c.phone LIKE :fp';
        $params[':fp'] = '%' . $fPhone . '%';
    }
    if ($fMobile !== '') {
        $where[] = 'c.mobile LIKE :fm';
        $params[':fm'] = '%' . $fMobile . '%';
    }
    if ($fWeb !== '') {
        $where[] = 'c.website LIKE :fw';
        $params[':fw'] = '%' . $fWeb . '%';
    }
    if ($fType !== '') {
        $where[] = 'c.company_type = :ft';
        $params[':ft'] = $fType;
    }

    $whereSql = implode(' AND ', $where);
    $total = (int) org_query("SELECT COUNT(*) FROM companies c WHERE {$whereSql}", $params)->fetchColumn();
    $totalPages = max(1, (int) ceil($total / $perPage));
    $page = min($page, $totalPages);
    $offset = ($page - 1) * $perPage;

    $sql = "SELECT c.*, c.company_id AS id,
                   TRIM(CONCAT(COALESCE(ow.first_name,''), ' ', COALESCE(ow.last_name,''))) AS owner_name
            FROM companies c
            LEFT JOIN users ow ON ow.user_id = c.owner_id AND ow.org_id = c.org_id
            WHERE {$whereSql}
            ORDER BY {$orderCol} {$sortDir}, c.company_id DESC
            LIMIT {$perPage} OFFSET {$offset}";

    $rows = org_query($sql, $params)->fetchAll();
    $fpMap = field_permissions_map('Companies', 'companies');

    foreach ($rows as &$r) {
        $r['created_time_fmt'] = format_fsm_dt($r['created_time']);
        $r['owner_name'] = $r['owner_name'] ?: current_user()['full_name'];
        foreach (['mobile', 'phone', 'website', 'email', 'company_type', 'price_book_id'] as $fk) {
            if (field_is_hidden($fpMap, $fk)) {
                $r[$fk] = '';
            }
        }
    }

    json_response(true, 'OK', [
        'companies'   => $rows,
        'total'       => $total,
        'page'        => $page,
        'per_page'    => $perPage,
        'total_pages' => $totalPages,
    ]);
}

function companies_handle_save(): never
{
    require_post_csrf();
    $id = (int) ($_POST['company_id'] ?? 0);
    if ($id > 0) {
        require_perm_ajax('companies', 'edit', 'own');
    } else {
        require_perm_ajax('companies', 'create', 'own');
    }

    $orgId   = active_org_id();
    $actorId = (int) current_user()['user_id'];
    $fpComp  = field_permissions_map('Companies', 'companies');
    $fpAddr  = field_permissions_map('Companies', 'addresses');

    $existing = null;
    if ($id > 0) {
        $existing = org_query('SELECT * FROM companies WHERE company_id = :id AND org_id = :org_id LIMIT 1', [':id' => $id])->fetch();
        if (!$existing) {
            json_response(false, 'Company not found.', [], 404);
        }
        if (!can('companies', 'edit', 'all') && (int) $existing['owner_id'] !== $actorId) {
            json_response(false, 'You can only edit companies you own.', [], 403);
        }
    }

    $guard = function (array $map, string $field, $posted, $default = null) use ($existing) {
        if (field_is_hidden($map, $field) || field_is_readonly($map, $field)) {
            return $existing ? ($existing[$field] ?? $default) : $default;
        }
        return $posted;
    };

    $name = trim((string) ($_POST['name'] ?? ''));
    if ($id > 0 && (field_is_hidden($fpComp, 'company_name') || field_is_readonly($fpComp, 'company_name'))) {
        $name = (string) $existing['name'];
    }
    if ($name === '') {
        json_response(false, 'Company Name is required.', [], 422);
    }

    $website     = $guard($fpComp, 'website', trim((string) ($_POST['website'] ?? '')) ?: null, null);
    $email       = $guard($fpComp, 'email', trim((string) ($_POST['email'] ?? '')) ?: null, null);
    $phone       = $guard($fpComp, 'phone', trim((string) ($_POST['phone'] ?? '')) ?: null, null);
    $mobile      = $guard($fpComp, 'mobile', trim((string) ($_POST['mobile'] ?? '')) ?: null, null);
    $companyType = $guard($fpComp, 'company_type', trim((string) ($_POST['company_type'] ?? '')) ?: null, null);
    $priceBookId = $guard($fpComp, 'price_book_id', ((int) ($_POST['price_book_id'] ?? 0)) ?: null, null);

    if ($email !== null && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        json_response(false, 'Please enter a valid email address.', [], 422);
    }

    $ownerId = $existing ? (int) $existing['owner_id'] : $actorId;
    if (can('companies', 'change_owner', 'all') && !empty($_POST['owner_id'])) {
        $candOwner = (int) $_POST['owner_id'];
        if (org_query("SELECT user_id FROM users WHERE org_id = :org_id AND user_id = :uid AND status = 'Active' LIMIT 1", [':uid' => $candOwner])->fetch()) {
            $ownerId = $candOwner;
        }
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        if ($id > 0) {
            org_query(
                'UPDATE companies SET name=:n, website=:w, email=:em, phone=:ph, mobile=:mb, company_type=:ct, price_book_id=:pb, owner_id=:ow, modified_by=:modb, modified_time=NOW()
                 WHERE company_id=:id AND org_id=:org_id',
                [
                    ':n' => $name, ':w' => $website, ':em' => $email, ':ph' => $phone, ':mb' => $mobile,
                    ':ct' => $companyType, ':pb' => $priceBookId, ':ow' => $ownerId, ':modb' => $actorId, ':id' => $id,
                ]
            );
            log_company_timeline($orgId, $id, 'updated', 'Company details updated');
            $pdo->commit();
            json_response(true, 'Company updated successfully.', ['id' => $id]);
        }

        $nextNo = (int) org_query('SELECT COALESCE(MAX(company_no), 0) + 1 FROM companies WHERE org_id = :org_id')->fetchColumn();
        $ins = $pdo->prepare(
            'INSERT INTO companies (org_id, company_no, name, website, email, phone, mobile, company_type, price_book_id, owner_id, created_by, created_time)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())'
        );
        $ins->execute([$orgId, $nextNo, $name, $website, $email, $phone, $mobile, $companyType, $priceBookId, $ownerId, $actorId]);
        $newId = (int) $pdo->lastInsertId();

        // Save optional initial Service & Billing addresses if provided
        foreach (['Service' => 'svc_', 'Billing' => 'bill_'] as $addrType => $prefix) {
            $addrName = field_is_hidden($fpAddr, 'address_name') ? '' : trim((string) ($_POST[$prefix . 'address_name'] ?? ''));
            $st1      = field_is_hidden($fpAddr, 'street_1') ? '' : trim((string) ($_POST[$prefix . 'street_1'] ?? ''));
            $st2      = field_is_hidden($fpAddr, 'street_2') ? '' : trim((string) ($_POST[$prefix . 'street_2'] ?? ''));
            $city     = field_is_hidden($fpAddr, 'city') ? '' : trim((string) ($_POST[$prefix . 'city'] ?? ''));
            $state    = field_is_hidden($fpAddr, 'state') ? '' : trim((string) ($_POST[$prefix . 'state'] ?? ''));
            $zip      = field_is_hidden($fpAddr, 'zip_code') ? '' : trim((string) ($_POST[$prefix . 'zip_code'] ?? ''));
            $country  = field_is_hidden($fpAddr, 'country') ? '' : trim((string) ($_POST[$prefix . 'country'] ?? ''));
            $terrId   = (!field_is_hidden($fpAddr, 'territory') && !empty($_POST[$prefix . 'territory_id'])) ? (int) $_POST[$prefix . 'territory_id'] : null;

            if ($addrName !== '' || $st1 !== '' || $city !== '' || $country !== '') {
                $pdo->prepare(
                    'INSERT INTO company_addresses (org_id, company_id, address_type, address_name, street_1, street_2, city, state, zip_code, country, territory_id, is_primary, created_by)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)'
                )->execute([$orgId, $newId, $addrType, $addrName ?: $addrType . ' Address', $st1, $st2, $city, $state, $zip, $country, $terrId, $actorId]);
            }
        }

        log_company_timeline($orgId, $newId, 'created', 'Company created');
        $pdo->commit();
        json_response(true, 'Company created successfully.', ['id' => $newId]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_response(false, 'Failed to save company: ' . $e->getMessage(), [], 500);
    }
}

function companies_handle_delete(): never
{
    require_post_csrf();
    require_perm_ajax('companies', 'delete', 'own');

    $id = (int) ($_POST['company_id'] ?? 0);
    $actorId = (int) current_user()['user_id'];
    $row = org_query('SELECT company_id, owner_id FROM companies WHERE company_id = :id AND org_id = :org_id LIMIT 1', [':id' => $id])->fetch();
    if (!$row) {
        json_response(false, 'Company not found.', [], 404);
    }
    if (!can('companies', 'delete', 'all') && (int) $row['owner_id'] !== $actorId) {
        json_response(false, 'You can only delete companies you own.', [], 403);
    }

    org_query('DELETE FROM companies WHERE company_id = :id AND org_id = :org_id', [':id' => $id]);
    json_response(true, 'Company deleted.');
}

$action = trim((string) ($_REQUEST['action'] ?? ''));
if ($action !== '') {
    switch ($action) {
        case 'list':
            companies_handle_list();
        case 'save':
            companies_handle_save();
        case 'delete':
            companies_handle_delete();
        default:
            json_response(false, 'Unknown action.', [], 400);
    }
}

render_app_start([
    'title'         => 'Customers - Companies | Zoho FSM',
    'parent_crumb'  => 'Customers',
    'current_crumb' => 'Companies',
    'active_nav'    => 'companies',
    'extra_styles'  => [module_asset_url('customers/companies/companies.css')],
]);

if (!can('companies', 'view', 'own')) {
    render_access_denied_page();
}

$canCreate     = can('companies', 'create', 'own');
$canEdit       = can('companies', 'edit', 'own');
$canDelete     = can('companies', 'delete', 'own');
$canChangeOwn  = can('companies', 'change_owner', 'all');
$fpComp        = field_permissions_map('Companies', 'companies');
$fpAddr        = field_permissions_map('Companies', 'addresses');
$priceBooks    = lookup_price_books(active_org_id());
$activeUsers   = org_query("SELECT user_id, TRIM(CONCAT(COALESCE(first_name,''), ' ', COALESCE(last_name,''))) AS full_name FROM users WHERE org_id = :org_id AND status = 'Active' ORDER BY full_name ASC")->fetchAll();
$territories   = org_query('SELECT territory_id, name FROM territories WHERE org_id = :org_id AND is_active = 1 ORDER BY name ASC')->fetchAll();
$companyTypes  = company_types_list();
$totalComp     = (int) org_query('SELECT COUNT(*) FROM companies WHERE org_id = :org_id')->fetchColumn();

require __DIR__ . '/companies.html';

render_app_end([module_asset_url('customers/companies/companies.js')]);
