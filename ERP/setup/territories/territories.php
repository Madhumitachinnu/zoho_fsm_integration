<?php
// Setup > Workforce > Territories controller and JSON action endpoints.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

function territories_handle_list(): never
{
    require_perm_ajax('territories', 'view');

    $isActive = (int) ($_GET['is_active'] ?? 1);
    $search   = trim((string) ($_GET['search'] ?? ''));

    $sql = "SELECT t.*, t.territory_id AS id,
                   TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS created_by_name
            FROM territories t
            LEFT JOIN users cb ON cb.user_id = t.created_by AND cb.org_id = t.org_id
            WHERE t.org_id = :org_id AND t.is_active = :act";
    $params = [':act' => $isActive];

    if ($search !== '') {
        $sql .= " AND (t.name LIKE :s1 OR t.description LIKE :s2 OR t.city LIKE :s3)";
        $like = '%' . $search . '%';
        $params[':s1'] = $like;
        $params[':s2'] = $like;
        $params[':s3'] = $like;
    }
    $sql .= " ORDER BY t.territory_id ASC";

    $rows = org_query($sql, $params)->fetchAll();

    $resRows = org_query(
        "SELECT ut.territory_id, u.user_id, TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) AS full_name,
                p.name AS profile_name
         FROM user_territories ut
         INNER JOIN users u ON u.user_id = ut.user_id AND u.org_id = ut.org_id
         INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
         WHERE ut.org_id = :org_id AND u.status = 'Active'
           AND ut.start_dt <= NOW() AND (ut.end_dt IS NULL OR ut.end_dt >= NOW())
         ORDER BY full_name ASC"
    )->fetchAll();

    $byTerr = [];
    foreach ($resRows as $r) {
        $byTerr[(int) $r['territory_id']][] = $r;
    }

    foreach ($rows as &$t) {
        $tid = (int) $t['territory_id'];
        $t['created_time_fmt'] = format_fsm_dt($t['created_at']);
        $t['created_by_name'] = $t['created_by_name'] ?: current_user()['full_name'];
        $t['active_resources'] = $byTerr[$tid] ?? [];
    }

    json_response(true, 'OK', ['territories' => $rows]);
}

function territories_handle_detail(): never
{
    require_perm_ajax('territories', 'view');

    $id = (int) ($_GET['id'] ?? 0);
    $terr = org_query(
        "SELECT t.*, t.territory_id AS id,
                TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS created_by_name
         FROM territories t
         LEFT JOIN users cb ON cb.user_id = t.created_by AND cb.org_id = t.org_id
         WHERE t.territory_id = :tid AND t.org_id = :org_id LIMIT 1",
        [':tid' => $id]
    )->fetch();

    if (!$terr) {
        json_response(false, 'Territory not found.', [], 404);
    }
    $terr['created_time_fmt'] = format_fsm_dt($terr['created_at']);
    $terr['created_by_name'] = $terr['created_by_name'] ?: current_user()['full_name'];

    $rows = org_query(
        "SELECT ut.id, ut.user_id, ut.start_dt, ut.end_dt,
                TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) AS full_name,
                p.name AS profile_name
         FROM user_territories ut
         INNER JOIN users u ON u.user_id = ut.user_id AND u.org_id = ut.org_id
         INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
         WHERE ut.territory_id = :tid AND ut.org_id = :org_id AND u.status != 'Deleted'
         ORDER BY ut.start_dt DESC",
        [':tid' => $id]
    )->fetchAll();

    $now = time();
    $activeRes = [];
    $inactiveRes = [];
    foreach ($rows as $r) {
        $r['start_fmt'] = format_fsm_date($r['start_dt']);
        $r['end_fmt']   = $r['end_dt'] ? format_fsm_date($r['end_dt']) : '-';
        $endTs = $r['end_dt'] ? strtotime($r['end_dt']) : null;
        if ($endTs !== null && $endTs < $now) {
            $inactiveRes[] = $r;
        } else {
            $activeRes[] = $r;
        }
    }

    json_response(true, 'OK', [
        'territory'          => $terr,
        'active_resources'   => $activeRes,
        'inactive_resources' => $inactiveRes,
    ]);
}

function territories_handle_save(): never
{
    require_post_csrf();

    $id = (int) ($_POST['id'] ?? 0);
    require_perm_ajax('territories', $id > 0 ? 'edit' : 'create');

    $name = trim((string) ($_POST['name'] ?? ''));
    if ($name === '') {
        json_response(false, 'Territory Name is required.', [], 422);
    }

    $desc    = trim((string) ($_POST['description'] ?? ''));
    $street  = trim((string) ($_POST['street'] ?? ''));
    $city    = trim((string) ($_POST['city'] ?? ''));
    $state   = trim((string) ($_POST['state'] ?? ''));
    $zip     = trim((string) ($_POST['zip'] ?? ''));
    $country = trim((string) ($_POST['country'] ?? ''));
    $cities  = trim((string) ($_POST['auto_assign_cities'] ?? ''));
    $actorId = (int) current_user()['user_id'];
    $orgId   = active_org_id();

    $chk = org_query('SELECT territory_id FROM territories WHERE org_id = :org_id AND name = :name AND territory_id != :tid LIMIT 1', [
        ':name' => $name, ':tid' => $id,
    ])->fetch();
    if ($chk) {
        json_response(false, 'A territory with this name already exists.', [], 422);
    }

    if ($id > 0) {
        org_query(
            'UPDATE territories SET name=:name, description=:descr, street=:street, city=:city, state=:state, zip=:zip, country=:country, auto_assign_cities=:cities, modified_by=:mb, modified_at=NOW()
             WHERE territory_id=:tid AND org_id=:org_id',
            [':name' => $name, ':descr' => $desc, ':street' => $street, ':city' => $city, ':state' => $state, ':zip' => $zip, ':country' => $country, ':cities' => $cities, ':mb' => $actorId, ':tid' => $id]
        );
        json_response(true, 'Territory updated successfully.', ['id' => $id]);
    }

    $stmt = db()->prepare(
        'INSERT INTO territories (org_id, name, description, street, city, state, zip, country, auto_assign_cities, is_active, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, NOW())'
    );
    $stmt->execute([$orgId, $name, $desc, $street, $city, $state, $zip, $country, $cities, $actorId]);
    json_response(true, 'Territory created successfully.', ['id' => (int) db()->lastInsertId()]);
}

function territories_handle_toggle_status(): never
{
    require_post_csrf();
    require_perm_ajax('territories', 'edit');

    $id       = (int) ($_POST['id'] ?? 0);
    $isActive = (int) ($_POST['is_active'] ?? 0) ? 1 : 0;

    org_query(
        'UPDATE territories SET is_active = :act, modified_by = :mb, modified_at = NOW() WHERE territory_id = :tid AND org_id = :org_id',
        [':act' => $isActive, ':mb' => (int) current_user()['user_id'], ':tid' => $id]
    );

    json_response(true, $isActive ? 'Territory activated.' : 'Territory deactivated.');
}

function territories_handle_add_resource(): never
{
    require_post_csrf();
    require_perm_ajax('territories', 'edit');

    $orgId       = active_org_id();
    $territoryId = (int) ($_POST['territory_id'] ?? 0);
    $userId      = (int) ($_POST['user_id'] ?? 0);
    $startRaw    = trim((string) ($_POST['start_dt'] ?? ''));
    $endRaw      = trim((string) ($_POST['end_dt'] ?? ''));

    if ($territoryId <= 0 || $userId <= 0 || $startRaw === '') {
        json_response(false, 'Territory, User, and Start Date are required.', [], 422);
    }

    $startTs = strtotime($startRaw);
    $endTs   = $endRaw !== '' ? strtotime($endRaw) : null;
    if (!$startTs || ($endRaw !== '' && !$endTs)) {
        json_response(false, 'Invalid date/time format.', [], 422);
    }
    if ($endTs !== null && $endTs < $startTs) {
        json_response(false, 'End Date cannot be earlier than Start Date.', [], 422);
    }

    $startSql = date('Y-m-d H:i:s', $startTs);
    $endSql   = $endTs !== null ? date('Y-m-d H:i:s', $endTs) : null;

    $terr = org_query('SELECT territory_id, name FROM territories WHERE territory_id = :tid AND org_id = :org_id LIMIT 1', [':tid' => $territoryId])->fetch();
    if (!$terr) {
        json_response(false, 'Territory not found.', [], 404);
    }
    $usr = org_query("SELECT user_id FROM users WHERE user_id = :uid AND org_id = :org_id AND status = 'Active' LIMIT 1", [':uid' => $userId])->fetch();
    if (!$usr) {
        json_response(false, 'Active user not found in this organization.', [], 404);
    }

    $ov = org_query(
        "SELECT id FROM user_territories
         WHERE org_id = :org_id AND user_id = :uid AND territory_id = :tid
           AND start_dt <= COALESCE(:end_dt, '9999-12-31 23:59:59')
           AND COALESCE(end_dt, '9999-12-31 23:59:59') >= :start_dt
         LIMIT 1",
        [':uid' => $userId, ':tid' => $territoryId, ':end_dt' => $endSql, ':start_dt' => $startSql]
    )->fetch();
    if ($ov) {
        json_response(false, 'This user is already assigned to this territory during an overlapping period.', [], 422);
    }

    $actorId = (int) current_user()['user_id'];
    $ins = db()->prepare(
        'INSERT INTO user_territories (org_id, user_id, territory_id, start_dt, end_dt, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, NOW())'
    );
    $ins->execute([$orgId, $userId, $territoryId, $startSql, $endSql, $actorId]);

    log_user_timeline($userId, 'territory_added', 'Territory "' . $terr['name'] . '" assigned');

    json_response(true, 'Resource added to territory.');
}

$action = trim((string) ($_REQUEST['action'] ?? ''));
if ($action !== '') {
    switch ($action) {
        case 'list':
            territories_handle_list();
        case 'detail':
            territories_handle_detail();
        case 'save':
            territories_handle_save();
        case 'toggle_status':
            territories_handle_toggle_status();
        case 'add_resource':
            territories_handle_add_resource();
        default:
            json_response(false, 'Unknown action.', [], 400);
    }
}

render_app_start([
    'title'         => 'Territories - Setup | Zoho FSM',
    'is_setup'      => true,
    'setup_active'  => 'territories',
    'parent_crumb'  => 'Workforce',
    'current_crumb' => 'Territories',
    'extra_styles'  => [module_asset_url('setup/territories/territories.css')],
]);

if (!can('territories', 'view')) {
    render_access_denied_page();
}

$canCreate = can('territories', 'create');
$canEdit   = can('territories', 'edit');

$activeUsers = org_query(
    "SELECT u.user_id, TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) AS full_name, p.name AS profile_name
     FROM users u
     INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
     WHERE u.org_id = :org_id AND u.status = 'Active'
     ORDER BY full_name ASC"
)->fetchAll();

require __DIR__ . '/territories.html';

render_app_end([module_asset_url('setup/territories/territories.js')]);

