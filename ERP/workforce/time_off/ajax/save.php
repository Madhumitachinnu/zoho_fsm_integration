<?php
// AJAX endpoint to create or update a Time Off record with overlap, type, and role permission validation.

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();

$orgId     = active_org_id();
$id        = (int) ($_POST['time_off_id'] ?? 0);
$userId    = (int) ($_POST['user_id'] ?? 0);
$type      = trim((string) ($_POST['time_off_type'] ?? 'DateTime'));
$fromRaw   = trim((string) ($_POST['from_datetime'] ?? ''));
$toRaw     = trim((string) ($_POST['to_datetime'] ?? ''));
$reasonId  = (int) ($_POST['reason_id'] ?? 0);
$comments  = trim((string) ($_POST['comments'] ?? ''));

$currentUid = (int) current_user()['user_id'];
if ($id > 0) {
    $existing = org_query('SELECT * FROM time_off WHERE time_off_id = :id AND org_id = :org_id LIMIT 1', [':id' => $id])->fetch();
    if (!$existing) {
        json_response(false, 'Time Off record not found.', [], 404);
    }
    $scope = ((int) $existing['user_id'] === $currentUid) ? 'own' : 'all';
    require_perm_ajax('time_off', 'edit', $scope);
    if (!can('time_off', 'edit', 'all')) {
        $userId = $currentUid;
    }
} else {
    if ($userId <= 0) {
        $userId = $currentUid;
    }
    $scope = ($userId === $currentUid) ? 'own' : 'all';
    require_perm_ajax('time_off', 'create', $scope);
}

if ($userId <= 0 || $fromRaw === '' || $toRaw === '' || $reasonId <= 0) {
    json_response(false, 'Service Resource, Start, End, and Reason are required.', [], 422);
}
if (!in_array($type, ['DateTime', 'Date'], true)) {
    $type = 'DateTime';
}

$fromTs = strtotime($fromRaw);
$toTs   = strtotime($toRaw);
if (!$fromTs || !$toTs) {
    json_response(false, 'Invalid date/time format.', [], 422);
}

if ($type === 'Date') {
    $fromSql = date('Y-m-d 00:00:00', $fromTs);
    $toSql   = date('Y-m-d 23:59:59', $toTs);
    if (strtotime(date('Y-m-d', $toTs)) < strtotime(date('Y-m-d', $fromTs))) {
        json_response(false, 'End Date cannot be earlier than Start Date.', [], 422);
    }
} else {
    $fromSql = date('Y-m-d H:i:s', $fromTs);
    $toSql   = date('Y-m-d H:i:s', $toTs);
    if ($toTs <= $fromTs) {
        json_response(false, 'End Date Time must be after Start Date Time.', [], 422);
    }
}

// Verify Service Resource belongs to active org & is Active
if (!org_query("SELECT user_id FROM users WHERE user_id = :uid AND org_id = :org_id AND status = 'Active' LIMIT 1", [':uid' => $userId])->fetch()) {
    json_response(false, 'Selected Service Resource is not an Active user in this organization.', [], 422);
}

// Verify Reason belongs to active org
if (!org_query('SELECT reason_id FROM time_off_reasons WHERE reason_id = :rid AND org_id = :org_id LIMIT 1', [':rid' => $reasonId])->fetch()) {
    json_response(false, 'Invalid Reason selected.', [], 422);
}

// Overlap validation for same Service Resource within org
$ov = org_query(
    'SELECT time_off_code, from_datetime, to_datetime FROM time_off
     WHERE org_id = :org_id AND user_id = :uid AND time_off_id != :id
       AND from_datetime <= :to_dt AND to_datetime >= :from_dt
     LIMIT 1',
    [':uid' => $userId, ':id' => $id, ':to_dt' => $toSql, ':from_dt' => $fromSql]
)->fetch();
if ($ov) {
    json_response(
        false,
        'Time Off overlaps with existing record ' . $ov['time_off_code'] . ' (' . format_fsm_ddmmyy_time($ov['from_datetime']) . ' to ' . format_fsm_ddmmyy_time($ov['to_datetime']) . ').',
        [],
        422
    );
}

if ($id > 0) {
    org_query(
        'UPDATE time_off SET user_id = :uid, time_off_type = :tp, from_datetime = :fdt, to_datetime = :tdt, reason_id = :rid, comments = :cm, modified_by = :mb, modified_time = NOW()
         WHERE time_off_id = :id AND org_id = :org_id',
        [':uid' => $userId, ':tp' => $type, ':fdt' => $fromSql, ':tdt' => $toSql, ':rid' => $reasonId, ':cm' => $comments, ':mb' => $currentUid, ':id' => $id]
    );
    json_response(true, 'Time Off updated successfully.', ['id' => $id]);
} else {
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $nextNum = ((int) org_query('SELECT COUNT(*) FROM time_off WHERE org_id = :org_id')->fetchColumn()) + 1;
        $code = 'AB-' . $nextNum;
        $ins = $pdo->prepare(
            'INSERT INTO time_off (org_id, time_off_code, user_id, time_off_type, from_datetime, to_datetime, reason_id, comments, created_by, created_time)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())'
        );
        $ins->execute([$orgId, $code, $userId, $type, $fromSql, $toSql, $reasonId, $comments, $currentUid]);
        $newId = (int) $pdo->lastInsertId();
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_response(false, 'Failed to create Time Off: ' . $e->getMessage(), [], 500);
    }
    json_response(true, 'Time Off created successfully (' . $code . ').', ['id' => $newId]);
}
