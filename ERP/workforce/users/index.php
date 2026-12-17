<?php
// Workforce > Users list view with status views, simple/advanced left filters, pagination, and Add User drawer.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

render_app_start([
    'title'         => 'Workforce - Users | Zoho FSM',
    'parent_crumb'  => 'Workforce',
    'current_crumb' => 'Users',
    'active_nav'    => 'users',
]);

if (!can('users', 'view')) {
    render_access_denied_page();
}

$canAddUser = can('user_management', 'add_user');
$profiles   = get_all_profiles();
$hasOrgAdmin = org_has_admin();
?>
<div class="fsm-content">
  <!-- Top Toolbar -->
  <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
    <div class="d-flex align-items-center gap-2">
      <button type="button" class="btn btn-sm btn-outline-secondary" id="btnToggleFilter" title="Toggle Filter Panel">
        <i class="bi bi-funnel"></i>
      </button>
      <div class="dropdown">
        <button type="button" class="btn btn-link text-dark fw-semibold text-decoration-none dropdown-toggle p-1" style="font-size:15.5px;" data-bs-toggle="dropdown" id="userViewLabel">
          Active Users
        </button>
        <ul class="dropdown-menu shadow-sm" style="font-size:13.5px;">
          <li><a class="dropdown-item user-status-view active" href="javascript:void(0)" data-status="Active" data-label="Active Users">Active Users</a></li>
          <li><a class="dropdown-item user-status-view" href="javascript:void(0)" data-status="Inactive" data-label="Inactive Users">Inactive Users</a></li>
          <li><a class="dropdown-item user-status-view" href="javascript:void(0)" data-status="Unconfirmed" data-label="Invited Users">Invited Users</a></li>
          <li><a class="dropdown-item user-status-view" href="javascript:void(0)" data-status="Deleted" data-label="Deleted Users">Deleted Users</a></li>
        </ul>
      </div>
    </div>

    <?php if ($canAddUser): ?>
      <button type="button" class="btn fsm-btn-primary" id="btnNewUser">
        <i class="bi bi-plus-lg"></i>
        <span>New User</span>
      </button>
    <?php endif; ?>
  </div>

  <div class="d-flex flex-column flex-lg-row gap-3 align-items-stretch align-items-lg-start">
    <!-- Left Filter Panel -->
    <aside class="fsm-filter-panel is-hidden-mobile" id="userFilterPanel">
      <div class="d-flex align-items-center justify-content-between mb-3">
        <div class="d-flex align-items-center gap-2 fw-semibold" style="font-size:14px;">
          <button type="button" class="btn btn-sm btn-light rounded-circle p-0" style="width:24px;height:24px;" id="btnCollapseFilter">
            <i class="bi bi-chevron-left" style="font-size:11px;"></i>
          </button>
          <span>Filter users</span>
        </div>
      </div>

      <!-- Simple Filter -->
      <div id="simpleFilterBox">
        <div class="mb-2">
          <label class="form-label mb-1 text-muted" style="font-size:12.5px;">First Name</label>
          <input type="text" class="form-control form-control-sm simple-filter-input" data-field="first_name" placeholder="Type here">
        </div>
        <div class="mb-2">
          <label class="form-label mb-1 text-muted" style="font-size:12.5px;">Last Name</label>
          <input type="text" class="form-control form-control-sm simple-filter-input" data-field="last_name" placeholder="Type here">
        </div>
        <div class="mb-2">
          <label class="form-label mb-1 text-muted" style="font-size:12.5px;">Email</label>
          <input type="text" class="form-control form-control-sm simple-filter-input" data-field="email" placeholder="Type here">
        </div>
        <div class="mb-2">
          <label class="form-label mb-1 text-muted" style="font-size:12.5px;">Employee Id</label>
          <input type="text" class="form-control form-control-sm simple-filter-input" data-field="employee_id" placeholder="Type here">
        </div>
        <div class="mb-3">
          <label class="form-label mb-1 text-muted" style="font-size:12.5px;">Profile</label>
          <select class="form-select form-select-sm simple-filter-input" data-field="profile_id">
            <option value="">All Profiles</option>
            <?php foreach ($profiles as $p): ?>
              <option value="<?= (int) $p['profile_id'] ?>"><?= e($p['name']) ?></option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="d-flex gap-2 mb-3">
          <button type="button" class="btn fsm-btn-secondary btn-sm flex-fill" id="btnClearFilter">Clear</button>
          <button type="button" class="btn fsm-btn-primary btn-sm flex-fill" id="btnApplyFilter">Apply Filter</button>
        </div>
        <a href="javascript:void(0)" class="fsm-link-green" id="btnToAdvanced" style="font-size:12.5px;">Switch to Advanced Filter &raquo;</a>
      </div>

      <!-- Advanced Filter -->
      <div id="advancedFilterBox" style="display:none;">
        <div class="position-relative mb-2">
          <i class="bi bi-search position-absolute top-50 translate-middle-y text-muted" style="left:9px;font-size:12px;"></i>
          <input type="text" id="advFieldSearch" class="form-control form-control-sm ps-4" placeholder="Search">
        </div>
        <div id="advFieldList" class="overflow-auto mb-3" style="max-height:310px;">
          <?php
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
            foreach ($advFields as $fk => $fl):
          ?>
            <div class="adv-field-item mb-1" data-label="<?= e(strtolower($fl)) ?>">
              <div class="form-check">
                <input class="form-check-input adv-field-check" type="checkbox" value="<?= e($fk) ?>" id="advChk_<?= e($fk) ?>">
                <label class="form-check-label" for="advChk_<?= e($fk) ?>" style="font-size:13px;"><?= e($fl) ?></label>
              </div>
              <div class="adv-field-input-wrap mt-1 mb-2 ps-3" style="display:none;">
                <?php if ($fk === 'profile_id'): ?>
                  <select class="form-select form-select-sm adv-filter-val" data-field="profile_id">
                    <option value="">Select Profile</option>
                    <?php foreach ($profiles as $p): ?>
                      <option value="<?= (int) $p['profile_id'] ?>"><?= e($p['name']) ?></option>
                    <?php endforeach; ?>
                  </select>
                <?php else: ?>
                  <input type="text" class="form-control form-control-sm adv-filter-val" data-field="<?= e($fk) ?>" placeholder="Contains...">
                <?php endif; ?>
              </div>
            </div>
          <?php endforeach; ?>
        </div>
        <div class="d-flex gap-2 mb-3">
          <button type="button" class="btn fsm-btn-secondary btn-sm flex-fill" id="btnClearAdvFilter">Clear</button>
          <button type="button" class="btn fsm-btn-primary btn-sm flex-fill" id="btnApplyAdvFilter">Apply Filter</button>
        </div>
        <a href="javascript:void(0)" class="fsm-link-green" id="btnToSimple" style="font-size:12.5px;">Switch to Simple Filter &raquo;</a>
      </div>
    </aside>

    <!-- Users Table -->
    <div class="flex-grow-1 min-w-0">
      <div class="fsm-table-wrap">
        <div class="table-responsive">
          <table class="table fsm-table">
            <thead>
              <tr>
                <th>Full Name</th>
                <th>Employee Id</th>
                <th>Email</th>
                <th>
                  <div class="dropdown">
                    <a href="javascript:void(0)" class="text-decoration-none dropdown-toggle" style="color:#55617a;" data-bs-toggle="dropdown" id="headerProfileLabel">All Profiles</a>
                    <ul class="dropdown-menu shadow-sm" style="font-size:13.5px;">
                      <li><a class="dropdown-item header-profile-opt active" href="javascript:void(0)" data-id="" data-label="All Profiles">All Profiles</a></li>
                      <?php foreach ($profiles as $p): ?>
                        <li><a class="dropdown-item header-profile-opt" href="javascript:void(0)" data-id="<?= (int) $p['profile_id'] ?>" data-label="<?= e($p['name']) ?>"><?= e($p['name']) ?></a></li>
                      <?php endforeach; ?>
                    </ul>
                  </div>
                </th>
                <th>Status</th>
                <th>Created By</th>
                <th>Created Time</th>
                <th id="thInviteActions" style="display:none;">Invite</th>
              </tr>
            </thead>
            <tbody id="usersTableBody">
              <tr><td colspan="8" class="text-center py-5 text-muted">Loading...</td></tr>
            </tbody>
          </table>
        </div>

        <div class="d-flex flex-wrap justify-content-between align-items-center px-3 py-2 border-top bg-white" style="font-size:13px;color:#55617a;">
          <div id="usersTotalLabel">Total Users : 0</div>
          <div class="d-flex align-items-center gap-3">
            <div class="d-flex align-items-center gap-2">
              <button type="button" class="btn btn-sm btn-light border px-2 py-0" id="btnPrevPage">&lsaquo;</button>
              <span id="usersPageNum">1</span>
              <button type="button" class="btn btn-sm btn-light border px-2 py-0" id="btnNextPage">&rsaquo;</button>
            </div>
            <select id="usersPerPage" class="form-select form-select-sm" style="width:auto;font-size:13px;">
              <option value="10" selected>10 Records per page</option>
              <option value="25">25 Records per page</option>
              <option value="50">50 Records per page</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>

<!-- Add User Right-Slide Drawer -->
<div class="offcanvas offcanvas-end fsm-drawer" tabindex="-1" id="addUserDrawer">
  <div class="offcanvas-header">
    <h5 class="offcanvas-title">Add User</h5>
    <button type="button" class="btn-close" data-bs-dismiss="offcanvas"></button>
  </div>
  <form id="addUserForm" class="d-flex flex-column flex-grow-1 overflow-hidden">
    <div class="offcanvas-body overflow-auto p-4">
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">First Name</label>
        <div class="col-8"><input type="text" name="first_name" class="form-control"></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Last Name</label>
        <div class="col-8"><input type="text" name="last_name" class="form-control fsm-required" required></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Employee Id</label>
        <div class="col-8"><input type="text" name="employee_id" class="form-control" placeholder="Auto-filled with Employee No if blank"></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Email</label>
        <div class="col-8"><input type="email" name="email" class="form-control fsm-required" required></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Profile</label>
        <div class="col-8">
          <select name="profile_id" class="form-select fsm-required" required>
            <option value="">Select</option>
            <?php foreach ($profiles as $p): ?>
              <?php $blockAdmin = ($hasOrgAdmin && $p['name'] === 'Administrator'); ?>
              <option value="<?= (int) $p['profile_id'] ?>"
                      <?= $blockAdmin ? 'disabled title="This organization already has an Administrator"' : '' ?>>
                <?= e($p['name']) ?><?= $blockAdmin ? ' (Org already has Administrator)' : '' ?>
              </option>
            <?php endforeach; ?>
          </select>
        </div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Language</label>
        <div class="col-8">
          <select name="language" class="form-select">
            <option value="English - United States" selected>English - United States</option>
            <option value="English - United Kingdom">English - United Kingdom</option>
            <option value="Spanish">Spanish</option>
            <option value="French">French</option>
          </select>
        </div>
      </div>

      <div class="alert alert-light border mt-4 mb-0" style="font-size:12.5px;">
        <i class="bi bi-info-circle text-success me-1"></i>
        Saving creates an <strong>Unconfirmed</strong> user with an invite token valid for 7 days. View under <strong>Invited Users</strong> to copy the dev invite link or reinvite.
      </div>
    </div>
    <div class="fsm-drawer-footer">
      <button type="button" class="btn fsm-btn-secondary" data-bs-dismiss="offcanvas">Cancel</button>
      <button type="submit" class="btn fsm-btn-primary">Save</button>
    </div>
  </form>
</div>

<script>
window.USER_PERMS = {
  canAddUser: <?= $canAddUser ? 'true' : 'false' ?>
};
</script>
<?php render_app_end([url_for('workforce/users/users.js')]); ?>
