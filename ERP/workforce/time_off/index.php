<?php
// Workforce > Time Off list view, Zoho empty state, filters, and Create Time Off drawer with Service Resource picker.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

render_app_start([
    'title'         => 'Workforce - Time Off | Zoho FSM',
    'parent_crumb'  => 'Workforce',
    'current_crumb' => 'Time Off',
    'active_nav'    => 'time_off',
]);

if (!can('time_off', 'view', 'own') && !can('time_off', 'view', 'all')) {
    render_access_denied_page();
}

$user        = current_user();
$canViewAll  = can('time_off', 'view', 'all');
$canCreateAll = can('time_off', 'create', 'all');
$canCreate   = can('time_off', 'create', 'own') || $canCreateAll;
$canEditAll  = can('time_off', 'edit', 'all');
$canEditOwn  = can('time_off', 'edit', 'own');
$canDelAll   = can('time_off', 'delete', 'all');
$canDelOwn   = can('time_off', 'delete', 'own');

$totalTo = (int) org_query('SELECT COUNT(*) FROM time_off WHERE org_id = :org_id')->fetchColumn();

// Active Service Resources of current org (active users with an active territory assignment)
$srRows = org_query(
    "SELECT DISTINCT u.user_id, u.employee_no, TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) AS full_name,
            u.email, p.name AS profile_name
     FROM users u
     INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
     INNER JOIN user_territories ut ON ut.user_id = u.user_id AND ut.org_id = u.org_id
     WHERE u.org_id = :org_id AND u.status = 'Active'
       AND (ut.end_dt IS NULL OR ut.end_dt >= NOW())
     ORDER BY full_name ASC"
)->fetchAll();

if (!$canCreateAll) {
    $srRows = array_values(array_filter($srRows, fn($r) => (int) $r['user_id'] === (int) $user['user_id']));
    if (empty($srRows)) {
        $srRows = [[
            'user_id'      => (int) $user['user_id'],
            'employee_no'  => (int) ($user['employee_no'] ?? 1),
            'full_name'    => $user['full_name'],
            'email'        => $user['email'],
            'profile_name' => $user['profile_name'],
        ]];
    }
}

$reasons = org_query('SELECT reason_id, name FROM time_off_reasons WHERE org_id = :org_id ORDER BY reason_id ASC')->fetchAll();
?>
<div class="fsm-content">
  <?php if ($totalTo === 0): ?>
    <div class="fsm-card p-4" style="min-height:calc(100vh - 120px);">
      <div class="d-flex justify-content-end mb-4">
        <a href="javascript:void(0)" class="fsm-link-green" onclick="fsmToast('Time Off Help Guide (static)')">
          Help <i class="bi bi-question-circle ms-1"></i>
        </a>
      </div>
      <div class="d-flex flex-column flex-md-row align-items-center justify-content-center gap-5 py-5 my-4 mx-auto" style="max-width:860px;">
        <div class="flex-shrink-0">
          <svg width="210" height="160" viewBox="0 0 210 160" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <circle cx="105" cy="80" r="64" fill="#eef7f2"/>
            <rect x="42" y="36" width="126" height="92" rx="10" fill="#ffffff" stroke="#1f2937" stroke-width="1.5"/>
            <rect x="42" y="36" width="126" height="22" rx="6" fill="#a7e3c4" stroke="#1f2937" stroke-width="1.5"/>
            <circle cx="72" cy="34" r="5" fill="#ffffff" stroke="#1f2937" stroke-width="1.5"/>
            <circle cx="138" cy="34" r="5" fill="#ffffff" stroke="#1f2937" stroke-width="1.5"/>
            <rect x="60" y="74" width="24" height="18" rx="4" fill="#d1fae5"/>
            <rect x="93" y="74" width="24" height="18" rx="4" fill="#f1f5f9"/>
            <rect x="126" y="74" width="24" height="18" rx="4" fill="#f1f5f9"/>
            <circle cx="152" cy="114" r="22" fill="#27b679" stroke="#1f2937" stroke-width="1.5"/>
            <path d="M144 106L160 122M160 106L144 122" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>
          </svg>
        </div>
        <div style="max-width:530px;">
          <h5 class="fw-semibold mb-3" style="font-size:16px;color:#111119;">Time Off</h5>
          <p class="mb-4" style="font-size:13px;line-height:20px;color:#111119;">
            The TimeOff Module records and tracks field agent absences and leaves. It helps streamline the scheduling process by providing a clear overview of availability.
          </p>
          <?php if ($canCreate): ?>
            <button type="button" class="btn fsm-btn-primary" id="btnCreateToEmpty">Create Time Off</button>
          <?php endif; ?>
        </div>
      </div>
    </div>
  <?php else: ?>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div class="d-flex align-items-center gap-2">
        <button type="button" class="btn btn-sm btn-outline-secondary" id="btnToggleToFilter" title="Toggle Filter Panel">
          <i class="bi bi-funnel"></i>
        </button>
        <select id="toScopeView" class="form-select form-select-sm fw-semibold border-0 bg-transparent" style="width:auto;font-size:15.5px;">
          <?php if ($canViewAll): ?><option value="all" selected>All Time Off</option><?php endif; ?>
          <option value="my" <?= !$canViewAll ? 'selected' : '' ?>>My Time Off</option>
        </select>
      </div>
      <div class="d-flex align-items-center gap-3">
        <a href="javascript:void(0)" class="fsm-link-green" onclick="fsmToast('Time Off Help Guide (static)')">
          <i class="bi bi-question-circle me-1"></i>Help
        </a>
        <?php if ($canCreate): ?>
          <button type="button" class="btn fsm-btn-primary" id="btnCreateToHeader">
            <i class="bi bi-plus-lg"></i> Create Time Off
          </button>
        <?php endif; ?>
      </div>
    </div>

    <div class="d-flex flex-column flex-lg-row gap-3 align-items-stretch align-items-lg-start">
      <aside class="fsm-filter-panel" id="toFilterPanel">
        <div class="fw-semibold mb-3" style="font-size:14px;">Filter Time Off</div>
        <div class="mb-2">
          <label class="form-label mb-1 text-muted" style="font-size:12.5px;">Time Off Name</label>
          <input type="text" id="toFilterCode" class="form-control form-control-sm" placeholder="Type here">
        </div>
        <div class="mb-2">
          <label class="form-label mb-1 text-muted" style="font-size:12.5px;">Time Off Type</label>
          <select id="toFilterType" class="form-select form-select-sm">
            <option value="">All</option>
            <option value="DateTime">DateTime</option>
            <option value="Date">Date</option>
          </select>
        </div>
        <div class="mb-3">
          <label class="form-label mb-1 text-muted" style="font-size:12.5px;">Service Resource</label>
          <input type="text" id="toFilterResource" class="form-control form-control-sm" placeholder="Type here">
        </div>
        <div class="d-flex gap-2">
          <button type="button" class="btn fsm-btn-secondary btn-sm flex-fill" id="btnClearToFilter">Clear</button>
          <button type="button" class="btn fsm-btn-primary btn-sm flex-fill" id="btnApplyToFilter">Apply</button>
        </div>
      </aside>

      <div class="flex-grow-1 min-w-0">
        <div class="fsm-table-wrap">
          <div class="table-responsive">
            <table class="table fsm-table">
              <thead>
                <tr>
                  <th>Time Off Name</th>
                  <th>Service Resource</th>
                  <th>Time Off Type</th>
                  <th>Start Date Time</th>
                  <th>End Date Time</th>
                  <th>Reason</th>
                  <th>Comments</th>
                  <th>Created By</th>
                  <th>Created Time</th>
                  <th class="text-end">Actions</th>
                </tr>
              </thead>
              <tbody id="toTableBody">
                <tr><td colspan="10" class="text-center py-5 text-muted">Loading...</td></tr>
              </tbody>
            </table>
          </div>
          <div class="d-flex justify-content-between align-items-center px-3 py-2 border-top bg-white" style="font-size:13px;color:#55617a;">
            <span id="toTotalLabel">Total Time Off : 0</span>
            <span>10 Records per page</span>
          </div>
        </div>
      </div>
    </div>
  <?php endif; ?>
</div>

<!-- Create / Edit Time Off Right-Slide Drawer -->
<div class="offcanvas offcanvas-end fsm-drawer" tabindex="-1" id="timeOffDrawer">
  <div class="offcanvas-header">
    <h5 class="offcanvas-title" id="toDrawerTitle">Create Time Off</h5>
    <button type="button" class="btn-close" data-bs-dismiss="offcanvas"></button>
  </div>
  <form id="timeOffForm" class="d-flex flex-column flex-grow-1 overflow-hidden">
    <input type="hidden" name="time_off_id" id="toId" value="">
    <input type="hidden" name="user_id" id="toUserId" value="<?= !$canCreateAll ? (int) $user['user_id'] : '' ?>">
    <div class="offcanvas-body overflow-auto p-4">
      <div class="fw-semibold mb-3" style="font-size:14px;">Time Off Information</div>

      <div class="row mb-3 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Service Resource</label>
        <div class="col-sm-8">
          <div class="input-group">
            <input type="text" id="toUserDisplay" class="form-control fsm-required" placeholder="Search Service Resource"
                   value="<?= !$canCreateAll ? e($user['full_name']) : '' ?>" readonly required>
            <?php if ($canCreateAll): ?>
              <button type="button" class="btn btn-outline-secondary" id="btnOpenSrPicker" title="Lookup Service Resource">
                <i class="bi bi-grid-3x3-gap"></i>
              </button>
            <?php endif; ?>
          </div>
        </div>
      </div>

      <div class="row mb-3 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Time Off Type</label>
        <div class="col-sm-8">
          <select name="time_off_type" id="toType" class="form-select">
            <option value="">-None-</option>
            <option value="DateTime" selected>DateTime</option>
            <option value="Date">Date</option>
          </select>
        </div>
      </div>

      <div class="row mb-3 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" id="lblToStart" style="font-size:13.5px;">Start Date Time</label>
        <div class="col-sm-8">
          <input type="datetime-local" name="from_datetime" id="toStartInput" class="form-control fsm-required" required>
        </div>
      </div>

      <div class="row mb-3 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" id="lblToEnd" style="font-size:13.5px;">End Date Time</label>
        <div class="col-sm-8">
          <input type="datetime-local" name="to_datetime" id="toEndInput" class="form-control fsm-required" required>
        </div>
      </div>

      <div class="row mb-3 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Reason</label>
        <div class="col-sm-8">
          <select name="reason_id" id="toReasonId" class="form-select fsm-required" required>
            <option value="">-None-</option>
            <?php foreach ($reasons as $r): ?>
              <option value="<?= (int) $r['reason_id'] ?>"><?= e($r['name']) ?></option>
            <?php endforeach; ?>
          </select>
        </div>
      </div>

      <div class="row mb-2 align-items-start">
        <label class="col-sm-4 text-sm-end text-muted pt-1" style="font-size:13.5px;">Comments</label>
        <div class="col-sm-8"><textarea name="comments" id="toComments" class="form-control" rows="3"></textarea></div>
      </div>
    </div>
    <div class="fsm-drawer-footer">
      <button type="button" class="btn fsm-btn-secondary" data-bs-dismiss="offcanvas">Cancel</button>
      <button type="submit" class="btn fsm-btn-primary">Save</button>
    </div>
  </form>
</div>

<!-- Service Resource Lookup Modal -->
<div class="modal fade" id="srPickerModal" tabindex="-1">
  <div class="modal-dialog modal-dialog-centered modal-lg">
    <div class="modal-content">
      <div class="modal-header border-0 pb-1">
        <h6 class="modal-title fw-semibold">Select Service Resource</h6>
        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
      </div>
      <div class="modal-body">
        <input type="text" id="srPickerSearch" class="form-control form-control-sm mb-3" placeholder="Search active service resources...">
        <div class="table-responsive" style="max-height:320px;">
          <table class="table fsm-table table-hover mb-0">
            <thead><tr><th>Name</th><th>Emp #</th><th>Profile</th><th>Email</th><th></th></tr></thead>
            <tbody>
              <?php foreach ($srRows as $sr): ?>
                <tr class="sr-pick-row" data-label="<?= e(strtolower($sr['full_name'] . ' ' . $sr['email'] . ' ' . $sr['profile_name'])) ?>">
                  <td class="fw-medium"><?= e($sr['full_name']) ?></td>
                  <td>#<?= (int) $sr['employee_no'] ?></td>
                  <td><?= e($sr['profile_name']) ?></td>
                  <td><?= e($sr['email']) ?></td>
                  <td class="text-end">
                    <button type="button" class="btn btn-sm fsm-btn-primary py-0 px-2 btn-pick-sr"
                            data-id="<?= (int) $sr['user_id'] ?>" data-name="<?= e($sr['full_name']) ?>">Select</button>
                  </td>
                </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</div>

<script>
window.TO_PERMS = {
  currentUserId: <?= (int) $user['user_id'] ?>,
  currentUserName: <?= json_encode($user['full_name']) ?>,
  canCreateAll: <?= $canCreateAll ? 'true' : 'false' ?>,
  canEditAll: <?= $canEditAll ? 'true' : 'false' ?>,
  canEditOwn: <?= $canEditOwn ? 'true' : 'false' ?>,
  canDelAll: <?= $canDelAll ? 'true' : 'false' ?>,
  canDelOwn: <?= $canDelOwn ? 'true' : 'false' ?>
};
</script>
<?php render_app_end([url_for('workforce/time_off/time_off.js')]); ?>
