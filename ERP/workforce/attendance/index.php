<?php
// Workforce > Attendance page with Team Data / My Data tabs, live Check-In/Out timer, and Create Attendance Log modal.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

render_app_start([
    'title'         => 'Workforce - Attendance | Zoho FSM',
    'parent_crumb'  => 'Workforce',
    'current_crumb' => 'Attendance',
    'active_nav'    => 'attendance',
]);

if (!can('attendance_logs', 'view', 'own') && !can('attendance_logs', 'view', 'all')) {
    render_access_denied_page();
}

$user = current_user();
$uid  = (int) $user['user_id'];
$canViewAll  = can('attendance_logs', 'view', 'all');
$canAddLog   = can('attendance_logs', 'create', 'all');
$canCheckIn  = can('attendance_logs', 'checkin_checkout', 'own');

// Check current user's open session & today's accumulated seconds
$today = date('Y-m-d');
$openSess = org_query(
    'SELECT session_id, check_in_time FROM attendance_sessions WHERE org_id = :org_id AND user_id = :uid AND check_out_time IS NULL ORDER BY session_id DESC LIMIT 1',
    [':uid' => $uid]
)->fetch();

$todayAtt = org_query(
    'SELECT actual_duration_sec FROM attendance WHERE org_id = :org_id AND user_id = :uid AND attendance_date = :dt LIMIT 1',
    [':uid' => $uid, ':dt' => $today]
)->fetch();

$baseSec = (int) ($todayAtt['actual_duration_sec'] ?? 0);
$openStartTs = $openSess ? strtotime($openSess['check_in_time']) : 0;

// Crews & active users for filters & modal
$crews = org_query('SELECT crew_id, name FROM crews WHERE org_id = :org_id AND is_active = 1 ORDER BY name ASC')->fetchAll();
$activeUsers = org_query(
    "SELECT user_id, TRIM(CONCAT(COALESCE(first_name,''), ' ', last_name)) AS full_name
     FROM users WHERE org_id = :org_id AND status = 'Active' ORDER BY full_name ASC"
)->fetchAll();
?>
<div class="fsm-content">
  <!-- Header Banner: Team Data / My Data + 3-dot + Help -->
  <div class="fsm-card p-3 mb-3" style="background:linear-gradient(135deg,#f8fafc,#f1f5f9);">
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
      <div class="d-flex align-items-center gap-2" role="tablist">
        <?php if ($canViewAll): ?>
          <button type="button" class="btn btn-sm rounded-pill px-3 fsm-btn-primary att-tab-btn" data-tab="team">Team Data</button>
        <?php endif; ?>
        <button type="button" class="btn btn-sm rounded-pill px-3 <?= $canViewAll ? 'fsm-btn-secondary' : 'fsm-btn-primary' ?> att-tab-btn" data-tab="my">My Data</button>
      </div>
      <div class="d-flex align-items-center gap-2">
        <?php if ($canAddLog): ?>
          <div class="dropdown">
            <button type="button" class="btn btn-sm btn-light border rounded-circle" style="width:32px;height:32px;" data-bs-toggle="dropdown" title="More Actions">
              <i class="bi bi-three-dots-vertical"></i>
            </button>
            <ul class="dropdown-menu dropdown-menu-end" style="font-size:13.5px;">
              <li><a class="dropdown-item" href="javascript:void(0)" id="btnOpenAttLogModal"><i class="bi bi-plus-circle me-2 text-success"></i>Create Attendance Log</a></li>
            </ul>
          </div>
        <?php endif; ?>
        <a href="javascript:void(0)" class="fsm-link-green" onclick="fsmToast('Attendance Help Guide (static)')">
          <i class="bi bi-question-circle fs-5"></i>
        </a>
      </div>
    </div>
  </div>

  <!-- Top Self Check-In / Check-Out Card -->
  <div class="fsm-card p-3 mb-3">
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
      <div class="d-flex align-items-center gap-3">
        <div class="rounded-circle bg-light border d-flex align-items-center justify-content-center text-secondary" style="width:44px;height:44px;font-size:20px;">
          <i class="bi bi-person-fill"></i>
        </div>
        <div>
          <div class="fw-semibold" style="font-size:15px;color:#111119;"><?= e($user['full_name']) ?></div>
          <div class="text-muted" style="font-size:12.5px;"><?= e($user['profile_name']) ?></div>
        </div>
      </div>

      <div class="d-flex align-items-center gap-3">
        <div class="text-end">
          <span class="fw-bold" id="attTimerDisplay" style="font-size:16px;color:#111119;"><?= e(format_duration_hms($baseSec)) ?></span>
          <span class="text-muted ms-1" style="font-size:13px;">Hrs</span>
        </div>
        <?php if ($canCheckIn): ?>
          <button type="button" class="btn <?= $openSess ? 'btn-danger' : 'fsm-btn-primary' ?>" id="btnAttCheckInOut" data-checked-in="<?= $openSess ? '1' : '0' ?>">
            <?= $openSess ? 'Check Out' : 'Check In' ?>
          </button>
        <?php endif; ?>
      </div>
    </div>
  </div>

  <?php if ($canViewAll): ?>
    <!-- Team Data Section -->
    <div id="attTeamSection" class="fsm-card p-3">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <span class="badge rounded-pill bg-light text-dark border px-3 py-2" style="font-size:13px;">Team Members</span>
        <div class="d-flex flex-wrap align-items-center gap-2">
          <div class="position-relative" style="width:185px;">
            <i class="bi bi-search position-absolute top-50 translate-middle-y text-muted" style="left:10px;font-size:12px;"></i>
            <input type="text" id="attTeamSearch" class="form-control form-control-sm ps-4" placeholder="Search User">
          </div>
          <select id="attCrewFilter" class="form-select form-select-sm" style="width:150px;">
            <option value="">All Crews</option>
            <?php foreach ($crews as $c): ?>
              <option value="<?= (int) $c['crew_id'] ?>"><?= e($c['name']) ?></option>
            <?php endforeach; ?>
          </select>
          <div class="btn-group btn-group-sm">
            <button type="button" class="btn btn-light border" id="attPrevDate">&lsaquo;</button>
            <button type="button" class="btn btn-light border fw-medium" id="attDateLabel"><?= e(date('d-m-y')) ?></button>
            <button type="button" class="btn btn-light border" id="attNextDate">&rsaquo;</button>
          </div>
          <select id="attTeamView" class="form-select form-select-sm" style="width:105px;">
            <option value="day" selected>Day</option>
            <option value="week">Week</option>
          </select>
        </div>
      </div>

      <div class="fsm-table-wrap">
        <div class="table-responsive">
          <table class="table fsm-table" id="attTeamTable">
            <thead id="attTeamThead"></thead>
            <tbody id="attTeamTbody"></tbody>
          </table>
        </div>
      </div>
    </div>
  <?php endif; ?>

  <!-- My Data Section -->
  <div id="attMySection" class="fsm-card p-3" style="<?= $canViewAll ? 'display:none;' : '' ?>">
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <span class="badge rounded-pill bg-light text-dark border px-3 py-2" style="font-size:13px;">Attendance Details</span>
      <div class="d-flex flex-wrap align-items-center gap-2">
        <div class="btn-group btn-group-sm">
          <button type="button" class="btn btn-light border" id="attMyPrev">&lsaquo;</button>
          <button type="button" class="btn btn-light border fw-medium" id="attMyRangeLabel"><?= e(date('d-m-y')) ?></button>
          <button type="button" class="btn btn-light border" id="attMyNext">&rsaquo;</button>
        </div>
        <select id="attMyView" class="form-select form-select-sm" style="width:105px;">
          <option value="week" selected>Week</option>
          <option value="month">Month</option>
        </select>
        <div class="btn-group btn-group-sm">
          <button type="button" class="btn btn-outline-secondary active att-my-mode" data-mode="timeline" title="Timeline"><i class="bi bi-bar-chart-steps"></i></button>
          <button type="button" class="btn btn-outline-secondary att-my-mode" data-mode="list" title="List"><i class="bi bi-list-ul"></i></button>
        </div>
      </div>
    </div>

    <div id="attMyContainer"></div>
  </div>
</div>

<?php if ($canAddLog): ?>
<!-- Create Attendance Log Modal -->
<div class="modal fade" id="attLogModal" tabindex="-1">
  <div class="modal-dialog modal-dialog-centered modal-lg">
    <div class="modal-content">
      <div class="modal-header border-0 pb-1">
        <h6 class="modal-title fw-semibold">Create Attendance Log</h6>
        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
      </div>
      <form id="attLogForm">
        <div class="modal-body pt-2">
          <div class="fw-semibold mb-3" style="font-size:14px;">Attendance Information</div>
          <div class="row mb-3 align-items-center">
            <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Service Resource</label>
            <div class="col-sm-8">
              <select name="user_id" class="form-select fsm-required" required>
                <option value="">Search Service Resource</option>
                <?php foreach ($activeUsers as $au): ?>
                  <option value="<?= (int) $au['user_id'] ?>"><?= e($au['full_name']) ?></option>
                <?php endforeach; ?>
              </select>
            </div>
          </div>
          <div class="row mb-3 align-items-center">
            <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Check In Time</label>
            <div class="col-sm-8"><input type="datetime-local" name="check_in_time" class="form-control fsm-required" required></div>
          </div>
          <div class="row mb-3 align-items-center">
            <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Check Out Time</label>
            <div class="col-sm-8"><input type="datetime-local" name="check_out_time" class="form-control fsm-required" required></div>
          </div>
          <div class="row mb-3 align-items-start">
            <label class="col-sm-4 text-sm-end text-muted pt-1" style="font-size:13.5px;">Check In Note</label>
            <div class="col-sm-8"><textarea name="check_in_note" class="form-control" rows="2"></textarea></div>
          </div>
          <div class="row mb-3 align-items-start">
            <label class="col-sm-4 text-sm-end text-muted pt-1" style="font-size:13.5px;">Check Out Note</label>
            <div class="col-sm-8"><textarea name="check_out_note" class="form-control" rows="2"></textarea></div>
          </div>
          <div class="row mb-3 align-items-center">
            <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Timezone</label>
            <div class="col-sm-8">
              <select name="timezone" class="form-select">
                <option value="">Select</option>
                <option value="Asia/Kolkata">(GMT +05:30) India Standard Time (Asia/Kolkata)</option>
                <option value="UTC">(GMT +00:00) UTC</option>
                <option value="America/New_York">(GMT -05:00) Eastern Time (America/New_York)</option>
              </select>
            </div>
          </div>
          <div class="row g-2">
            <div class="col-sm-6">
              <input type="text" name="check_in_lat" class="form-control form-control-sm" placeholder="Check In Latitude">
            </div>
            <div class="col-sm-6">
              <input type="text" name="check_in_lng" class="form-control form-control-sm" placeholder="Check In Longitude">
            </div>
            <div class="col-sm-6">
              <input type="text" name="check_out_lat" class="form-control form-control-sm" placeholder="Check Out Latitude">
            </div>
            <div class="col-sm-6">
              <input type="text" name="check_out_lng" class="form-control form-control-sm" placeholder="Check Out Longitude">
            </div>
          </div>
        </div>
        <div class="modal-footer border-0">
          <button type="button" class="btn fsm-btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn fsm-btn-primary">Save</button>
        </div>
      </form>
    </div>
  </div>
</div>
<?php endif; ?>

<script>
window.ATT_STATE = {
  canViewAll: <?= $canViewAll ? 'true' : 'false' ?>,
  isCheckedIn: <?= $openSess ? 'true' : 'false' ?>,
  baseSec: <?= $baseSec ?>,
  openStartTs: <?= (int) $openStartTs ?>,
  serverNowTs: <?= time() ?>,
  todayIso: <?= json_encode($today) ?>
};
</script>
<?php render_app_end([url_for('workforce/attendance/attendance.js')]); ?>
