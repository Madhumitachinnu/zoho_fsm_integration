<?php
// Customers > Companies detail page controller and JSON endpoints.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';
require_once __DIR__ . '/../../includes/lookup_adapters.php';

function comp_view_log(int $orgId, int $companyId, string $eventType, string $desc): void
{
    $actor = current_user();
    db()->prepare(
        'INSERT INTO company_timeline (org_id, company_id, event_type, description, actor_id, actor_name, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NOW())'
    )->execute([$orgId, $companyId, $eventType, $desc, (int) $actor['user_id'], $actor['full_name'], (int) $actor['user_id']]);
}

function comp_view_handle_save_address(): never
{
    require_post_csrf();
    require_perm_ajax('companies', 'edit', 'own');

    $orgId     = active_org_id();
    $actorId   = (int) current_user()['user_id'];
    $companyId = (int) ($_POST['company_id'] ?? 0);
    $addrId    = (int) ($_POST['address_id'] ?? 0);
    $type      = $_POST['address_type'] === 'Billing' ? 'Billing' : 'Service';

    $comp = org_query('SELECT company_id, owner_id FROM companies WHERE company_id = :id AND org_id = :org_id LIMIT 1', [':id' => $companyId])->fetch();
    if (!$comp) {
        json_response(false, 'Company not found.', [], 404);
    }
    if (!can('companies', 'edit', 'all') && (int) $comp['owner_id'] !== $actorId) {
        json_response(false, 'You can only edit companies you own.', [], 403);
    }

    if ($type === 'Billing' && $addrId === 0) {
        $hasBill = (int) org_query("SELECT COUNT(*) FROM company_addresses WHERE org_id = :org_id AND company_id = :cid AND address_type = 'Billing'", [':cid' => $companyId])->fetchColumn();
        if ($hasBill > 0) {
            json_response(false, 'A company can have only one Billing Address. Edit the existing Billing Address instead.', [], 422);
        }
    }

    $fpAddr = field_permissions_map('Companies', 'addresses');
    $existing = $addrId > 0 ? org_query('SELECT * FROM company_addresses WHERE address_id = :aid AND company_id = :cid AND org_id = :org_id LIMIT 1', [':aid' => $addrId, ':cid' => $companyId])->fetch() : null;

    $g = function (string $field, $posted, $default = null) use ($fpAddr, $existing) {
        if (field_is_hidden($fpAddr, $field) || field_is_readonly($fpAddr, $field)) {
            return $existing ? ($existing[$field] ?? $default) : $default;
        }
        return $posted;
    };

    $addrName = $g('address_name', trim((string) ($_POST['address_name'] ?? '')) ?: ($type . ' Address'), $type . ' Address');
    $st1      = $g('street_1', trim((string) ($_POST['street_1'] ?? '')), '');
    $st2      = $g('street_2', trim((string) ($_POST['street_2'] ?? '')), '');
    $city     = $g('city', trim((string) ($_POST['city'] ?? '')), '');
    $state    = $g('state', trim((string) ($_POST['state'] ?? '')), '');
    $zip      = $g('zip_code', trim((string) ($_POST['zip_code'] ?? '')), '');
    $country  = $g('country', trim((string) ($_POST['country'] ?? '')), '');
    $terrId   = $g('territory', ((int) ($_POST['territory_id'] ?? 0)) ?: null, null);

    if ($addrId > 0 && $existing) {
        org_query(
            'UPDATE company_addresses SET address_type=:tp, address_name=:an, street_1=:s1, street_2=:s2, city=:ct, state=:st, zip_code=:zp, country=:cn, territory_id=:tid
             WHERE address_id=:aid AND company_id=:cid AND org_id=:org_id',
            [
                ':tp' => $type, ':an' => $addrName, ':s1' => $st1, ':s2' => $st2,
                ':ct' => $city, ':st' => $state, ':zp' => $zip, ':cn' => $country,
                ':tid' => $terrId, ':aid' => $addrId, ':cid' => $companyId,
            ]
        );
        comp_view_log($orgId, $companyId, 'address_updated', $type . ' address updated');
        json_response(true, 'Address updated.');
    }

    db()->prepare(
        'INSERT INTO company_addresses (org_id, company_id, address_type, address_name, street_1, street_2, city, state, zip_code, country, territory_id, is_primary, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)'
    )->execute([$orgId, $companyId, $type, $addrName, $st1, $st2, $city, $state, $zip, $country, $terrId, $actorId]);
    comp_view_log($orgId, $companyId, 'address_added', $type . ' address added');
    json_response(true, 'Address added.');
}

function comp_view_handle_delete_address(): never
{
    require_post_csrf();
    require_perm_ajax('companies', 'edit', 'own');

    $orgId     = active_org_id();
    $companyId = (int) ($_POST['company_id'] ?? 0);
    $addrId    = (int) ($_POST['address_id'] ?? 0);

    $comp = org_query('SELECT owner_id FROM companies WHERE company_id = :id AND org_id = :org_id LIMIT 1', [':id' => $companyId])->fetch();
    if (!$comp) {
        json_response(false, 'Company not found.', [], 404);
    }
    if (!can('companies', 'edit', 'all') && (int) $comp['owner_id'] !== (int) current_user()['user_id']) {
        json_response(false, 'Permission denied.', [], 403);
    }

    org_query('DELETE FROM company_addresses WHERE address_id = :aid AND company_id = :cid AND org_id = :org_id', [':aid' => $addrId, ':cid' => $companyId]);
    comp_view_log($orgId, $companyId, 'address_deleted', 'Address removed');
    json_response(true, 'Address deleted.');
}

function comp_view_handle_save_note(): never
{
    require_post_csrf();
    require_perm_ajax('companies', 'edit', 'own');

    $orgId     = active_org_id();
    $companyId = (int) ($_POST['company_id'] ?? 0);
    $title     = trim((string) ($_POST['title'] ?? ''));
    $content   = trim((string) ($_POST['content'] ?? ''));
    if ($content === '') {
        json_response(false, 'Note content is required.', [], 422);
    }

    db()->prepare(
        'INSERT INTO company_notes (org_id, company_id, title, content, created_by, created_at) VALUES (?, ?, ?, ?, ?, NOW())'
    )->execute([$orgId, $companyId, $title ?: null, $content, (int) current_user()['user_id']]);
    comp_view_log($orgId, $companyId, 'note_added', 'Note added');
    json_response(true, 'Note added.');
}

function comp_view_handle_delete_note(): never
{
    require_post_csrf();
    require_perm_ajax('companies', 'edit', 'own');
    $companyId = (int) ($_POST['company_id'] ?? 0);
    $noteId    = (int) ($_POST['note_id'] ?? 0);
    org_query('DELETE FROM company_notes WHERE note_id = :nid AND company_id = :cid AND org_id = :org_id', [':nid' => $noteId, ':cid' => $companyId]);
    json_response(true, 'Note deleted.');
}

function comp_view_handle_change_owner(): never
{
    require_post_csrf();
    require_perm_ajax('companies', 'change_owner', 'all');

    $orgId     = active_org_id();
    $companyId = (int) ($_POST['company_id'] ?? 0);
    $newOwner  = (int) ($_POST['owner_id'] ?? 0);

    $u = org_query("SELECT user_id, TRIM(CONCAT(COALESCE(first_name,''), ' ', COALESCE(last_name,''))) AS full_name FROM users WHERE org_id = :org_id AND user_id = :uid AND status = 'Active' LIMIT 1", [':uid' => $newOwner])->fetch();
    if (!$u) {
        json_response(false, 'Selected owner not found or inactive.', [], 422);
    }

    org_query('UPDATE companies SET owner_id = :ow, modified_by = :mb, modified_time = NOW() WHERE company_id = :cid AND org_id = :org_id', [
        ':ow' => $newOwner, ':mb' => (int) current_user()['user_id'], ':cid' => $companyId,
    ]);
    comp_view_log($orgId, $companyId, 'owner_changed', 'Company owner changed to ' . $u['full_name']);
    json_response(true, 'Owner updated.');
}

$action = trim((string) ($_REQUEST['action'] ?? ''));
if ($action !== '') {
    switch ($action) {
        case 'save_address':
            comp_view_handle_save_address();
        case 'delete_address':
            comp_view_handle_delete_address();
        case 'save_note':
            comp_view_handle_save_note();
        case 'delete_note':
            comp_view_handle_delete_note();
        case 'change_owner':
            comp_view_handle_change_owner();
        default:
            json_response(false, 'Unknown action.', [], 400);
    }
}

$companyId = (int) ($_GET['id'] ?? 0);
if ($companyId <= 0) {
    header('Location: ' . url_for('customers/companies/companies.php'));
    exit;
}

render_app_start([
    'title'         => 'Company Details | Zoho FSM',
    'parent_crumb'  => 'Customers',
    'current_crumb' => 'Companies',
    'active_nav'    => 'companies',
    'extra_styles'  => [module_asset_url('customers/companies/companies_view.css')],
]);

if (!can('companies', 'view', 'own')) {
    render_access_denied_page();
}

$orgId = active_org_id();
$company = org_query(
    "SELECT c.*,
            TRIM(CONCAT(COALESCE(ow.first_name,''), ' ', COALESCE(ow.last_name,''))) AS owner_name,
            TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS created_by_name,
            TRIM(CONCAT(COALESCE(mb.first_name,''), ' ', COALESCE(mb.last_name,''))) AS modified_by_name
     FROM companies c
     LEFT JOIN users ow ON ow.user_id = c.owner_id AND ow.org_id = c.org_id
     LEFT JOIN users cb ON cb.user_id = c.created_by AND cb.org_id = c.org_id
     LEFT JOIN users mb ON mb.user_id = c.modified_by AND mb.org_id = c.org_id
     WHERE c.company_id = :id AND c.org_id = :org_id LIMIT 1",
    [':id' => $companyId]
)->fetch();

if (!$company) {
    echo '<div class="fsm-card p-5 text-center my-4"><h5>Company not found</h5><a href="' . e(url_for('customers/companies/companies.php')) . '" class="btn fsm-btn-primary mt-2">Back to Companies</a></div>';
    render_app_end();
    exit;
}

if (!can('companies', 'view', 'all') && (int) $company['owner_id'] !== (int) current_user()['user_id']) {
    render_access_denied_page('You only have permission to view companies you own.');
}

$fpComp       = field_permissions_map('Companies', 'companies');
$fpAddr       = field_permissions_map('Companies', 'addresses');
$canEdit      = can('companies', 'edit', 'all') || (can('companies', 'edit', 'own') && (int) $company['owner_id'] === (int) current_user()['user_id']);
$canDelete    = can('companies', 'delete', 'all') || (can('companies', 'delete', 'own') && (int) $company['owner_id'] === (int) current_user()['user_id']);
$canChangeOwn = can('companies', 'change_owner', 'all');

$addresses   = org_query('SELECT a.*, t.name AS territory_name FROM company_addresses a LEFT JOIN territories t ON t.territory_id = a.territory_id AND t.org_id = a.org_id WHERE a.company_id = :cid AND a.org_id = :org_id ORDER BY a.address_type ASC, a.address_id ASC', [':cid' => $companyId])->fetchAll();
$notes       = org_query("SELECT n.*, TRIM(CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,''))) AS author_name FROM company_notes n LEFT JOIN users u ON u.user_id = n.created_by AND u.org_id = n.org_id WHERE n.company_id = :cid AND n.org_id = :org_id ORDER BY n.created_at DESC", [':cid' => $companyId])->fetchAll();
$timeline    = org_query('SELECT * FROM company_timeline WHERE company_id = :cid AND org_id = :org_id ORDER BY created_at DESC, timeline_id DESC', [':cid' => $companyId])->fetchAll();
$territories = org_query('SELECT territory_id, name FROM territories WHERE org_id = :org_id AND is_active = 1 ORDER BY name ASC')->fetchAll();
$activeUsers = org_query("SELECT user_id, TRIM(CONCAT(COALESCE(first_name,''), ' ', COALESCE(last_name,''))) AS full_name FROM users WHERE org_id = :org_id AND status = 'Active' ORDER BY full_name ASC")->fetchAll();
$priceBooks  = lookup_price_books($orgId);
$pbName      = '';
foreach ($priceBooks as $pb) {
    if ((int) $pb['price_book_id'] === (int) ($company['price_book_id'] ?? 0)) {
        $pbName = $pb['name'];
        break;
    }
}

$relContacts = lookup_contacts($orgId, ['company_id' => $companyId]);
$relAssets   = lookup_assets($orgId, ['company_id' => $companyId]);
$relRequests = lookup_requests($orgId, ['company_id' => $companyId]);
$relEstimates= lookup_estimates($orgId, ['company_id' => $companyId]);
$relAppts    = lookup_appointments($orgId, ['company_id' => $companyId]);
$relInvoices = lookup_invoices($orgId, ['company_id' => $companyId]);
$relWorkOrders = adapter_table_exists('work_orders')
    ? org_query('SELECT work_order_id, work_order_no, summary, status, priority, grand_total, created_time FROM work_orders WHERE org_id = :org_id AND company_id = :cid ORDER BY work_order_id DESC', [':cid' => $companyId])->fetchAll()
    : [];

$companyTypes = ['Analyst', 'Competitor', 'Customer', 'Distributor', 'Integrator', 'Investor', 'Other', 'Partner'];

require __DIR__ . '/companies_view.html';

render_app_end([module_asset_url('customers/companies/companies_view.js')]);
