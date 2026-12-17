<?php
// AJAX endpoint to add or update Crew Member dates with Zoho overlap, territory, size, and past-date rules.

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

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
