<?php
// Workforce > Trips controller and JSON action endpoints.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';
require_once __DIR__ . '/../../includes/lookup_adapters.php';

function trips_handle_list(): never
{
    require_perm_ajax('trips', 'view', 'own');

    $orgId   = active_org_id();
    $userId  = (int) current_user()['user_id'];
    $fUser   = (int) ($_GET['user_id'] ?? 0);
    $fFrom   = trim((string) ($_GET['date_from'] ?? ''));
    $fTo     = trim((string) ($_GET['date_to'] ?? ''));
    $fStatus = trim((string) ($_GET['status'] ?? ''));
    $search  = trim((string) ($_GET['search'] ?? ''));

    $where  = ['t.org_id = :org_id'];
    $params = [];

    if (!can('trips', 'view', 'all')) {
        $where[] = 't.user_id = :self_uid';
        $params[':self_uid'] = $userId;
    } elseif ($fUser > 0) {
        $where[] = 't.user_id = :f_uid';
        $params[':f_uid'] = $fUser;
    }

    if ($fFrom !== '') {
        $where[] = 'DATE(t.start_time) >= :df';
        $params[':df'] = $fFrom;
    }
    if ($fTo !== '') {
        $where[] = 'DATE(t.start_time) <= :dt';
        $params[':dt'] = $fTo;
    }
    if ($fStatus !== '') {
        $where[] = 't.status = :st';
        $params[':st'] = $fStatus;
    }
    if ($search !== '') {
        $where[] = '(t.trip_no LIKE :s1 OR t.description LIKE :s2)';
        $like = '%' . $search . '%';
        $params[':s1'] = $like;
        $params[':s2'] = $like;
    }

    $sql = "SELECT t.*,
                   TRIM(CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,''))) AS user_name
            FROM trips t
            INNER JOIN users u ON u.user_id = t.user_id AND u.org_id = t.org_id
            WHERE " . implode(' AND ', $where) . "
            ORDER BY t.start_time DESC, t.trip_id DESC";

    $rows = org_query($sql, $params)->fetchAll();

    $apptsById = [];
    foreach (lookup_appointments($orgId) as $ap) {
        $apptsById[(int) $ap['appointment_id']] = $ap['appointment_no'];
    }

    foreach ($rows as &$r) {
        $r['appointment_no'] = $apptsById[(int) ($r['appointment_id'] ?? 0)] ?? '-';
        $r['start_fmt']      = format_fsm_dt($r['start_time']);
        $r['end_fmt']        = !empty($r['end_time']) ? format_fsm_dt($r['end_time']) : '-';
    }

    json_response(true, 'OK', ['trips' => $rows]);
}

function trips_handle_save(): never
{
    require_post_csrf();
    $id = (int) ($_POST['trip_id'] ?? 0);
    if ($id > 0) {
        require_perm_ajax('trips', 'edit', 'own');
    } else {
        require_perm_ajax('trips', 'create', 'own');
    }

    $orgId   = active_org_id();
    $actorId = (int) current_user()['user_id'];
    $canAll  = can('trips', $id > 0 ? 'edit' : 'create', 'all');

    $userId = $canAll ? ((int) ($_POST['user_id'] ?? $actorId)) : $actorId;
    if ($userId <= 0) {
        $userId = $actorId;
    }

    $apptId    = ((int) ($_POST['appointment_id'] ?? 0)) ?: null;
    $status    = trim((string) ($_POST['status'] ?? 'Completed'));
    if (!in_array($status, ['In Progress', 'Completed', 'Cancelled'], true)) {
        $status = 'Completed';
    }
    $startTime = trim((string) ($_POST['start_time'] ?? ''));
    $endTime   = trim((string) ($_POST['end_time'] ?? '')) ?: null;
    $startLat  = trim((string) ($_POST['start_lat'] ?? '')) !== '' ? (float) $_POST['start_lat'] : null;
    $startLng  = trim((string) ($_POST['start_lng'] ?? '')) !== '' ? (float) $_POST['start_lng'] : null;
    $endLat    = trim((string) ($_POST['end_lat'] ?? '')) !== '' ? (float) $_POST['end_lat'] : null;
    $endLng    = trim((string) ($_POST['end_lng'] ?? '')) !== '' ? (float) $_POST['end_lng'] : null;
    $distKm    = max(0.0, (float) ($_POST['distance_km'] ?? 0));
    $desc      = trim((string) ($_POST['description'] ?? '')) ?: null;

    if ($startTime === '') {
        json_response(false, 'Start Time is required.', [], 422);
    }
    if ($endTime !== null && strtotime($endTime) < strtotime($startTime)) {
        json_response(false, 'End Time cannot be earlier than Start Time.', [], 422);
    }

    if ($id > 0) {
        $existing = org_query('SELECT user_id FROM trips WHERE trip_id = :id AND org_id = :org_id LIMIT 1', [':id' => $id])->fetch();
        if (!$existing) {
            json_response(false, 'Trip not found.', [], 404);
        }
        if (!$canAll && (int) $existing['user_id'] !== $actorId) {
            json_response(false, 'You can only edit your own trips.', [], 403);
        }
        org_query(
            'UPDATE trips SET user_id=:uid, appointment_id=:aid, status=:st, start_time=:stm, end_time=:etm,
             start_lat=:slat, start_lng=:slng, end_lat=:elat, end_lng=:elng, distance_km=:dk, description=:ds, modified_by=:mb, modified_time=NOW()
             WHERE trip_id=:id AND org_id=:org_id',
            [
                ':uid' => $userId, ':aid' => $apptId, ':st' => $status,
                ':stm' => date('Y-m-d H:i:s', strtotime($startTime)),
                ':etm' => $endTime ? date('Y-m-d H:i:s', strtotime($endTime)) : null,
                ':slat' => $startLat, ':slng' => $startLng, ':elat' => $endLat, ':elng' => $endLng,
                ':dk' => $distKm, ':ds' => $desc, ':mb' => $actorId, ':id' => $id,
            ]
        );
        json_response(true, 'Trip updated.', ['id' => $id]);
    }

    $seq = (int) org_query('SELECT COALESCE(MAX(trip_seq), 0) + 1 FROM trips WHERE org_id = :org_id')->fetchColumn();
    $tripNo = 'TRP-' . $seq;

    db()->prepare(
        'INSERT INTO trips (org_id, trip_seq, trip_no, user_id, appointment_id, status, start_time, end_time, start_lat, start_lng, end_lat, end_lng, distance_km, description, created_by, created_time)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())'
    )->execute([
        $orgId, $seq, $tripNo, $userId, $apptId, $status,
        date('Y-m-d H:i:s', strtotime($startTime)),
        $endTime ? date('Y-m-d H:i:s', strtotime($endTime)) : null,
        $startLat, $startLng, $endLat, $endLng, $distKm, $desc, $actorId,
    ]);

    json_response(true, 'Trip created.', ['id' => (int) db()->lastInsertId()]);
}

function trips_handle_delete(): never
{
    require_post_csrf();
    require_perm_ajax('trips', 'delete', 'all');

    $id = (int) ($_POST['trip_id'] ?? 0);
    org_query('DELETE FROM trips WHERE trip_id = :id AND org_id = :org_id', [':id' => $id]);
    json_response(true, 'Trip deleted.');
}

$action = trim((string) ($_REQUEST['action'] ?? ''));
if ($action !== '') {
    switch ($action) {
        case 'list':
            trips_handle_list();
        case 'save':
            trips_handle_save();
        case 'delete':
            trips_handle_delete();
        default:
            json_response(false, 'Unknown action.', [], 400);
    }
}

render_app_start([
    'title'         => 'Workforce - Trips | Zoho FSM',
    'parent_crumb'  => 'Workforce',
    'current_crumb' => 'Trips',
    'active_nav'    => 'trips',
    'extra_styles'  => [module_asset_url('workforce/trips/trips.css')],
]);

if (!can('trips', 'view', 'own')) {
    render_access_denied_page();
}

$orgId       = active_org_id();
$canViewAll  = can('trips', 'view', 'all');
$canCreate   = can('trips', 'create', 'own');
$canEdit     = can('trips', 'edit', 'own');
$canDelete   = can('trips', 'delete', 'all');
$canPickUser = can('trips', 'create', 'all');
$activeUsers = org_query("SELECT user_id, TRIM(CONCAT(COALESCE(first_name,''), ' ', COALESCE(last_name,''))) AS full_name FROM users WHERE org_id = :org_id AND status = 'Active' ORDER BY full_name ASC")->fetchAll();
$appts       = lookup_appointments($orgId);
$totalTrips  = (int) org_query('SELECT COUNT(*) FROM trips WHERE org_id = :org_id')->fetchColumn();

require __DIR__ . '/trips.html';

render_app_end([module_asset_url('workforce/trips/trips.js')]);
