<?php
// Workforce > Crew controller and JSON action endpoints.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

function crew_handle_list(): never
{
    require_perm_ajax('crew', 'view');

    $isActive = (int) ($_GET['is_active'] ?? 1);
    $search   = trim((string) ($_GET['search'] ?? ''));

    $sql = "SELECT c.*, c.crew_id AS id,
                   TRIM(CONCAT(COALESCE(lu.first_name,''), ' ', COALESCE(lu.last_name,''))) AS lead_name,
                   TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS created_by_name,
                   (SELECT COUNT(*) FROM crew_members cm WHERE cm.crew_id = c.crew_id AND cm.org_id = c.org_id AND (cm.end_dt IS NULL OR cm.end_dt >= NOW())) AS active_member_count
            FROM crews c
            LEFT JOIN users lu ON lu.user_id = c.lead_user_id AND lu.org_id = c.org_id
            LEFT JOIN users cb ON cb.user_id = c.created_by AND cb.org_id = c.org_id
            WHERE c.org_id = :org_id AND c.is_active = :act";
    $params = [':act' => $isActive];

    if ($search !== '') {
        $sql .= " AND (c.name LIKE :s1 OR c.description LIKE :s2)";
        $like = '%' . $search . '%';
        $params[':s1'] = $like;
        $params[':s2'] = $like;
    }
    $sql .= " ORDER BY c.created_at DESC, c.crew_id DESC";

    $crews = org_query($sql, $params)->fetchAll();

    $tRows = org_query(
        "SELECT ct.crew_id, t.name
         FROM crew_territories ct
         INNER JOIN territories t ON t.territory_id = ct.territory_id AND t.org_id = ct.org_id
         WHERE ct.org_id = :org_id AND (ct.end_dt IS NULL OR ct.end_dt >= NOW())"
    )->fetchAll();

    $terrByCrew = [];
    foreach ($tRows as $r) {
        $terrByCrew[(int) $r['crew_id']][] = $r['name'];
    }

    $fpMap = field_permissions_map('Crew', 'crew');
    foreach ($crews as &$c) {
        $c['created_by_name']  = $c['created_by_name'] ?: current_user()['full_name'];
        $c['created_time_fmt'] = format_fsm_dt($c['created_at']);
        $c['territories']      = $terrByCrew[(int) $c['crew_id']] ?? [];
        if (field_is_hidden($fpMap, 'size')) {
            $c['size'] = null;
        }
        if (field_is_hidden($fpMap, 'description')) {
            $c['description'] = '';
        }
    }

    json_response(true, 'OK', ['crews' => $crews]);
}

function crew_handle_save(): never
{
    require_post_csrf();
    if (!can_manage_crew()) {
        json_response(false, 'You do not have permission to create or edit crews.', [], 403);
    }

    $fpMap   = field_permissions_map('Crew', 'crew');
    $orgId   = active_org_id();
    $id      = (int) ($_POST['id'] ?? 0);
    $name    = trim((string) ($_POST['name'] ?? ''));
    $sizeRaw = (field_is_hidden($fpMap, 'size') || field_is_readonly($fpMap, 'size')) ? '' : trim((string) ($_POST['size'] ?? ''));
    $size    = $sizeRaw !== '' ? max(1, (int) $sizeRaw) : null;
    $desc    = (field_is_hidden($fpMap, 'description') || field_is_readonly($fpMap, 'description')) ? '' : trim((string) ($_POST['description'] ?? ''));

    if ($name === '') {
        json_response(false, 'Crew Name is required.', [], 422);
    }

    $dup = org_query('SELECT crew_id FROM crews WHERE org_id = :org_id AND name = :name AND crew_id != :cid LIMIT 1', [
        ':name' => $name, ':cid' => $id,
    ])->fetch();
    if ($dup) {
        json_response(false, 'A crew with this name already exists.', [], 422);
    }

    $actorId = (int) current_user()['user_id'];

    if ($id > 0) {
        if ($size !== null) {
            $cnt = (int) org_query(
                'SELECT COUNT(*) FROM crew_members WHERE crew_id = :cid AND org_id = :org_id AND (end_dt IS NULL OR end_dt >= NOW())',
                [':cid' => $id]
            )->fetchColumn();
            if ($cnt > $size) {
                json_response(false, 'Crew Size cannot be smaller than the current number of active members.', [], 422);
            }
        }
        org_query(
            'UPDATE crews SET name = :name, size = :sz, description = :descr, modified_by = :mb, modified_at = NOW() WHERE crew_id = :cid AND org_id = :org_id',
            [':name' => $name, ':sz' => $size, ':descr' => $desc, ':mb' => $actorId, ':cid' => $id]
        );
        json_response(true, 'Crew updated successfully.', ['id' => $id]);
    }

    $ins = db()->prepare('INSERT INTO crews (org_id, name, size, description, is_active, created_by, created_at) VALUES (?, ?, ?, ?, 1, ?, NOW())');
    $ins->execute([$orgId, $name, $size, $desc, $actorId]);
    $newId = (int) db()->lastInsertId();
    json_response(true, 'Crew created successfully.', ['id' => $newId]);
}

function crew_handle_deactivate(): never
{
    require_post_csrf();
    if (!can('crew', 'delete') || !can('user_management', 'any')) {
        json_response(false, 'You do not have permission to deactivate crews.', [], 403);
    }

    $crewId = (int) ($_POST['crew_id'] ?? 0);
    $crew = org_query('SELECT crew_id, is_active FROM crews WHERE crew_id = :cid AND org_id = :org_id LIMIT 1', [':cid' => $crewId])->fetch();
    if (!$crew) {
        json_response(false, 'Crew not found.', [], 404);
    }

    $actorId = (int) current_user()['user_id'];
    $pdo = db();
    $pdo->beginTransaction();
    try {
        org_query('UPDATE crews SET is_active = 0, modified_by = :mb, modified_at = NOW() WHERE crew_id = :cid AND org_id = :org_id', [
            ':mb' => $actorId, ':cid' => $crewId,
        ]);
        org_query('UPDATE crew_members SET end_dt = NOW() WHERE crew_id = :cid AND org_id = :org_id AND (end_dt IS NULL OR end_dt > NOW())', [
            ':cid' => $crewId,
        ]);
        org_query('UPDATE crew_territories SET end_dt = NOW() WHERE crew_id = :cid AND org_id = :org_id AND (end_dt IS NULL OR end_dt > NOW())', [
            ':cid' => $crewId,
        ]);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_response(false, 'Failed to deactivate crew: ' . $e->getMessage(), [], 500);
    }

    json_response(true, 'Crew deactivated and moved to Inactive Crew.');
}

function crew_handle_save_member(): never
{
    require_post_csrf();
    if (!can_manage_crew()) {
        json_response(false, 'You do not have permission to manage crew members.', [], 403);
    }

    $orgId    = active_org_id();
    $id       = (int) ($_POST['id'] ?? 0);
    $crewId   = (int) ($_POST['crew_id'] ?? 0);
    $userId   = (int) ($_POST['user_id'] ?? 0);
    $startRaw = trim((string) ($_POST['start_dt'] ?? ''));
    $endRaw   = trim((string) ($_POST['end_dt'] ?? ''));
    $isLead   = !empty($_POST['is_lead']) ? 1 : 0;

    if ($crewId <= 0 || $startRaw === '') {
        json_response(false, 'Crew and Start Date Time are required.', [], 422);
    }

    $crew = org_query('SELECT * FROM crews WHERE crew_id = :cid AND org_id = :org_id LIMIT 1', [':cid' => $crewId])->fetch();
    if (!$crew || (int) $crew['is_active'] === 0) {
        json_response(false, 'Active crew not found.', [], 404);
    }

    $existingMember = null;
    if ($id > 0) {
        $existingMember = org_query('SELECT * FROM crew_members WHERE id = :id AND crew_id = :cid AND org_id = :org_id LIMIT 1', [
            ':id' => $id, ':cid' => $crewId,
        ])->fetch();
        if (!$existingMember) {
            json_response(false, 'Crew member record not found.', [], 404);
        }
        $userId = (int) $existingMember['user_id'];
    }

    if ($userId <= 0) {
        json_response(false, 'Service Resource is required.', [], 422);
    }

    $startTs = strtotime($startRaw);
    $endTs   = $endRaw !== '' ? strtotime($endRaw) : null;
    if (!$startTs || ($endRaw !== '' && !$endTs)) {
        json_response(false, 'Invalid date/time format.', [], 422);
    }
    if ($endTs !== null && $endTs < $startTs) {
        json_response(false, 'End Date Time cannot be earlier than Start Date Time.', [], 422);
    }

    $startSql = date('Y-m-d H:i:s', $startTs);
    $endSql   = $endTs !== null ? date('Y-m-d H:i:s', $endTs) : null;

    if ($existingMember) {
        $oldStartTs = strtotime($existingMember['start_dt']);
        if ($oldStartTs < time() && $startSql !== date('Y-m-d H:i:s', $oldStartTs)) {
            json_response(false, 'Past Start Date Time is not editable.', [], 422);
        }
        if (!empty($existingMember['end_dt']) && strtotime($existingMember['end_dt']) < time()) {
            json_response(false, 'Past End Date Time is not editable.', [], 422);
        }
    }

    $u = org_query(
        "SELECT u.user_id, u.status, p.name AS profile_name
         FROM users u INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
         WHERE u.user_id = :uid AND u.org_id = :org_id LIMIT 1",
        [':uid' => $userId]
    )->fetch();
    if (!$u || $u['status'] !== 'Active' || !in_array($u['profile_name'], ['Field Agent', 'Limited Field Agent'], true)) {
        json_response(false, 'Only Active Field Agents can be added as Crew Members.', [], 422);
    }

    $crewTerr = org_query(
        "SELECT ct.territory_id, t.name AS territory_name
         FROM crew_territories ct
         INNER JOIN territories t ON t.territory_id = ct.territory_id AND t.org_id = ct.org_id
         WHERE ct.crew_id = :cid AND ct.org_id = :org_id
           AND ct.start_dt <= :sd
           AND COALESCE(ct.end_dt, '9999-12-31 23:59:59') >= COALESCE(:ed, '9999-12-31 23:59:59')
         LIMIT 1",
        [':cid' => $crewId, ':sd' => $startSql, ':ed' => $endSql]
    )->fetch();

    if (!$crewTerr) {
        $tName = org_query(
            'SELECT t.name FROM crew_territories ct INNER JOIN territories t ON t.territory_id = ct.territory_id AND t.org_id = ct.org_id WHERE ct.crew_id = :cid AND ct.org_id = :org_id LIMIT 1',
            [':cid' => $crewId]
        )->fetchColumn() ?: 'crew';
        json_response(false, "SR is not available in {$tName} territory at selected time", [], 422);
    }

    $ut = org_query(
        "SELECT id FROM user_territories
         WHERE org_id = :org_id AND user_id = :uid AND territory_id = :tid
           AND start_dt <= :sd
           AND COALESCE(end_dt, '9999-12-31 23:59:59') >= COALESCE(:ed, '9999-12-31 23:59:59')
         LIMIT 1",
        [':uid' => $userId, ':tid' => (int) $crewTerr['territory_id'], ':sd' => $startSql, ':ed' => $endSql]
    )->fetch();
    if (!$ut) {
        json_response(false, "SR is not available in {$crewTerr['territory_name']} territory at selected time", [], 422);
    }

    $overlap = org_query(
        "SELECT cm.id, cm.start_dt, cm.end_dt, c.name AS crew_name
         FROM crew_members cm
         INNER JOIN crews c ON c.crew_id = cm.crew_id AND c.org_id = cm.org_id
         WHERE cm.org_id = :org_id AND cm.user_id = :uid AND cm.id != :id
           AND cm.start_dt <= COALESCE(:ed, '9999-12-31 23:59:59')
           AND COALESCE(cm.end_dt, '9999-12-31 23:59:59') >= :sd
         LIMIT 1",
        [':uid' => $userId, ':id' => $id, ':ed' => $endSql, ':sd' => $startSql]
    )->fetch();
    if ($overlap) {
        $ovStart = format_fsm_date($overlap['start_dt']);
        $ovEnd   = $overlap['end_dt'] ? format_fsm_date($overlap['end_dt']) : 'Ongoing';
        json_response(false, "SR present in other/same crew ({$overlap['crew_name']}  {$ovStart} to {$ovEnd})", [], 422);
    }

    if (!empty($crew['size']) && ($endTs === null || $endTs >= time())) {
        $cnt = (int) org_query(
            "SELECT COUNT(*) FROM crew_members
             WHERE crew_id = :cid AND org_id = :org_id AND id != :id
               AND (end_dt IS NULL OR end_dt >= NOW())",
            [':cid' => $crewId, ':id' => $id]
        )->fetchColumn();
        if ($cnt >= (int) $crew['size']) {
            json_response(false, 'Active members cannot exceed Crew Size (' . (int) $crew['size'] . ').', [], 422);
        }
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        if ($id > 0) {
            org_query('UPDATE crew_members SET start_dt = :sd, end_dt = :ed WHERE id = :id AND crew_id = :cid AND org_id = :org_id', [
                ':sd' => $startSql, ':ed' => $endSql, ':id' => $id, ':cid' => $crewId,
            ]);
            if ($endSql !== null && strtotime($endSql) <= time() && (int) $crew['lead_user_id'] === $userId) {
                org_query('UPDATE crews SET lead_user_id = NULL WHERE crew_id = :cid AND org_id = :org_id', [':cid' => $crewId]);
                org_query('UPDATE crew_members SET is_lead = 0 WHERE id = :id AND org_id = :org_id', [':id' => $id]);
            }
        } else {
            if ($isLead) {
                org_query('UPDATE crew_members SET is_lead = 0 WHERE crew_id = :cid AND org_id = :org_id', [':cid' => $crewId]);
                org_query('UPDATE crews SET lead_user_id = :uid WHERE crew_id = :cid AND org_id = :org_id', [':uid' => $userId, ':cid' => $crewId]);
            }
            $ins = $pdo->prepare(
                'INSERT INTO crew_members (org_id, crew_id, user_id, start_dt, end_dt, is_lead, created_by, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, NOW())'
            );
            $ins->execute([$orgId, $crewId, $userId, $startSql, $endSql, $isLead, (int) current_user()['user_id']]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_response(false, 'Failed to save crew member: ' . $e->getMessage(), [], 500);
    }

    json_response(true, $id > 0 ? 'Crew member updated.' : 'Crew member added.');
}

function crew_handle_set_lead(): never
{
    require_post_csrf();
    if (!can_manage_crew()) {
        json_response(false, 'You do not have permission to change the crew lead.', [], 403);
    }

    $crewId = (int) ($_POST['crew_id'] ?? 0);
    $userId = (int) ($_POST['user_id'] ?? 0);

    $chk = org_query(
        'SELECT id FROM crew_members WHERE crew_id = :cid AND user_id = :uid AND org_id = :org_id AND (end_dt IS NULL OR end_dt >= NOW()) LIMIT 1',
        [':cid' => $crewId, ':uid' => $userId]
    )->fetch();
    if (!$chk) {
        json_response(false, 'Selected user is not an active member of this crew.', [], 422);
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        org_query('UPDATE crew_members SET is_lead = 0 WHERE crew_id = :cid AND org_id = :org_id', [':cid' => $crewId]);
        org_query('UPDATE crew_members SET is_lead = 1 WHERE crew_id = :cid AND user_id = :uid AND org_id = :org_id AND (end_dt IS NULL OR end_dt >= NOW())', [
            ':cid' => $crewId, ':uid' => $userId,
        ]);
        org_query('UPDATE crews SET lead_user_id = :uid, modified_by = :mb, modified_at = NOW() WHERE crew_id = :cid AND org_id = :org_id', [
            ':uid' => $userId, ':mb' => (int) current_user()['user_id'], ':cid' => $crewId,
        ]);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_response(false, 'Failed to change lead: ' . $e->getMessage(), [], 500);
    }

    json_response(true, 'Crew Lead updated.');
}

function crew_handle_save_territory(): never
{
    require_post_csrf();
    if (!can_manage_crew()) {
        json_response(false, 'You do not have permission to assign territories to a crew.', [], 403);
    }

    $crewId      = (int) ($_POST['crew_id'] ?? 0);
    $territoryId = (int) ($_POST['territory_id'] ?? 0);
    $startRaw    = trim((string) ($_POST['start_dt'] ?? ''));
    $endRaw      = trim((string) ($_POST['end_dt'] ?? ''));

    if ($crewId <= 0 || $territoryId <= 0 || $startRaw === '') {
        json_response(false, 'Crew, Territory, and Start Date Time are required.', [], 422);
    }

    if (!org_query('SELECT crew_id FROM crews WHERE crew_id = :cid AND org_id = :org_id LIMIT 1', [':cid' => $crewId])->fetch()) {
        json_response(false, 'Crew not found.', [], 404);
    }
    if (!org_query('SELECT territory_id FROM territories WHERE territory_id = :tid AND org_id = :org_id LIMIT 1', [':tid' => $territoryId])->fetch()) {
        json_response(false, 'Territory not found.', [], 404);
    }

    $startTs = strtotime($startRaw);
    $endTs   = $endRaw !== '' ? strtotime($endRaw) : null;
    if (!$startTs || ($endRaw !== '' && !$endTs)) {
        json_response(false, 'Invalid date/time format.', [], 422);
    }
    if ($endTs !== null && $endTs < $startTs) {
        json_response(false, 'End Date Time cannot be earlier than Start Date Time.', [], 422);
    }

    $startSql = date('Y-m-d H:i:s', $startTs);
    $endSql   = $endTs !== null ? date('Y-m-d H:i:s', $endTs) : null;

    $hit = org_query(
        "SELECT ct.id, t.name AS territory_name
         FROM crew_territories ct
         INNER JOIN territories t ON t.territory_id = ct.territory_id AND t.org_id = ct.org_id
         WHERE ct.org_id = :org_id AND ct.crew_id = :cid
           AND ct.start_dt <= COALESCE(:ed, '9999-12-31 23:59:59')
           AND COALESCE(ct.end_dt, '9999-12-31 23:59:59') >= :sd
         LIMIT 1",
        [':cid' => $crewId, ':ed' => $endSql, ':sd' => $startSql]
    )->fetch();
    if ($hit) {
        json_response(false, 'This crew already has an overlapping territory assignment (' . $hit['territory_name'] . ').', [], 422);
    }

    $ins = db()->prepare(
        'INSERT INTO crew_territories (org_id, crew_id, territory_id, start_dt, end_dt, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, NOW())'
    );
    $ins->execute([active_org_id(), $crewId, $territoryId, $startSql, $endSql, (int) current_user()['user_id']]);

    json_response(true, 'Territory assigned to crew. Crew is now available as a resource.');
}

function crew_handle_save_skill(): never
{
    require_post_csrf();
    if (!can_manage_crew()) {
        json_response(false, 'You do not have permission to assign skills to a crew.', [], 403);
    }

    $crewId  = (int) ($_POST['crew_id'] ?? 0);
    $skillId = (int) ($_POST['skill_id'] ?? 0);
    $rating  = max(1, min(5, (int) ($_POST['rating'] ?? 3)));

    if ($crewId <= 0 || $skillId <= 0) {
        json_response(false, 'Crew and Skill are required.', [], 422);
    }

    if (!org_query('SELECT crew_id FROM crews WHERE crew_id = :cid AND org_id = :org_id LIMIT 1', [':cid' => $crewId])->fetch()
        || !org_query('SELECT skill_id FROM skills WHERE skill_id = :sid AND org_id = :org_id LIMIT 1', [':sid' => $skillId])->fetch()) {
        json_response(false, 'Crew or Skill not found in this organization.', [], 404);
    }

    $ins = db()->prepare(
        'INSERT INTO crew_skills (org_id, crew_id, skill_id, rating, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE rating = VALUES(rating)'
    );
    $ins->execute([active_org_id(), $crewId, $skillId, $rating, (int) current_user()['user_id']]);

    json_response(true, 'Skill assigned to crew.');
}

function crew_handle_delete_skill(): never
{
    require_post_csrf();
    if (!can_manage_crew()) {
        json_response(false, 'You do not have permission to edit crew skills.', [], 403);
    }

    $id = (int) ($_POST['id'] ?? 0);
    org_query('DELETE FROM crew_skills WHERE id = :id AND org_id = :org_id', [':id' => $id]);
    json_response(true, 'Skill removed from crew.');
}

$action = trim((string) ($_REQUEST['action'] ?? ''));
if ($action !== '') {
    switch ($action) {
        case 'list':
            crew_handle_list();
        case 'save':
            crew_handle_save();
        case 'deactivate':
            crew_handle_deactivate();
        case 'save_member':
            crew_handle_save_member();
        case 'set_lead':
            crew_handle_set_lead();
        case 'save_territory':
            crew_handle_save_territory();
        case 'save_skill':
            crew_handle_save_skill();
        case 'delete_skill':
            crew_handle_delete_skill();
        default:
            json_response(false, 'Unknown action.', [], 400);
    }
}

render_app_start([
    'title'         => 'Workforce - Crew | Zoho FSM',
    'parent_crumb'  => 'Workforce',
    'current_crumb' => 'Crew',
    'active_nav'    => 'crew',
    'extra_styles'  => [module_asset_url('workforce/crew/crew.css')],
]);

if (!can('crew', 'view')) {
    render_access_denied_page();
}

$canManage    = can_manage_crew();
$fpMap        = field_permissions_map('Crew', 'crew');
$totalAnyCrew = (int) org_query('SELECT COUNT(*) FROM crews WHERE org_id = :org_id')->fetchColumn();

require __DIR__ . '/crew.html';

render_app_end([module_asset_url('workforce/crew/crew.js')]);

