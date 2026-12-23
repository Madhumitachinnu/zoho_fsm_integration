<?php
// Workforce > Users controller and JSON action endpoints.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

function users_handle_list(): never
{
    require_perm_ajax('users', 'view');

    $status = (string) ($_GET['status'] ?? 'Active');
    $allowedStatuses = ['Active', 'Inactive', 'Unconfirmed', 'Deleted'];
    if (!in_array($status, $allowedStatuses, true)) {
        $status = 'Active';
    }

    $page    = max(1, (int) ($_GET['page'] ?? 1));
    $perPage = (int) ($_GET['per_page'] ?? 10);
    if (!in_array($perPage, [10, 25, 50], true)) {
        $perPage = 10;
    }

    $where = ['u.org_id = :org_id', 'u.status = :status'];
    $params = [':status' => $status];

    if (!can('users', 'view', 'all')) {
        $where[] = 'u.user_id = :own_uid';
        $params[':own_uid'] = (int) current_user()['user_id'];
    }

    $headerProfileId = (int) ($_GET['header_profile_id'] ?? 0);
    $filterProfileId = (int) ($_GET['profile_id'] ?? 0);
    $effProfileId = $headerProfileId > 0 ? $headerProfileId : $filterProfileId;
    if ($effProfileId > 0) {
        $where[] = 'u.profile_id = :pid';
        $params[':pid'] = $effProfileId;
    }

    $likeFields = ['first_name', 'last_name', 'email', 'employee_id', 'city', 'country', 'mobile', 'phone', 'state', 'street', 'zip'];
    foreach ($likeFields as $f) {
        $val = trim((string) ($_GET[$f] ?? ''));
        if ($val !== '') {
            $where[] = "COALESCE(u.$f, '') LIKE :f_$f";
            $params[":f_$f"] = '%' . $val . '%';
        }
    }

    $whereSql = implode(' AND ', $where);
    $total = (int) org_query("SELECT COUNT(*) FROM users u WHERE $whereSql", $params)->fetchColumn();

    $totalPages = max(1, (int) ceil($total / $perPage));
    if ($page > $totalPages) {
        $page = $totalPages;
    }
    $offset = ($page - 1) * $perPage;

    $sql = "SELECT u.*, u.user_id AS id, p.name AS profile_name,
                   TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) AS full_name,
                   TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS created_by_name
            FROM users u
            INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
            LEFT JOIN users cb ON cb.user_id = u.created_by AND cb.org_id = u.org_id
            WHERE $whereSql
            ORDER BY u.created_time DESC, u.user_id DESC
            LIMIT $perPage OFFSET $offset";

    $rows = org_query($sql, $params)->fetchAll();

    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $host   = $_SERVER['HTTP_HOST'] ?? 'localhost';

    $fpMap = field_permissions_map('Users', 'users');
    foreach ($rows as &$r) {
        $r['created_by_name']  = $r['created_by_name'] ?: current_user()['full_name'];
        $r['created_time_fmt'] = format_fsm_dt($r['created_time']);
        $r['initials']         = user_initials($r['full_name']);
        $r['invite_url']       = ($r['status'] === 'Unconfirmed' && !empty($r['invite_token']))
            ? $scheme . '://' . $host . url_for('workforce/users/accept_invite.php?token=' . urlencode($r['invite_token']))
            : '';
        $r['invite_expires_fmt'] = !empty($r['invite_expires_at']) ? format_fsm_dt($r['invite_expires_at']) : '';
        foreach (['first_name', 'employee_id', 'mobile', 'phone', 'street', 'city', 'state', 'country', 'zip', 'language'] as $fk) {
            if (field_is_hidden($fpMap, $fk)) {
                $r[$fk] = '';
            }
        }
    }

    json_response(true, 'OK', [
        'users'       => $rows,
        'total'       => $total,
        'page'        => $page,
        'per_page'    => $perPage,
        'total_pages' => $totalPages,
    ]);
}

function users_handle_create(): never
{
    require_post_csrf();
    require_perm_ajax('user_management', 'add_user');

    $orgId      = active_org_id();
    $fpMap      = field_permissions_map('Users', 'users');
    $firstName  = (field_is_hidden($fpMap, 'first_name') || field_is_readonly($fpMap, 'first_name')) ? '' : trim((string) ($_POST['first_name'] ?? ''));
    $lastName   = trim((string) ($_POST['last_name'] ?? ''));
    $employeeId = (field_is_hidden($fpMap, 'employee_id') || field_is_readonly($fpMap, 'employee_id')) ? '' : trim((string) ($_POST['employee_id'] ?? ''));
    $email      = strtolower(trim((string) ($_POST['email'] ?? '')));
    $profileId  = (int) ($_POST['profile_id'] ?? 0);
    $language   = (field_is_hidden($fpMap, 'language') || field_is_readonly($fpMap, 'language')) ? 'English - United States' : (trim((string) ($_POST['language'] ?? 'English - United States')) ?: 'English - United States');

    if ($lastName === '' || $email === '' || $profileId <= 0) {
        json_response(false, 'Last Name, Email, and Profile are required.', [], 422);
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        json_response(false, 'Please enter a valid email address.', [], 422);
    }

    $profile = org_query('SELECT profile_id, name FROM profiles WHERE profile_id = :pid AND org_id = :org_id LIMIT 1', [':pid' => $profileId])->fetch();
    if (!$profile) {
        json_response(false, 'Selected profile does not exist in this organization.', [], 422);
    }

    $isTargetAdminProfile = ($profile['name'] === 'Administrator');
    if ($isTargetAdminProfile && org_has_admin()) {
        json_response(false, 'This organization already has an Administrator. Only one Administrator is allowed per organization.', [], 422);
    }

    if (org_query('SELECT user_id FROM users WHERE org_id = :org_id AND email = :email LIMIT 1', [':email' => $email])->fetch()) {
        json_response(false, 'A user with this email already exists in the organization.', [], 422);
    }

    if ($employeeId !== '') {
        if (org_query('SELECT user_id FROM users WHERE org_id = :org_id AND employee_id = :eid LIMIT 1', [':eid' => $employeeId])->fetch()) {
            json_response(false, 'A user with this Employee Id already exists in the organization.', [], 422);
        }
    }

    $token   = bin2hex(random_bytes(24));
    $actorId = (int) current_user()['user_id'];
    $pdo     = db();
    $pdo->beginTransaction();

    try {
        $seqStmt = $pdo->prepare('SELECT next_employee_no FROM organizations WHERE org_id = ? FOR UPDATE');
        $seqStmt->execute([$orgId]);
        $employeeNo = (int) ($seqStmt->fetchColumn() ?: 1);

        $pdo->prepare('UPDATE organizations SET next_employee_no = next_employee_no + 1 WHERE org_id = ?')->execute([$orgId]);

        $finalEmpId = $employeeId !== '' ? $employeeId : (string) $employeeNo;
        if (org_query('SELECT user_id FROM users WHERE org_id = :org_id AND employee_id = :eid LIMIT 1', [':eid' => $finalEmpId])->fetch()) {
            $finalEmpId = (string) $employeeNo . '-' . substr($token, 0, 4);
        }

        $isOrgAdminVal = $isTargetAdminProfile ? 1 : null;
        $ins = $pdo->prepare(
            "INSERT INTO users (org_id, employee_no, employee_id, first_name, last_name, email, language, profile_id, status, is_super_admin, is_org_admin, invite_token, invite_sent_at, invite_expires_at, created_by, created_time)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Unconfirmed', ?, ?, ?, NOW(), DATE_ADD(NOW(), INTERVAL 7 DAY), ?, NOW())"
        );
        $ins->execute([
            $orgId,
            $employeeNo,
            $finalEmpId,
            $firstName,
            $lastName,
            $email,
            $language,
            $profileId,
            $isTargetAdminProfile ? 1 : 0,
            $isOrgAdminVal,
            $token,
            $actorId,
        ]);
        $newId = (int) $pdo->lastInsertId();
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_response(false, 'Unable to invite user: ' . $e->getMessage(), [], 422);
    }

    log_user_timeline($newId, 'created', 'User invited with profile "' . $profile['name'] . '" (Employee #' . $employeeNo . ')');

    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $host   = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $inviteUrl = $scheme . '://' . $host . url_for('workforce/users/accept_invite.php?token=' . urlencode($token));

    json_response(true, 'User invited successfully.', [
        'id'          => $newId,
        'employee_no' => $employeeNo,
        'invite_url'  => $inviteUrl,
    ]);
}

function users_handle_update(): never
{
    require_post_csrf();

    $userId = (int) ($_POST['id'] ?? 0);
    $scope = ($userId === (int) current_user()['user_id']) ? 'own' : 'all';
    require_perm_ajax('users', 'edit', $scope);

    $existing = org_query(
        "SELECT u.*, p.name AS profile_name
         FROM users u
         INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
         WHERE u.user_id = :uid AND u.org_id = :org_id LIMIT 1",
        [':uid' => $userId]
    )->fetch();

    if (!$existing || $existing['status'] === 'Deleted') {
        json_response(false, 'User not found.', [], 404);
    }

    $firstName  = trim((string) ($_POST['first_name'] ?? ''));
    $lastName   = trim((string) ($_POST['last_name'] ?? ''));
    $employeeId = trim((string) ($_POST['employee_id'] ?? ''));
    $newProfId  = (int) ($_POST['profile_id'] ?? $existing['profile_id']);
    $phone      = trim((string) ($_POST['phone'] ?? ''));
    $mobile     = trim((string) ($_POST['mobile'] ?? ''));
    $language   = trim((string) ($_POST['language'] ?? 'English - United States')) ?: 'English - United States';
    $street     = trim((string) ($_POST['street'] ?? ''));
    $city       = trim((string) ($_POST['city'] ?? ''));
    $state      = trim((string) ($_POST['state'] ?? ''));
    $zip        = trim((string) ($_POST['zip'] ?? ''));
    $country    = trim((string) ($_POST['country'] ?? ''));

    if ($lastName === '') {
        json_response(false, 'Last Name is required.', [], 422);
    }

    $finalEmpId = $employeeId !== '' ? $employeeId : (string) $existing['employee_no'];
    if (org_query('SELECT user_id FROM users WHERE org_id = :org_id AND employee_id = :eid AND user_id != :uid LIMIT 1', [':eid' => $finalEmpId, ':uid' => $userId])->fetch()) {
        json_response(false, 'Another user in this organization already has this Employee Id.', [], 422);
    }

    $profileChanged = ($newProfId !== (int) $existing['profile_id']);
    $newProfileName = $existing['profile_name'];

    if ($profileChanged) {
        if (!can('user_management', 'change_profile')) {
            json_response(false, 'You do not have permission to change user profiles.', [], 403);
        }
        if ((int) $existing['is_org_admin'] === 1 || (int) $existing['is_super_admin'] === 1) {
            json_response(false, 'The organization Administrator profile cannot be changed.', [], 422);
        }
        $isFieldAgent = in_array($existing['profile_name'], ['Field Agent', 'Limited Field Agent'], true);
        if ($isFieldAgent && has_open_appointments($userId)) {
            json_response(false, 'Cannot change profile of a Field Agent with open service appointments.', [], 422);
        }
        $np = org_query('SELECT profile_id, name FROM profiles WHERE profile_id = :pid AND org_id = :org_id LIMIT 1', [':pid' => $newProfId])->fetch();
        if (!$np) {
            json_response(false, 'Selected profile not found in this organization.', [], 422);
        }
        if ($np['name'] === 'Administrator' && org_has_admin()) {
            json_response(false, 'This organization already has an Administrator. Only one Administrator is allowed per organization.', [], 422);
        }
        $newProfileName = $np['name'];
    }

    org_query(
        'UPDATE users
         SET first_name=:fn, last_name=:ln, employee_id=:eid, profile_id=:pid, phone=:ph, mobile=:mob, language=:lang, street=:st, city=:ct, state=:stt, zip=:zp, country=:co, modified_by=:mb, modified_time=NOW()
         WHERE user_id=:uid AND org_id=:org_id',
        [
            ':fn' => $firstName, ':ln' => $lastName, ':eid' => $finalEmpId, ':pid' => $newProfId,
            ':ph' => $phone, ':mob' => $mobile, ':lang' => $language,
            ':st' => $street, ':ct' => $city, ':stt' => $state, ':zp' => $zip, ':co' => $country,
            ':mb' => (int) current_user()['user_id'], ':uid' => $userId,
        ]
    );

    if ($profileChanged) {
        log_user_timeline($userId, 'profile_changed', 'Profile changed from "' . $existing['profile_name'] . '" to "' . $newProfileName . '"');
    }
    log_user_timeline($userId, 'updated', 'User information updated');

    json_response(true, 'User updated successfully.');
}

function users_handle_toggle_status(): never
{
    require_post_csrf();
    require_perm_ajax('user_management', 'remove_user');

    $userId    = (int) ($_POST['user_id'] ?? 0);
    $newStatus = (string) ($_POST['status'] ?? '');

    if (!in_array($newStatus, ['Active', 'Inactive'], true)) {
        json_response(false, 'Invalid target status.', [], 422);
    }

    $u = org_query(
        "SELECT u.*, p.name AS profile_name
         FROM users u
         INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
         WHERE u.user_id = :uid AND u.org_id = :org_id LIMIT 1",
        [':uid' => $userId]
    )->fetch();

    if (!$u || $u['status'] === 'Deleted') {
        json_response(false, 'User not found.', [], 404);
    }
    if ((int) $u['is_org_admin'] === 1 || (int) $u['is_super_admin'] === 1) {
        json_response(false, 'The organization Administrator cannot be deactivated.', [], 422);
    }
    if ($newStatus === 'Inactive') {
        $isFieldAgent = in_array($u['profile_name'], ['Field Agent', 'Limited Field Agent'], true);
        if ($isFieldAgent && has_open_appointments($userId)) {
            json_response(false, 'Cannot deactivate a Field Agent who has open service appointments.', [], 422);
        }
    }

    org_query(
        'UPDATE users SET status = :st, modified_by = :mb, modified_time = NOW() WHERE user_id = :uid AND org_id = :org_id',
        [':st' => $newStatus, ':mb' => (int) current_user()['user_id'], ':uid' => $userId]
    );

    log_user_timeline($userId, 'status_changed', 'User status changed from ' . $u['status'] . ' to ' . $newStatus);

    json_response(true, 'User ' . ($newStatus === 'Inactive' ? 'deactivated' : 'activated') . ' successfully.');
}

function users_handle_delete(): never
{
    require_post_csrf();
    require_perm_ajax('user_management', 'remove_user');

    $userId     = (int) ($_POST['user_id'] ?? 0);
    $transferTo = (int) ($_POST['transfer_to_user_id'] ?? 0);

    if ($userId <= 0 || $transferTo <= 0 || $userId === $transferTo) {
        json_response(false, 'Please select a valid user to transfer ownership to.', [], 422);
    }

    $u = org_query(
        "SELECT u.*, p.name AS profile_name
         FROM users u
         INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
         WHERE u.user_id = :uid AND u.org_id = :org_id LIMIT 1",
        [':uid' => $userId]
    )->fetch();

    if (!$u || $u['status'] === 'Deleted') {
        json_response(false, 'User not found.', [], 404);
    }
    if ((int) $u['is_org_admin'] === 1 || (int) $u['is_super_admin'] === 1) {
        json_response(false, 'The organization Administrator cannot be deleted.', [], 422);
    }
    $isFieldAgent = in_array($u['profile_name'], ['Field Agent', 'Limited Field Agent'], true);
    if ($isFieldAgent && has_open_appointments($userId)) {
        json_response(false, 'Cannot delete a Field Agent who has open service appointments.', [], 422);
    }

    $targetOwner = org_query(
        "SELECT user_id, TRIM(CONCAT(COALESCE(first_name,''), ' ', last_name)) AS full_name
         FROM users WHERE user_id = :tid AND org_id = :org_id AND status = 'Active' LIMIT 1",
        [':tid' => $transferTo]
    )->fetch();
    if (!$targetOwner) {
        json_response(false, 'Ownership transfer target must be an Active user in this organization.', [], 422);
    }

    $actorId = (int) current_user()['user_id'];
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $leadCrews = org_query('SELECT crew_id FROM crews WHERE org_id = :org_id AND lead_user_id = :uid', [':uid' => $userId])->fetchAll();
        foreach ($leadCrews as $c) {
            $cid = (int) $c['crew_id'];
            org_query('UPDATE crews SET lead_user_id = :tto, modified_by = :mb, modified_at = NOW() WHERE crew_id = :cid AND org_id = :org_id', [
                ':tto' => $transferTo, ':mb' => $actorId, ':cid' => $cid,
            ]);
            org_query('UPDATE crew_members SET is_lead = 0 WHERE crew_id = :cid AND org_id = :org_id AND user_id = :uid', [
                ':cid' => $cid, ':uid' => $userId,
            ]);
            org_query('UPDATE crew_members SET is_lead = 1 WHERE crew_id = :cid AND org_id = :org_id AND user_id = :tto AND end_dt IS NULL', [
                ':cid' => $cid, ':tto' => $transferTo,
            ]);
        }

        org_query('UPDATE crew_members SET end_dt = NOW() WHERE org_id = :org_id AND user_id = :uid AND (end_dt IS NULL OR end_dt > NOW())', [':uid' => $userId]);
        org_query('UPDATE user_territories SET end_dt = NOW() WHERE org_id = :org_id AND user_id = :uid AND (end_dt IS NULL OR end_dt > NOW())', [':uid' => $userId]);
        org_query('UPDATE user_notes SET created_by = :tto WHERE org_id = :org_id AND created_by = :uid', [':tto' => $transferTo, ':uid' => $userId]);
        org_query("UPDATE users SET status = 'Deleted', invite_token = NULL, modified_by = :mb, modified_time = NOW() WHERE user_id = :uid AND org_id = :org_id", [
            ':mb' => $actorId, ':uid' => $userId,
        ]);

        log_user_timeline($userId, 'status_changed', 'User deleted permanently; ownership transferred to ' . $targetOwner['full_name']);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_response(false, 'Failed to delete user: ' . $e->getMessage(), [], 500);
    }

    json_response(true, 'User deleted and ownership transferred to ' . $targetOwner['full_name'] . '.');
}

function users_handle_reinvite(): never
{
    require_post_csrf();
    require_perm_ajax('user_management', 'add_user');

    $userId = (int) ($_POST['user_id'] ?? 0);
    $u = org_query('SELECT user_id, status FROM users WHERE user_id = :uid AND org_id = :org_id LIMIT 1', [':uid' => $userId])->fetch();

    if (!$u) {
        json_response(false, 'User not found.', [], 404);
    }
    if ($u['status'] !== 'Unconfirmed') {
        json_response(false, 'Only Unconfirmed users can be reinvited.', [], 422);
    }

    $token = bin2hex(random_bytes(24));
    org_query(
        'UPDATE users SET invite_token = :tok, invite_sent_at = NOW(), invite_expires_at = DATE_ADD(NOW(), INTERVAL 7 DAY), modified_by = :mb, modified_time = NOW()
         WHERE user_id = :uid AND org_id = :org_id',
        [':tok' => $token, ':mb' => (int) current_user()['user_id'], ':uid' => $userId]
    );

    log_user_timeline($userId, 'invite_sent', 'Invitation resent (valid 7 days)');

    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $host   = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $inviteUrl = $scheme . '://' . $host . url_for('workforce/users/accept_invite.php?token=' . urlencode($token));

    json_response(true, 'Invitation regenerated successfully.', ['invite_url' => $inviteUrl]);
}

function users_handle_timeline(): never
{
    require_perm_ajax('users', 'view');

    $userId    = (int) ($_GET['user_id'] ?? 0);
    $eventType = trim((string) ($_GET['event_type'] ?? ''));
    $days      = trim((string) ($_GET['days'] ?? 'all'));

    $where = ['org_id = :org_id', 'user_id = :uid'];
    $params = [':uid' => $userId];

    if ($eventType !== '') {
        $where[] = 'event_type = :et';
        $params[':et'] = $eventType;
    }
    if ($days === '7' || $days === '30') {
        $where[] = 'created_at >= DATE_SUB(NOW(), INTERVAL ' . (int) $days . ' DAY)';
    }

    $sql = 'SELECT * FROM user_timeline WHERE ' . implode(' AND ', $where) . ' ORDER BY created_at DESC, timeline_id DESC';
    $rows = org_query($sql, $params)->fetchAll();

    foreach ($rows as &$r) {
        $r['date_fmt'] = format_fsm_date($r['created_at']);
        $r['time_fmt'] = date('h:i A', strtotime($r['created_at']));
    }

    json_response(true, 'OK', ['events' => $rows]);
}

function users_handle_save_territory(): never
{
    require_post_csrf();

    $userId = (int) ($_POST['user_id'] ?? 0);
    $scope  = ($userId === (int) current_user()['user_id']) ? 'own' : 'all';
    require_perm_ajax('users', 'manage_territory', $scope);

    $id          = (int) ($_POST['id'] ?? 0);
    $territoryId = (int) ($_POST['territory_id'] ?? 0);
    $startRaw    = trim((string) ($_POST['start_dt'] ?? ''));
    $endRaw      = trim((string) ($_POST['end_dt'] ?? ''));

    if ($userId <= 0 || $territoryId <= 0 || $startRaw === '') {
        json_response(false, 'Territory and Start Date Time are required.', [], 422);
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

    $terr = org_query('SELECT territory_id, name FROM territories WHERE territory_id = :tid AND org_id = :org_id LIMIT 1', [':tid' => $territoryId])->fetch();
    if (!$terr) {
        json_response(false, 'Territory not found.', [], 404);
    }
    if (!org_query('SELECT user_id FROM users WHERE user_id = :uid AND org_id = :org_id LIMIT 1', [':uid' => $userId])->fetch()) {
        json_response(false, 'User not found in this organization.', [], 404);
    }

    $ov = org_query(
        "SELECT id FROM user_territories
         WHERE org_id = :org_id AND user_id = :uid AND territory_id = :tid AND id != :id
           AND start_dt <= COALESCE(:end_dt, '9999-12-31 23:59:59')
           AND COALESCE(end_dt, '9999-12-31 23:59:59') >= :start_dt
         LIMIT 1",
        [':uid' => $userId, ':tid' => $territoryId, ':id' => $id, ':end_dt' => $endSql, ':start_dt' => $startSql]
    )->fetch();
    if ($ov) {
        json_response(false, 'User already has an overlapping assignment in this territory.', [], 422);
    }

    if ($id > 0) {
        org_query('UPDATE user_territories SET territory_id = :tid, start_dt = :sd, end_dt = :ed WHERE id = :id AND user_id = :uid AND org_id = :org_id', [
            ':tid' => $territoryId, ':sd' => $startSql, ':ed' => $endSql, ':id' => $id, ':uid' => $userId,
        ]);
        log_user_timeline($userId, 'territory_added', 'Territory "' . $terr['name'] . '" updated');
        json_response(true, 'Territory assignment updated.');
    }

    $ins = db()->prepare(
        'INSERT INTO user_territories (org_id, user_id, territory_id, start_dt, end_dt, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, NOW())'
    );
    $ins->execute([active_org_id(), $userId, $territoryId, $startSql, $endSql, (int) current_user()['user_id']]);
    log_user_timeline($userId, 'territory_added', 'Territory "' . $terr['name'] . '" assigned');
    json_response(true, 'Territory assigned to user.');
}

function users_handle_save_skill(): never
{
    require_post_csrf();

    $userId = (int) ($_POST['user_id'] ?? 0);
    $scope  = ($userId === (int) current_user()['user_id']) ? 'own' : 'all';
    require_perm_ajax('users', 'manage_skills', $scope);

    $skillId = (int) ($_POST['skill_id'] ?? 0);
    $rating  = max(1, min(5, (int) ($_POST['rating'] ?? 3)));
    $desc    = trim((string) ($_POST['description'] ?? ''));
    $certId  = trim((string) ($_POST['certificate_id'] ?? ''));
    $auth    = trim((string) ($_POST['issuing_authority'] ?? ''));
    $issueDt = trim((string) ($_POST['issue_date'] ?? '')) ?: null;
    $expDt   = trim((string) ($_POST['expiry_date'] ?? '')) ?: null;
    $renStat = trim((string) ($_POST['renewal_status'] ?? 'Not Required')) ?: 'Not Required';
    $certTyp = trim((string) ($_POST['certificate_type'] ?? 'Optional')) ?: 'Optional';

    if ($userId <= 0 || $skillId <= 0) {
        json_response(false, 'Skill is required.', [], 422);
    }

    $skill = org_query('SELECT skill_id, name FROM skills WHERE skill_id = :sid AND org_id = :org_id LIMIT 1', [':sid' => $skillId])->fetch();
    if (!$skill) {
        json_response(false, 'Skill not found.', [], 404);
    }
    if (!org_query('SELECT user_id FROM users WHERE user_id = :uid AND org_id = :org_id LIMIT 1', [':uid' => $userId])->fetch()) {
        json_response(false, 'User not found in this organization.', [], 404);
    }

    $stmt = db()->prepare(
        'INSERT INTO user_skills (org_id, user_id, skill_id, rating, description, certificate_id, issuing_authority, issue_date, expiry_date, renewal_status, certificate_type, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE rating = VALUES(rating), description = VALUES(description), certificate_id = VALUES(certificate_id),
           issuing_authority = VALUES(issuing_authority), issue_date = VALUES(issue_date), expiry_date = VALUES(expiry_date),
           renewal_status = VALUES(renewal_status), certificate_type = VALUES(certificate_type)'
    );
    $stmt->execute([
        active_org_id(), $userId, $skillId, $rating, $desc, $certId, $auth,
        $issueDt, $expDt, $renStat, $certTyp, (int) current_user()['user_id'],
    ]);

    log_user_timeline($userId, 'skill_assigned', 'Skill "' . $skill['name'] . '" assigned (Level ' . $rating . '/5)');

    json_response(true, 'Skill assigned successfully.');
}

function users_handle_delete_skill(): never
{
    require_post_csrf();

    $id = (int) ($_POST['id'] ?? 0);
    $row = org_query(
        'SELECT us.user_id, s.name AS skill_name FROM user_skills us INNER JOIN skills s ON s.skill_id = us.skill_id AND s.org_id = us.org_id WHERE us.id = :id AND us.org_id = :org_id LIMIT 1',
        [':id' => $id]
    )->fetch();
    if (!$row) {
        json_response(false, 'Skill assignment not found.', [], 404);
    }

    $scope = ((int) $row['user_id'] === (int) current_user()['user_id']) ? 'own' : 'all';
    require_perm_ajax('users', 'manage_skills', $scope);

    org_query('DELETE FROM user_skills WHERE id = :id AND org_id = :org_id', [':id' => $id]);
    log_user_timeline((int) $row['user_id'], 'skill_assigned', 'Skill "' . $row['skill_name'] . '" removed');

    json_response(true, 'Skill removed.');
}

function users_handle_save_note(): never
{
    require_post_csrf();
    require_perm_ajax('notes', 'create', 'own');

    $userId  = (int) ($_POST['user_id'] ?? 0);
    $title   = trim((string) ($_POST['title'] ?? ''));
    $content = trim((string) ($_POST['content'] ?? ''));

    if ($userId <= 0 || $content === '') {
        json_response(false, 'Note content is required.', [], 422);
    }
    if (!org_query('SELECT user_id FROM users WHERE user_id = :uid AND org_id = :org_id LIMIT 1', [':uid' => $userId])->fetch()) {
        json_response(false, 'User not found.', [], 404);
    }

    $ins = db()->prepare('INSERT INTO user_notes (org_id, user_id, title, content, created_by, created_at) VALUES (?, ?, ?, ?, ?, NOW())');
    $ins->execute([active_org_id(), $userId, $title !== '' ? $title : null, $content, (int) current_user()['user_id']]);

    log_user_timeline($userId, 'note_added', 'Note added' . ($title !== '' ? ': "' . $title . '"' : ''));

    json_response(true, 'Note added.');
}

function users_handle_delete_note(): never
{
    require_post_csrf();

    $id = (int) ($_POST['id'] ?? 0);
    $row = org_query('SELECT user_id, created_by FROM user_notes WHERE note_id = :id AND org_id = :org_id LIMIT 1', [':id' => $id])->fetch();
    if (!$row) {
        json_response(false, 'Note not found.', [], 404);
    }

    $scope = ((int) $row['created_by'] === (int) current_user()['user_id']) ? 'own' : 'all';
    require_perm_ajax('notes', 'delete', $scope);

    org_query('DELETE FROM user_notes WHERE note_id = :id AND org_id = :org_id', [':id' => $id]);
    json_response(true, 'Note deleted.');
}

$action = trim((string) ($_REQUEST['action'] ?? ''));
if ($action !== '') {
    switch ($action) {
        case 'list':
            users_handle_list();
        case 'create':
            users_handle_create();
        case 'update':
            users_handle_update();
        case 'toggle_status':
            users_handle_toggle_status();
        case 'delete':
            users_handle_delete();
        case 'reinvite':
            users_handle_reinvite();
        case 'timeline':
            users_handle_timeline();
        case 'save_territory':
            users_handle_save_territory();
        case 'save_skill':
            users_handle_save_skill();
        case 'delete_skill':
            users_handle_delete_skill();
        case 'save_note':
            users_handle_save_note();
        case 'delete_note':
            users_handle_delete_note();
        default:
            json_response(false, 'Unknown action.', [], 400);
    }
}

render_app_start([
    'title'         => 'Workforce - Users | Zoho FSM',
    'parent_crumb'  => 'Workforce',
    'current_crumb' => 'Users',
    'active_nav'    => 'users',
    'extra_styles'  => [module_asset_url('workforce/users/users.css')],
]);

if (!can('users', 'view')) {
    render_access_denied_page();
}

$canAddUser  = can('user_management', 'add_user');
$profiles    = get_all_profiles();
$hasOrgAdmin = org_has_admin();
$fpMap       = field_permissions_map('Users', 'users');

$advFields = [
    'first_name'  => 'First Name',
    'last_name'   => 'Last Name',
    'email'       => 'Email',
    'employee_id' => 'Employee Id',
    'profile_id'  => 'Profile',
    'city'        => 'City',
    'country'     => 'Country',
    'mobile'      => 'Mobile',
    'phone'       => 'Phone',
    'state'       => 'State',
    'street'      => 'Street',
    'zip'         => 'Zip Code',
];

require __DIR__ . '/users.html';

render_app_end([module_asset_url('workforce/users/users.js')]);

