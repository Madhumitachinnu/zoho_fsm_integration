<?php
// Workforce > User Details controller.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';
require_once __DIR__ . '/../../includes/partials/empty_state.php';

$userId = (int) ($_GET['id'] ?? 0);
$target = org_query(
    "SELECT u.*, p.name AS profile_name
     FROM users u
     INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
     WHERE u.user_id = :uid AND u.org_id = :org_id LIMIT 1",
    [':uid' => $userId]
)->fetch();

render_app_start([
    'title'         => ($target ? trim(($target['first_name'] ?? '') . ' ' . $target['last_name']) : 'User') . ' | Zoho FSM',
    'parent_crumb'  => 'Workforce',
    'current_crumb' => 'Users',
    'active_nav'    => 'users',
    'extra_styles'  => [module_asset_url('workforce/users/users_view.css')],
]);

if (!can('users', 'view')) {
    render_access_denied_page();
}

if (!$target) {
    echo '<div class="fsm-content"><div class="fsm-card p-5 text-center"><h5>User not found</h5><a href="' . e(url_for('workforce/users/users.php')) . '" class="btn fsm-btn-primary mt-3">Back to Users</a></div></div>';
    render_app_end();
    exit;
}

$fullName = trim(($target['first_name'] ?? '') . ' ' . $target['last_name']);
$isOwn = ((int) $target['user_id'] === (int) current_user()['user_id']);
$scope = $isOwn ? 'own' : 'all';
$isProtectedAdmin = ((int) $target['is_org_admin'] === 1 || (int) $target['is_super_admin'] === 1);

$canEditUser       = can('users', 'edit', $scope) && $target['status'] !== 'Deleted';
$canManageTerr     = can('users', 'manage_territory', $scope) && $target['status'] !== 'Deleted';
$canManageSkills   = can('users', 'manage_skills', $scope) && $target['status'] !== 'Deleted';
$canRemoveUser     = can('user_management', 'remove_user') && !$isProtectedAdmin && $target['status'] !== 'Deleted';
$canChangeProfile  = can('user_management', 'change_profile') && !$isProtectedAdmin;
$canAddUser        = can('user_management', 'add_user');
$canManageNotes    = can('notes', 'create', 'own');
$canDeleteNotes    = can('notes', 'delete', 'own');
$hasOrgAdmin       = org_has_admin();

$userTerritories = org_query(
    "SELECT ut.*, t.name AS territory_name
     FROM user_territories ut
     INNER JOIN territories t ON t.territory_id = ut.territory_id AND t.org_id = ut.org_id
     WHERE ut.user_id = :uid AND ut.org_id = :org_id
     ORDER BY ut.start_dt DESC",
    [':uid' => $userId]
)->fetchAll();

$userCrews = org_query(
    "SELECT cm.*, c.name AS crew_name, c.is_active AS crew_active
     FROM crew_members cm
     INNER JOIN crews c ON c.crew_id = cm.crew_id AND c.org_id = cm.org_id
     WHERE cm.user_id = :uid AND cm.org_id = :org_id
     ORDER BY cm.start_dt DESC",
    [':uid' => $userId]
)->fetchAll();

$userSkills = org_query(
    "SELECT us.*, s.name AS skill_name
     FROM user_skills us
     INNER JOIN skills s ON s.skill_id = us.skill_id AND s.org_id = us.org_id
     WHERE us.user_id = :uid AND us.org_id = :org_id
     ORDER BY s.name ASC",
    [':uid' => $userId]
)->fetchAll();

$userNotes = org_query(
    "SELECT n.*, TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS author_name
     FROM user_notes n
     LEFT JOIN users cb ON cb.user_id = n.created_by AND cb.org_id = n.org_id
     WHERE n.user_id = :uid AND n.org_id = :org_id
     ORDER BY n.created_at DESC",
    [':uid' => $userId]
)->fetchAll();

$userTimeOff = org_query(
    "SELECT t.*, r.name AS reason_name
     FROM time_off t
     INNER JOIN time_off_reasons r ON r.reason_id = t.reason_id AND r.org_id = t.org_id
     WHERE t.user_id = :uid AND t.org_id = :org_id
     ORDER BY t.from_datetime DESC",
    [':uid' => $userId]
)->fetchAll();

$userAttendance = org_query(
    "SELECT * FROM attendance WHERE user_id = :uid AND org_id = :org_id ORDER BY attendance_date DESC LIMIT 30",
    [':uid' => $userId]
)->fetchAll();

$userTrips = [];
if (db()->query("SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'trips' LIMIT 1")->fetchColumn()) {
    $userTrips = org_query(
        "SELECT * FROM trips WHERE user_id = :uid AND org_id = :org_id ORDER BY start_time DESC LIMIT 30",
        [':uid' => $userId]
    )->fetchAll();
}

$allProfiles    = get_all_profiles();
$allTerritories = org_query('SELECT territory_id, name FROM territories WHERE org_id = :org_id AND is_active = 1 ORDER BY name ASC')->fetchAll();
$allSkills      = org_query('SELECT skill_id, name FROM skills WHERE org_id = :org_id ORDER BY name ASC')->fetchAll();

$transferUsers = org_query(
    "SELECT user_id, TRIM(CONCAT(COALESCE(first_name,''), ' ', last_name)) AS full_name
     FROM users WHERE org_id = :org_id AND status = 'Active' AND user_id != :uid ORDER BY full_name ASC",
    [':uid' => $userId]
)->fetchAll();

$inviteUrl = '';
if ($target['status'] === 'Unconfirmed' && !empty($target['invite_token'])) {
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $host   = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $inviteUrl = $scheme . '://' . $host . url_for('workforce/users/accept_invite.php?token=' . urlencode($target['invite_token']));
}

$statusMeta = match ($target['status']) {
    'Active'      => ['class' => 'text-success', 'icon' => 'bi-check-circle-fill'],
    'Unconfirmed' => ['class' => 'text-warning', 'icon' => 'bi-clock-fill'],
    'Inactive'    => ['class' => 'text-secondary', 'icon' => 'bi-pause-circle-fill'],
    default       => ['class' => 'text-danger', 'icon' => 'bi-x-circle-fill'],
};

$addressLine2 = trim(($target['city'] ?? '') . ($target['state'] ? ', ' . $target['state'] : '') . ' ' . ($target['zip'] ?? ''));

require __DIR__ . '/users_view.html';

render_app_end([module_asset_url('workforce/users/users_view.js')]);

