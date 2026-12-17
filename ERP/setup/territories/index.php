<?php
// Setup > Workforce > Territories list, create/edit drawer, and resource assignment UI.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

render_app_start([
    'title'         => 'Territories - Setup | Zoho FSM',
    'is_setup'      => true,
    'setup_active'  => 'territories',
    'parent_crumb'  => 'Workforce',
    'current_crumb' => 'Territories',
]);

if (!can('territories', 'view')) {
    render_access_denied_page();
}

$canCreate = can('territories', 'create');
$canEdit   = can('territories', 'edit');

// Load active users for Add Resource modal
$activeUsers = org_query(
    "SELECT u.user_id, TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) AS full_name, p.name AS profile_name
     FROM users u
     INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
     WHERE u.org_id = :org_id AND u.status = 'Active'
     ORDER BY full_name ASC"
)->fetchAll();
?>
<div class="fsm-card p-4">
  <div class="d-flex justify-content-between align-items-start mb-3">
    <div>
      <h5 class="fw-semibold mb-1" style="color:#111119;">Territories</h5>
      <p class="text-muted mb-0" style="font-size:13.5px;">Define your organization's Territories. Territories help you map field technicians to service regions, thereby enabling assignment of the right technician to service requests.</p>
    </div>
    <a href="javascript:void(0)" class="fsm-link-green text-nowrap ms-3" onclick="fsmToast('Territory Help Guide (static)')">
      <i class="bi bi-question-circle me-1"></i>Help
    </a>
  </div>

  <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
    <div class="d-flex align-items-center gap-2">
      <select id="terrStatusFilter" class="form-select form-select-sm" style="width:170px;">
        <option value="1" selected>Active Territories</option>
        <option value="0">Inactive Territories</option>
      </select>
      <div class="position-relative flex-grow-1" style="max-width:230px;">
        <i class="bi bi-search position-absolute top-50 translate-middle-y text-muted" style="left:10px;font-size:12.5px;"></i>
        <input type="text" id="terrSearch" class="form-control form-control-sm ps-4" placeholder="Search">
      </div>
    </div>
    <?php if ($canCreate): ?>
      <button type="button" class="btn fsm-btn-primary" id="btnNewTerritory">
        New Territory
      </button>
    <?php endif; ?>
  </div>

  <div class="fsm-table-wrap">
    <table class="table fsm-table">
      <thead>
        <tr>
          <th>Territory Name <i class="bi bi-pin-angle ms-1"></i></th>
          <th>Description</th>
          <th>Active Resource</th>
          <th>Created By</th>
          <th>Created Time</th>
        </tr>
      </thead>
      <tbody id="terrTableBody">
        <tr><td colspan="5" class="text-center py-4 text-muted">Loading...</td></tr>
      </tbody>
    </table>
    <div class="d-flex justify-content-between align-items-center px-3 py-2 border-top bg-white" style="font-size:13px;color:#55617a;">
      <span id="terrTotalCount">Total Territories : 0</span>
      <span>10 Records per page</span>
    </div>
  </div>
</div>

<!-- Create / Edit Territory Right Drawer -->
<div class="offcanvas offcanvas-end fsm-drawer" tabindex="-1" id="territoryDrawer">
  <div class="offcanvas-header">
    <h5 class="offcanvas-title" id="territoryDrawerTitle">Create Territory</h5>
    <button type="button" class="btn-close" data-bs-dismiss="offcanvas"></button>
  </div>
  <form id="territoryForm" class="d-flex flex-column flex-grow-1 overflow-hidden">
    <input type="hidden" name="id" id="terrId" value="">
    <div class="offcanvas-body overflow-auto p-4">
      <div class="fw-semibold mb-3" style="font-size:14px;">Territory Details</div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Territory Name</label>
        <div class="col-8">
          <input type="text" name="name" id="terrName" class="form-control fsm-required" required>
        </div>
      </div>
      <div class="row mb-4 align-items-start">
        <label class="col-4 text-end text-muted pt-1" style="font-size:13.5px;">Description</label>
        <div class="col-8">
          <textarea name="description" id="terrDesc" class="form-control" rows="3"></textarea>
        </div>
      </div>

      <div class="fw-semibold mb-3" style="font-size:14px;">Territory Location Details</div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Street</label>
        <div class="col-8"><input type="text" name="street" id="terrStreet" class="form-control"></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">City</label>
        <div class="col-8"><input type="text" name="city" id="terrCity" class="form-control"></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">State</label>
        <div class="col-8"><input type="text" name="state" id="terrState" class="form-control"></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Zip Code</label>
        <div class="col-8"><input type="text" name="zip" id="terrZip" class="form-control"></div>
      </div>
      <div class="row mb-4 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Country</label>
        <div class="col-8"><input type="text" name="country" id="terrCountry" class="form-control"></div>
      </div>

      <div class="fw-semibold mb-3" style="font-size:14px;">Auto-Assign Details</div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Cities</label>
        <div class="col-8">
          <input type="text" name="auto_assign_cities" id="terrCities" class="form-control" placeholder="Type cities separated by commas">
        </div>
      </div>
    </div>
    <div class="fsm-drawer-footer">
      <button type="button" class="btn fsm-btn-secondary" data-bs-dismiss="offcanvas">Cancel</button>
      <button type="submit" class="btn fsm-btn-primary" id="btnSaveTerritory">Create</button>
    </div>
  </form>
</div>

<!-- Territory Detail Right Drawer -->
<div class="offcanvas offcanvas-end fsm-drawer" tabindex="-1" id="territoryDetailDrawer" style="width:700px !important;">
  <div class="offcanvas-header">
    <h5 class="offcanvas-title">Territory</h5>
    <button type="button" class="btn-close" data-bs-dismiss="offcanvas"></button>
  </div>
  <div class="offcanvas-body p-4 overflow-auto" id="territoryDetailBody">
    <div class="text-center text-muted py-5">Loading...</div>
  </div>
</div>

<!-- Add Resource Modal -->
<div class="modal fade" id="addResourceModal" tabindex="-1">
  <div class="modal-dialog modal-dialog-centered">
    <div class="modal-content">
      <div class="modal-header border-0 pb-1">
        <div class="d-flex align-items-center gap-2">
          <span class="text-success fs-5"><i class="bi bi-person-plus"></i></span>
          <h6 class="modal-title fw-semibold mb-0">Add Resource</h6>
        </div>
        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
      </div>
      <form id="addResourceForm">
        <input type="hidden" name="territory_id" id="addResTerrId">
        <div class="modal-body pt-3">
          <div class="row mb-3 align-items-center">
            <label class="col-4 text-end text-muted" style="font-size:13.5px;">User</label>
            <div class="col-8">
              <select name="user_id" id="addResUserId" class="form-select fsm-required" required>
                <option value="">Search User</option>
                <?php foreach ($activeUsers as $au): ?>
                  <option value="<?= (int) $au['user_id'] ?>"><?= e($au['full_name']) ?> (<?= e($au['profile_name']) ?>)</option>
                <?php endforeach; ?>
              </select>
            </div>
          </div>
          <div class="row mb-3 align-items-center">
            <label class="col-4 text-end text-muted" style="font-size:13.5px;">Start Date</label>
            <div class="col-8">
              <input type="datetime-local" name="start_dt" id="addResStart" class="form-control fsm-required" required>
            </div>
          </div>
          <div class="row mb-2 align-items-center">
            <label class="col-4 text-end text-muted" style="font-size:13.5px;">End Date</label>
            <div class="col-8">
              <input type="datetime-local" name="end_dt" id="addResEnd" class="form-control">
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

<script>
window.TERR_PERMS = {
  canCreate: <?= $canCreate ? 'true' : 'false' ?>,
  canEdit: <?= $canEdit ? 'true' : 'false' ?>
};
</script>
<?php render_app_end([url_for('setup/territories/territories.js')]); ?>
