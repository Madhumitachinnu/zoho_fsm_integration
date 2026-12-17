<?php
// User Details page with left summary cards, Edit/Deactivate/Delete actions, and full Work Profile/Timeline/Notes tabs.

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
]);

if (!can('users', 'view')) {
    render_access_denied_page();
}

if (!$target) {
    echo '<div class="fsm-content"><div class="fsm-card p-5 text-center"><h5>User not found</h5><a href="' . e(url_for('workforce/users/index.php')) . '" class="btn fsm-btn-primary mt-3">Back to Users</a></div></div>';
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
$hasOrgAdmin       = org_has_admin();

// Territories assigned to user
$userTerritories = org_query(
    "SELECT ut.*, t.name AS territory_name
     FROM user_territories ut
     INNER JOIN territories t ON t.territory_id = ut.territory_id AND t.org_id = ut.org_id
     WHERE ut.user_id = :uid AND ut.org_id = :org_id
     ORDER BY ut.start_dt DESC",
    [':uid' => $userId]
)->fetchAll();

// Crews user belongs to (read-only)
$userCrews = org_query(
    "SELECT cm.*, c.name AS crew_name, c.is_active AS crew_active
     FROM crew_members cm
     INNER JOIN crews c ON c.crew_id = cm.crew_id AND c.org_id = cm.org_id
     WHERE cm.user_id = :uid AND cm.org_id = :org_id
     ORDER BY cm.start_dt DESC",
    [':uid' => $userId]
)->fetchAll();

// User Skills
$userSkills = org_query(
    "SELECT us.*, s.name AS skill_name
     FROM user_skills us
     INNER JOIN skills s ON s.skill_id = us.skill_id AND s.org_id = us.org_id
     WHERE us.user_id = :uid AND us.org_id = :org_id
     ORDER BY s.name ASC",
    [':uid' => $userId]
)->fetchAll();

// User Notes
$userNotes = org_query(
    "SELECT n.*, TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS author_name
     FROM user_notes n
     LEFT JOIN users cb ON cb.user_id = n.created_by AND cb.org_id = n.org_id
     WHERE n.user_id = :uid AND n.org_id = :org_id
     ORDER BY n.created_at DESC",
    [':uid' => $userId]
)->fetchAll();

// User Time Off
$userTimeOff = org_query(
    "SELECT t.*, r.name AS reason_name
     FROM time_off t
     INNER JOIN time_off_reasons r ON r.reason_id = t.reason_id AND r.org_id = t.org_id
     WHERE t.user_id = :uid AND t.org_id = :org_id
     ORDER BY t.from_datetime DESC",
    [':uid' => $userId]
)->fetchAll();

// User Attendance Logs
$userAttendance = org_query(
    "SELECT * FROM attendance WHERE user_id = :uid AND org_id = :org_id ORDER BY attendance_date DESC LIMIT 30",
    [':uid' => $userId]
)->fetchAll();

// Lookups
$allProfiles    = get_all_profiles();
$allTerritories = org_query('SELECT territory_id, name FROM territories WHERE org_id = :org_id AND is_active = 1 ORDER BY name ASC')->fetchAll();
$allSkills      = org_query('SELECT skill_id, name FROM skills WHERE org_id = :org_id ORDER BY name ASC')->fetchAll();

// Active users for Transfer Ownership dropdown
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
?>
<div class="fsm-content">
  <!-- Top User Summary Header -->
  <div class="fsm-card p-3 mb-3">
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
      <div class="d-flex align-items-center gap-3">
        <a href="<?= e(url_for('workforce/users/index.php')) ?>" class="btn btn-sm btn-light border rounded-circle" style="width:30px;height:30px;padding:3px;" title="Back to Users">
          <i class="bi bi-arrow-left"></i>
        </a>
        <div class="rounded-circle bg-light border d-flex align-items-center justify-content-center text-secondary" style="width:46px;height:46px;font-size:22px;">
          <i class="bi bi-person-fill"></i>
        </div>
        <div>
          <div class="d-flex align-items-center gap-2">
            <h5 class="fw-semibold mb-0" style="color:#111119;"><?= e($fullName) ?></h5>
            <?php if ($target['is_super_admin']): ?>
              <span class="badge bg-success-subtle text-success border border-success-subtle" style="font-size:11px;">Super Admin</span>
            <?php endif; ?>
          </div>
          <div class="d-flex flex-wrap align-items-center gap-3 mt-1 text-muted" style="font-size:13px;">
            <?php
              $stBadge = match ($target['status']) {
                'Active'      => '<span class="text-success fw-medium"><i class="bi bi-check-circle-fill me-1"></i>Active</span>',
                'Unconfirmed' => '<span class="text-warning fw-medium"><i class="bi bi-clock-fill me-1"></i>Unconfirmed</span>',
                'Inactive'    => '<span class="text-secondary fw-medium"><i class="bi bi-pause-circle-fill me-1"></i>Inactive</span>',
                default       => '<span class="text-danger fw-medium"><i class="bi bi-x-circle-fill me-1"></i>Deleted</span>',
              };
            ?>
            <?= $stBadge ?>
            <span><i class="bi bi-envelope me-1"></i><?= e($target['email']) ?></span>
            <span><i class="bi bi-person-badge me-1"></i><?= e($target['profile_name']) ?></span>
            <?php if (!empty($target['phone'])): ?>
              <span><i class="bi bi-telephone me-1"></i><?= e($target['phone']) ?></span>
            <?php endif; ?>
          </div>
        </div>
      </div>

      <div class="d-flex flex-wrap align-items-center gap-2">
        <?php if ($target['status'] === 'Unconfirmed' && $canAddUser): ?>
          <button type="button" class="btn fsm-btn-secondary btn-sm" id="btnReinviteUser" data-id="<?= $userId ?>">
            <i class="bi bi-send"></i> Reinvite
          </button>
          <?php if ($inviteUrl !== ''): ?>
            <button type="button" class="btn fsm-btn-secondary btn-sm" data-copy-text="<?= e($inviteUrl) ?>">
              <i class="bi bi-link-45deg"></i> Copy invite link
            </button>
          <?php endif; ?>
        <?php endif; ?>

        <?php if ($canEditUser): ?>
          <button type="button" class="btn fsm-btn-primary btn-sm" id="btnOpenEditUser">Edit</button>
        <?php endif; ?>

        <?php if ($canRemoveUser): ?>
          <?php if ($target['status'] === 'Inactive'): ?>
            <button type="button" class="btn fsm-btn-secondary btn-sm text-success" id="btnToggleActive" data-status="Active">Activate</button>
          <?php else: ?>
            <button type="button" class="btn fsm-btn-secondary btn-sm" id="btnToggleActive" data-status="Inactive">Deactivate</button>
          <?php endif; ?>
          <button type="button" class="btn fsm-btn-secondary btn-sm text-danger" id="btnOpenDeleteUser">Delete</button>
        <?php endif; ?>
      </div>
    </div>
  </div>

  <div class="row g-3">
    <!-- Left Summary Column -->
    <div class="col-12 col-lg-4 col-xl-3">
      <!-- User Information Card -->
      <div class="fsm-card p-3 mb-3">
        <div class="d-flex justify-content-between align-items-center mb-2 fw-semibold" style="font-size:14px;cursor:pointer;" onclick="$(this).next().slideToggle(120)">
          <span>User Information</span>
          <i class="bi bi-caret-down-fill" style="font-size:11px;color:#55617a;"></i>
        </div>
        <div style="font-size:13.5px;">
          <div class="row py-1"><div class="col-5 text-muted">First Name</div><div class="col-7"><?= e($target['first_name'] ?: '--') ?></div></div>
          <div class="row py-1"><div class="col-5 text-muted">Last Name</div><div class="col-7"><?= e($target['last_name']) ?></div></div>
          <div class="row py-1"><div class="col-5 text-muted">Employee Id</div><div class="col-7"><?= e($target['employee_id'] ?: '--') ?></div></div>
          <div class="row py-1"><div class="col-5 text-muted">Phone</div><div class="col-7"><?= e($target['phone'] ?: '--') ?></div></div>
          <div class="row py-1"><div class="col-5 text-muted">Mobile</div><div class="col-7"><?= e($target['mobile'] ?: '--') ?></div></div>
          <div class="row py-1"><div class="col-5 text-muted">Language</div><div class="col-7"><?= e($target['language']) ?></div></div>
          <div class="row py-1"><div class="col-5 text-muted">Enable RTL</div><div class="col-7"><?= $target['enable_rtl'] ? 'Yes' : '--' ?></div></div>
          <div class="row py-1"><div class="col-5 text-muted">Status</div><div class="col-7 fw-medium"><?= e($target['status']) ?></div></div>
          <?php if ($target['status'] === 'Unconfirmed'): ?>
            <div class="mt-2 p-2 rounded bg-warning-subtle border border-warning-subtle" style="font-size:12px;">
              <div class="fw-semibold">Invitation Pending</div>
              <div>Sent: <?= e(format_fsm_dt($target['invite_sent_at'])) ?></div>
              <div>Expires: <?= e(format_fsm_dt($target['invite_expires_at'])) ?></div>
              <?php if ($inviteUrl !== ''): ?>
                <div class="mt-1">
                  <a href="<?= e($inviteUrl) ?>" class="text-success fw-medium" target="_blank">Open dev accept link &rarr;</a>
                </div>
              <?php endif; ?>
            </div>
          <?php endif; ?>
        </div>
      </div>

      <!-- Address Card -->
      <div class="fsm-card p-3 mb-3">
        <div class="d-flex justify-content-between align-items-center mb-2 fw-semibold" style="font-size:14px;cursor:pointer;" onclick="$(this).next().slideToggle(120)">
          <span>Address</span>
          <i class="bi bi-caret-down-fill" style="font-size:11px;color:#55617a;"></i>
        </div>
        <div style="font-size:13.5px;">
          <?php if (empty($target['street']) && empty($target['city']) && empty($target['state']) && empty($target['country']) && empty($target['zip'])): ?>
            <div class="text-muted">No Address Found</div>
          <?php else: ?>
            <div><?= e($target['street']) ?></div>
            <div><?= e(trim(($target['city'] ?? '') . ($target['state'] ? ', ' . $target['state'] : '') . ' ' . ($target['zip'] ?? ''))) ?></div>
            <div><?= e($target['country']) ?></div>
          <?php endif; ?>
        </div>
      </div>

      <!-- Territories Card -->
      <div class="fsm-card p-3">
        <div class="d-flex justify-content-between align-items-center mb-2 fw-semibold" style="font-size:14px;cursor:pointer;" onclick="$(this).next().slideToggle(120)">
          <span>Territories</span>
          <i class="bi bi-caret-down-fill" style="font-size:11px;color:#55617a;"></i>
        </div>
        <div style="font-size:13px;">
          <?php if (empty($userTerritories)): ?>
            <div class="text-muted">No Territories Assigned</div>
          <?php else: ?>
            <?php foreach ($userTerritories as $ut): ?>
              <div class="d-flex align-items-start gap-2 mb-2">
                <i class="bi bi-globe2 text-secondary mt-1"></i>
                <div>
                  <div class="fw-medium"><?= e($ut['territory_name']) ?></div>
                  <div class="text-muted">Start Date : <?= e(format_fsm_date($ut['start_dt'])) ?></div>
                  <div class="text-muted">End Date : <?= $ut['end_dt'] ? e(format_fsm_date($ut['end_dt'])) : '-' ?></div>
                </div>
              </div>
            <?php endforeach; ?>
          <?php endif; ?>
        </div>
      </div>
    </div>

    <!-- Right Tabs Column -->
    <div class="col-12 col-lg-8 col-xl-9">
      <div class="fsm-card">
        <ul class="nav fsm-tabs" id="userDetailTabs" role="tablist">
          <li class="nav-item"><a class="nav-link fsm-tab-link active" data-bs-toggle="tab" href="#tabTimeline">Timeline</a></li>
          <li class="nav-item"><a class="nav-link fsm-tab-link" data-bs-toggle="tab" href="#tabCalendar">Calendar</a></li>
          <li class="nav-item"><a class="nav-link fsm-tab-link" data-bs-toggle="tab" href="#tabWorkHistory">Work history</a></li>
          <li class="nav-item"><a class="nav-link fsm-tab-link" data-bs-toggle="tab" href="#tabAvailability">Availability</a></li>
          <li class="nav-item"><a class="nav-link fsm-tab-link" data-bs-toggle="tab" href="#tabWorkProfile">Work profile</a></li>
          <li class="nav-item"><a class="nav-link fsm-tab-link" data-bs-toggle="tab" href="#tabNotes">Notes</a></li>
          <li class="nav-item"><a class="nav-link fsm-tab-link" data-bs-toggle="tab" href="#tabAttachments">Attachments</a></li>
        </ul>

        <div class="tab-content p-4">
          <!-- Timeline Tab -->
          <div class="tab-pane fade show active" id="tabTimeline">
            <p class="text-muted mb-3" style="font-size:13.5px;">All the actions and events related to this Service Resource are recorded in a chronological order.</p>
            <div class="d-flex flex-wrap gap-2 mb-3">
              <select id="tlEventFilter" class="form-select form-select-sm" style="width:185px;">
                <option value="">Show all updates</option>
                <option value="created">Resource Created</option>
                <option value="updated">Profile / Info Updated</option>
                <option value="status_changed">Status Changes</option>
                <option value="territory_added">Territories</option>
                <option value="skill_assigned">Skills</option>
                <option value="note_added">Notes</option>
                <option value="invite_sent">Invitations</option>
              </select>
              <select id="tlTimeFilter" class="form-select form-select-sm" style="width:150px;">
                <option value="all">All Time</option>
                <option value="7">Last 7 Days</option>
                <option value="30">Last 30 Days</option>
              </select>
            </div>
            <div id="timelineFeed"><div class="text-muted py-3">Loading timeline...</div></div>
          </div>

          <!-- Calendar Tab (Shell) -->
          <div class="tab-pane fade" id="tabCalendar">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <div class="d-flex align-items-center gap-2">
                <button type="button" class="btn btn-sm btn-outline-secondary"><i class="bi bi-arrow-clockwise"></i></button>
                <span class="fw-semibold ms-2">&lsaquo; December, 2026 &rsaquo;</span>
              </div>
              <div class="d-flex gap-2">
                <select class="form-select form-select-sm" style="width:90px;"><option>Live</option></select>
                <select class="form-select form-select-sm" style="width:100px;"><option>Month</option></select>
              </div>
            </div>
            <div class="table-responsive">
              <table class="table table-bordered text-center mb-0" style="font-size:13px;">
                <thead class="table-light">
                  <tr><th>Sun</th><th>Mon</th><th>Tue</th><th>Wed</th><th>Thu</th><th>Fri</th><th>Sat</th></tr>
                </thead>
                <tbody>
                  <tr><td class="text-muted">29</td><td class="text-muted">30</td><td>1</td><td>2</td><td>3</td><td>4</td><td>5</td></tr>
                  <tr><td>6</td><td>7</td><td>8</td><td>9</td><td>10</td><td>11</td><td>12</td></tr>
                  <tr><td>13</td><td>14</td><td>15</td><td><span class="badge rounded-pill text-bg-success">16</span></td><td>17</td><td>18</td><td>19</td></tr>
                  <tr><td>20</td><td>21</td><td>22</td><td>23</td><td>24</td><td>25</td><td>26</td></tr>
                  <tr><td>27</td><td>28</td><td>29</td><td>30</td><td>31</td><td class="text-muted">1</td><td class="text-muted">2</td></tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Work History Tab (Empty-State Shells) -->
          <div class="tab-pane fade" id="tabWorkHistory">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <h6 class="fw-semibold mb-0">Service Appointments</h6>
              <span class="text-muted" style="font-size:13px;">&lsaquo; 16 Dec, 2026 &rsaquo;</span>
            </div>
            <div class="border rounded mb-4"><?php render_empty_state('No Records Found', 'bi-calendar2-x'); ?></div>

            <h6 class="fw-semibold mb-2">Time Sheets</h6>
            <div class="border rounded mb-4"><?php render_empty_state('No Records Found', 'bi-clock-history'); ?></div>

            <h6 class="fw-semibold mb-2">Trips</h6>
            <div class="border rounded"><?php render_empty_state('No Records Found', 'bi-geo'); ?></div>
          </div>

          <!-- Availability Tab (Live Time Off & Attendance Logs + Shifts shell) -->
          <div class="tab-pane fade" id="tabAvailability">
            <h6 class="fw-semibold mb-2">Time Off</h6>
            <?php if (empty($userTimeOff)): ?>
              <div class="border rounded mb-4"><?php render_empty_state('No Records Found', 'bi-calendar-minus'); ?></div>
            <?php else: ?>
              <div class="fsm-table-wrap mb-4">
                <div class="table-responsive">
                  <table class="table fsm-table">
                    <thead><tr><th>Time Off Name</th><th>Type</th><th>Start Date Time</th><th>End Date Time</th><th>Reason</th></tr></thead>
                    <tbody>
                      <?php foreach ($userTimeOff as $to): ?>
                        <tr>
                          <td><a href="<?= e(url_for('workforce/time_off/view.php?id=' . (int) $to['time_off_id'])) ?>" class="text-success fw-medium"><?= e($to['time_off_code']) ?></a></td>
                          <td><?= e($to['time_off_type']) ?></td>
                          <td><?= e($to['time_off_type'] === 'Date' ? format_fsm_ddmmyy($to['from_datetime']) : format_fsm_ddmmyy_time($to['from_datetime'])) ?></td>
                          <td><?= e($to['time_off_type'] === 'Date' ? format_fsm_ddmmyy($to['to_datetime']) : format_fsm_ddmmyy_time($to['to_datetime'])) ?></td>
                          <td><?= e($to['reason_name']) ?></td>
                        </tr>
                      <?php endforeach; ?>
                    </tbody>
                  </table>
                </div>
              </div>
            <?php endif; ?>

            <h6 class="fw-semibold mb-2">Attendance Logs</h6>
            <?php if (empty($userAttendance)): ?>
              <div class="border rounded mb-4"><?php render_empty_state('No Records Found', 'bi-fingerprint'); ?></div>
            <?php else: ?>
              <div class="fsm-table-wrap mb-4">
                <div class="table-responsive">
                  <table class="table fsm-table">
                    <thead><tr><th>Attendance ID</th><th>Date</th><th>First Check In</th><th>Last Check Out</th><th>Status</th><th>Working</th><th>Actual</th></tr></thead>
                    <tbody>
                      <?php foreach ($userAttendance as $ua): ?>
                        <tr>
                          <td class="fw-medium"><?= e($ua['attendance_code']) ?></td>
                          <td><?= e(format_fsm_ddmmyy($ua['attendance_date'])) ?></td>
                          <td><?= e(format_fsm_ddmmyy_time($ua['first_check_in'])) ?></td>
                          <td><?= e(format_fsm_ddmmyy_time($ua['last_check_out'])) ?></td>
                          <td><span class="badge <?= $ua['is_checked_in'] ? 'bg-success-subtle text-success' : 'bg-light text-dark border' ?>"><?= e($ua['status']) ?></span></td>
                          <td><?= e(format_duration_hms((int) $ua['working_duration_sec'])) ?> Hrs</td>
                          <td><?= e(format_duration_hms((int) $ua['actual_duration_sec'])) ?> Hrs</td>
                        </tr>
                      <?php endforeach; ?>
                    </tbody>
                  </table>
                </div>
              </div>
            <?php endif; ?>

            <div class="d-flex justify-content-between align-items-center mb-2">
              <h6 class="fw-semibold mb-0">Shifts</h6>
              <span class="fsm-link-green" onclick="fsmToast('Shifts module is owned by another team member')">+ Assign</span>
            </div>
            <div class="border rounded"><?php render_empty_state('No Records Found', 'bi-clock'); ?></div>
          </div>

          <!-- Work Profile Tab (Territories, Crew, Service Resource Skills) -->
          <div class="tab-pane fade" id="tabWorkProfile">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <h6 class="fw-semibold mb-0">Territories</h6>
              <?php if ($canManageTerr): ?>
                <button type="button" class="btn btn-link fsm-link-green p-0 text-decoration-none" id="btnAddUserTerr">+ Create</button>
              <?php endif; ?>
            </div>
            <div class="fsm-table-wrap mb-4">
              <table class="table fsm-table">
                <thead>
                  <tr><th>Territory</th><th>Start Date Time</th><th>End Date Time</th><?php if ($canManageTerr): ?><th class="text-end">Action</th><?php endif; ?></tr>
                </thead>
                <tbody>
                  <?php if (empty($userTerritories)): ?>
                    <tr><td colspan="<?= $canManageTerr ? 4 : 3 ?>" class="text-center py-4 text-muted">No Records Found</td></tr>
                  <?php else: ?>
                    <?php foreach ($userTerritories as $ut): ?>
                      <tr>
                        <td class="fw-medium"><?= e($ut['territory_name']) ?></td>
                        <td><?= e(format_fsm_dt($ut['start_dt'])) ?></td>
                        <td><?= $ut['end_dt'] ? e(format_fsm_dt($ut['end_dt'])) : '-' ?></td>
                        <?php if ($canManageTerr): ?>
                          <td class="text-end">
                            <button type="button" class="btn btn-sm btn-link text-success p-0 btn-edit-uterr"
                              data-id="<?= (int) $ut['id'] ?>"
                              data-terr="<?= (int) $ut['territory_id'] ?>"
                              data-start="<?= e(date('Y-m-d\TH:i', strtotime($ut['start_dt']))) ?>"
                              data-end="<?= $ut['end_dt'] ? e(date('Y-m-d\TH:i', strtotime($ut['end_dt']))) : '' ?>">Edit</button>
                          </td>
                        <?php endif; ?>
                      </tr>
                    <?php endforeach; ?>
                  <?php endif; ?>
                </tbody>
              </table>
            </div>

            <h6 class="fw-semibold mb-2">Crew</h6>
            <div class="fsm-table-wrap mb-4">
              <table class="table fsm-table">
                <thead><tr><th>Crew Name</th><th>Role</th><th>Start Date Time</th><th>End Date Time</th></tr></thead>
                <tbody>
                  <?php if (empty($userCrews)): ?>
                    <tr><td colspan="4" class="text-center py-4 text-muted">No Records Found</td></tr>
                  <?php else: ?>
                    <?php foreach ($userCrews as $uc): ?>
                      <tr>
                        <td><a href="<?= e(url_for('workforce/crew/view.php?id=' . (int) $uc['crew_id'])) ?>" class="text-success fw-medium"><?= e($uc['crew_name']) ?></a></td>
                        <td><?= $uc['is_lead'] ? '<span class="badge bg-warning-subtle text-dark border">Lead</span>' : 'Member' ?></td>
                        <td><?= e(format_fsm_dt($uc['start_dt'])) ?></td>
                        <td><?= $uc['end_dt'] ? e(format_fsm_dt($uc['end_dt'])) : '-' ?></td>
                      </tr>
                    <?php endforeach; ?>
                  <?php endif; ?>
                </tbody>
              </table>
            </div>

            <div class="d-flex justify-content-between align-items-center mb-2">
              <h6 class="fw-semibold mb-0">Service Resource Skills</h6>
              <?php if ($canManageSkills): ?>
                <button type="button" class="btn btn-link fsm-link-green p-0 text-decoration-none" id="btnAssignUserSkill">+ Assign</button>
              <?php endif; ?>
            </div>
            <div class="fsm-table-wrap">
              <table class="table fsm-table">
                <thead>
                  <tr><th>Skill</th><th>Level (Rating)</th><th>Certificate Type</th><?php if ($canManageSkills): ?><th class="text-end">Action</th><?php endif; ?></tr>
                </thead>
                <tbody>
                  <?php if (empty($userSkills)): ?>
                    <tr><td colspan="<?= $canManageSkills ? 4 : 3 ?>" class="text-center py-4 text-muted">No Records Found</td></tr>
                  <?php else: ?>
                    <?php foreach ($userSkills as $us): ?>
                      <tr>
                        <td class="fw-medium"><?= e($us['skill_name']) ?></td>
                        <td>
                          <?php for ($i = 1; $i <= 5; $i++): ?>
                            <i class="bi bi-star<?= $i <= (int) $us['rating'] ? '-fill text-warning' : ' text-muted' ?>"></i>
                          <?php endfor; ?>
                          <span class="ms-1 text-muted small">(<?= (int) $us['rating'] ?>/5)</span>
                        </td>
                        <td><?= e($us['certificate_type']) ?></td>
                        <?php if ($canManageSkills): ?>
                          <td class="text-end">
                            <button type="button" class="btn btn-sm btn-link text-danger p-0 btn-del-uskill" data-id="<?= (int) $us['id'] ?>">Remove</button>
                          </td>
                        <?php endif; ?>
                      </tr>
                    <?php endforeach; ?>
                  <?php endif; ?>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Notes Tab -->
          <div class="tab-pane fade" id="tabNotes">
            <?php if (empty($userNotes)): ?>
              <div class="text-center py-4 mx-auto" style="max-width:520px;">
                <div class="mb-3 text-secondary" style="font-size:44px;"><i class="bi bi-journal-text"></i></div>
                <h6 class="fw-semibold mb-2">Notes</h6>
                <p class="text-muted mb-3" style="font-size:13.5px;">Add additional information you want to include regarding the task at hand. Include attachments that provide context for understanding the specifics of the service request. Document decisions, changes, and communications ensuring everyone is on the same page.</p>
                <?php if ($canManageNotes): ?>
                  <button type="button" class="btn fsm-btn-primary" id="btnAddNoteEmpty">Add Notes</button>
                <?php endif; ?>
              </div>
            <?php else: ?>
              <div class="d-flex justify-content-between align-items-center mb-3">
                <h6 class="fw-semibold mb-0">Notes (<?= count($userNotes) ?>)</h6>
                <?php if ($canManageNotes): ?>
                  <button type="button" class="btn fsm-btn-primary btn-sm" id="btnAddNoteTop">Add Notes</button>
                <?php endif; ?>
              </div>
              <?php foreach ($userNotes as $n): ?>
                <div class="border rounded p-3 mb-2 bg-light-subtle">
                  <div class="d-flex justify-content-between align-items-start">
                    <div>
                      <?php if (!empty($n['title'])): ?><div class="fw-semibold mb-1"><?= e($n['title']) ?></div><?php endif; ?>
                      <div style="white-space:pre-wrap;font-size:13.5px;"><?= e($n['content']) ?></div>
                      <div class="text-muted mt-2" style="font-size:12px;"><?= e($n['author_name'] ?: USER_FULL_NAME) ?> &bull; <?= e(format_fsm_dt($n['created_at'])) ?></div>
                    </div>
                    <?php if (can('notes', 'delete', 'own')): ?>
                      <button type="button" class="btn btn-sm btn-link text-danger p-0 btn-del-note" data-id="<?= (int) $n['note_id'] ?>"><i class="bi bi-trash"></i></button>
                    <?php endif; ?>
                  </div>
                </div>
              <?php endforeach; ?>
            <?php endif; ?>
          </div>

          <!-- Attachments Tab (Empty Shell) -->
          <div class="tab-pane fade" id="tabAttachments">
            <div class="text-center py-4 mx-auto" style="max-width:520px;">
              <div class="mb-3 text-secondary" style="font-size:44px;"><i class="bi bi-paperclip"></i></div>
              <h6 class="fw-semibold mb-2">Attachments</h6>
              <p class="text-muted mb-3" style="font-size:13.5px;">View, upload, and manage all attachments related to this record in one place. Collaborate by adding notes and reviewing all attached files directly within this Record.</p>
              <button type="button" class="btn fsm-btn-primary" onclick="fsmToast('File attachments storage is handled by another module')">Add Attachment</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>

<!-- Edit User Right-Slide Drawer -->
<div class="offcanvas offcanvas-end fsm-drawer" tabindex="-1" id="editUserDrawer">
  <div class="offcanvas-header">
    <h5 class="offcanvas-title">Edit User</h5>
    <button type="button" class="btn-close" data-bs-dismiss="offcanvas"></button>
  </div>
  <form id="editUserForm" class="d-flex flex-column flex-grow-1 overflow-hidden">
    <input type="hidden" name="id" value="<?= $userId ?>">
    <div class="offcanvas-body overflow-auto p-4">
      <div class="fw-semibold mb-3" style="font-size:14px;">User Information</div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">First Name</label>
        <div class="col-8"><input type="text" name="first_name" class="form-control" value="<?= e($target['first_name']) ?>"></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Last Name</label>
        <div class="col-8"><input type="text" name="last_name" class="form-control fsm-required" value="<?= e($target['last_name']) ?>" required></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Employee Id</label>
        <div class="col-8"><input type="text" name="employee_id" class="form-control" value="<?= e($target['employee_id']) ?>"></div>
      </div>
      <?php if ($canChangeProfile): ?>
        <div class="row mb-3 align-items-center">
          <label class="col-4 text-end text-muted" style="font-size:13.5px;">Profile</label>
          <div class="col-8">
            <select name="profile_id" class="form-select fsm-required">
              <?php foreach ($allProfiles as $p): ?>
                <?php $blockAdmin = ($hasOrgAdmin && $p['name'] === 'Administrator' && (int) $p['profile_id'] !== (int) $target['profile_id']); ?>
                <option value="<?= (int) $p['profile_id'] ?>"
                        <?= (int) $p['profile_id'] === (int) $target['profile_id'] ? 'selected' : '' ?>
                        <?= $blockAdmin ? 'disabled title="This organization already has an Administrator"' : '' ?>>
                  <?= e($p['name']) ?><?= $blockAdmin ? ' (Org already has Administrator)' : '' ?>
                </option>
              <?php endforeach; ?>
            </select>
          </div>
        </div>
      <?php else: ?>
        <input type="hidden" name="profile_id" value="<?= (int) $target['profile_id'] ?>">
      <?php endif; ?>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Phone</label>
        <div class="col-8"><input type="text" name="phone" class="form-control" value="<?= e($target['phone']) ?>"></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Mobile</label>
        <div class="col-8"><input type="text" name="mobile" class="form-control" value="<?= e($target['mobile']) ?>"></div>
      </div>
      <div class="row mb-4 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Language</label>
        <div class="col-8"><input type="text" name="language" class="form-control" value="<?= e($target['language']) ?>"></div>
      </div>

      <div class="fw-semibold mb-3" style="font-size:14px;">Address Information</div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Street</label>
        <div class="col-8"><input type="text" name="street" class="form-control" value="<?= e($target['street']) ?>"></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">City</label>
        <div class="col-8"><input type="text" name="city" class="form-control" value="<?= e($target['city']) ?>"></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">State</label>
        <div class="col-8"><input type="text" name="state" class="form-control" value="<?= e($target['state']) ?>"></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Zip Code</label>
        <div class="col-8"><input type="text" name="zip" class="form-control" value="<?= e($target['zip']) ?>"></div>
      </div>
      <div class="row mb-2 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Country</label>
        <div class="col-8"><input type="text" name="country" class="form-control" value="<?= e($target['country']) ?>"></div>
      </div>
    </div>
    <div class="fsm-drawer-footer">
      <button type="button" class="btn fsm-btn-secondary" data-bs-dismiss="offcanvas">Cancel</button>
      <button type="submit" class="btn fsm-btn-primary">Save</button>
    </div>
  </form>
</div>

<!-- Create / Edit User Territory Modal -->
<div class="modal fade" id="userTerritoryModal" tabindex="-1">
  <div class="modal-dialog modal-dialog-centered">
    <div class="modal-content">
      <div class="modal-header border-0 pb-1">
        <h6 class="modal-title fw-semibold" id="utModalTitle">Create Territory</h6>
        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
      </div>
      <form id="userTerritoryForm">
        <input type="hidden" name="id" id="utId" value="">
        <input type="hidden" name="user_id" value="<?= $userId ?>">
        <div class="modal-body pt-3">
          <div class="fw-semibold mb-3" style="font-size:14px;">Territory Information</div>
          <div class="row mb-3 align-items-center">
            <label class="col-4 text-end text-muted" style="font-size:13.5px;">Territory</label>
            <div class="col-8">
              <select name="territory_id" id="utTerritoryId" class="form-select fsm-required" required>
                <option value="">Search Territory</option>
                <?php foreach ($allTerritories as $t): ?>
                  <option value="<?= (int) $t['territory_id'] ?>"><?= e($t['name']) ?></option>
                <?php endforeach; ?>
              </select>
            </div>
          </div>
          <div class="row mb-3 align-items-center">
            <label class="col-4 text-end text-muted" style="font-size:13.5px;">Start Date Time</label>
            <div class="col-8"><input type="datetime-local" name="start_dt" id="utStartDt" class="form-control fsm-required" required></div>
          </div>
          <div class="row mb-2 align-items-center">
            <label class="col-4 text-end text-muted" style="font-size:13.5px;">End Date Time</label>
            <div class="col-8"><input type="datetime-local" name="end_dt" id="utEndDt" class="form-control"></div>
          </div>
        </div>
        <div class="modal-footer border-0">
          <button type="button" class="btn fsm-btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn fsm-btn-primary">Create</button>
        </div>
      </form>
    </div>
  </div>
</div>

<!-- Assign Skill Right Drawer -->
<div class="offcanvas offcanvas-end fsm-drawer" tabindex="-1" id="assignSkillDrawer">
  <div class="offcanvas-header">
    <h5 class="offcanvas-title">Assign</h5>
    <button type="button" class="btn-close" data-bs-dismiss="offcanvas"></button>
  </div>
  <form id="assignSkillForm" class="d-flex flex-column flex-grow-1 overflow-hidden">
    <input type="hidden" name="user_id" value="<?= $userId ?>">
    <div class="offcanvas-body overflow-auto p-4">
      <div class="fw-semibold mb-3" style="font-size:14px;">Skill Information</div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Skill</label>
        <div class="col-8">
          <select name="skill_id" class="form-select fsm-required" required>
            <option value="">Search Skill</option>
            <?php foreach ($allSkills as $sk): ?>
              <option value="<?= (int) $sk['skill_id'] ?>"><?= e($sk['name']) ?></option>
            <?php endforeach; ?>
          </select>
        </div>
      </div>
      <div class="row mb-4 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Level</label>
        <div class="col-8">
          <select name="rating" class="form-select">
            <option value="1">1 - Beginner</option>
            <option value="2">2 - Basic</option>
            <option value="3" selected>3 - Intermediate</option>
            <option value="4">4 - Advanced</option>
            <option value="5">5 - Expert</option>
          </select>
        </div>
      </div>

      <div class="fw-semibold mb-3" style="font-size:14px;">Certificate Details</div>
      <div class="row mb-3 align-items-start">
        <label class="col-4 text-end text-muted pt-1" style="font-size:13.5px;">Description</label>
        <div class="col-8"><textarea name="description" class="form-control" rows="2"></textarea></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Certificate Id</label>
        <div class="col-8"><input type="text" name="certificate_id" class="form-control"></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Issuing Authority</label>
        <div class="col-8"><input type="text" name="issuing_authority" class="form-control"></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Issue Date</label>
        <div class="col-8"><input type="date" name="issue_date" class="form-control"></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Expiry Date</label>
        <div class="col-8"><input type="date" name="expiry_date" class="form-control"></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Renewal Status</label>
        <div class="col-8">
          <select name="renewal_status" class="form-select">
            <option selected>Not Required</option>
            <option>Active</option>
            <option>Pending Renewal</option>
          </select>
        </div>
      </div>
      <div class="row mb-2 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Certificate Type</label>
        <div class="col-8">
          <select name="certificate_type" class="form-select">
            <option selected>Optional</option>
            <option>Mandatory</option>
          </select>
        </div>
      </div>
    </div>
    <div class="fsm-drawer-footer">
      <button type="button" class="btn fsm-btn-secondary" data-bs-dismiss="offcanvas">Cancel</button>
      <button type="submit" class="btn fsm-btn-primary">Create</button>
    </div>
  </form>
</div>

<!-- Add Note Modal -->
<div class="modal fade" id="addNoteModal" tabindex="-1">
  <div class="modal-dialog modal-dialog-centered">
    <div class="modal-content">
      <div class="modal-header border-0 pb-1">
        <h6 class="modal-title fw-semibold">Add Note</h6>
        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
      </div>
      <form id="addNoteForm">
        <input type="hidden" name="user_id" value="<?= $userId ?>">
        <div class="modal-body pt-2">
          <input type="text" name="title" class="form-control mb-2" placeholder="+ Add Title">
          <textarea name="content" class="form-control fsm-required" rows="4" placeholder="Add a note..." required></textarea>
        </div>
        <div class="modal-footer border-0">
          <button type="button" class="btn fsm-btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn fsm-btn-primary">Save</button>
        </div>
      </form>
    </div>
  </div>
</div>

<!-- Delete User Modal (with Transfer Ownership) -->
<div class="modal fade" id="deleteUserModal" tabindex="-1">
  <div class="modal-dialog modal-dialog-centered">
    <div class="modal-content">
      <div class="modal-header border-0 pb-1">
        <h6 class="modal-title fw-semibold text-danger"><i class="bi bi-exclamation-triangle me-2"></i>Delete User</h6>
        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
      </div>
      <form id="deleteUserForm">
        <input type="hidden" name="user_id" value="<?= $userId ?>">
        <div class="modal-body">
          <p style="font-size:13.5px;">Deleting <strong><?= e($fullName) ?></strong> is permanent. If this user is a Crew Lead or owns records, select an active user to transfer ownership to:</p>
          <label class="form-label text-muted" style="font-size:13px;">Transfer Ownership to</label>
          <select name="transfer_to_user_id" class="form-select fsm-required" required>
            <?php foreach ($transferUsers as $tu): ?>
              <option value="<?= (int) $tu['user_id'] ?>"><?= e($tu['full_name']) ?></option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="modal-footer border-0">
          <button type="button" class="btn fsm-btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn btn-danger">Delete Permanently</button>
        </div>
      </form>
    </div>
  </div>
</div>

<script>
window.DETAIL_USER_ID = <?= $userId ?>;
</script>
<?php render_app_end([url_for('workforce/users/user_detail.js')]); ?>
