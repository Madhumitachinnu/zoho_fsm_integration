<?php
// Workforce > Equipment list view, Zoho empty state, and Create/Edit Equipment drawer.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

render_app_start([
    'title'         => 'Workforce - Equipment | Zoho FSM',
    'parent_crumb'  => 'Workforce',
    'current_crumb' => 'Equipment',
    'active_nav'    => 'equipment',
]);

if (!can('equipment', 'view')) {
    render_access_denied_page();
}

$canCreate = can('equipment', 'create');
$canEdit   = can('equipment', 'edit');
$canDelete = can('equipment', 'delete');

$totalEq = (int) org_query('SELECT COUNT(*) FROM equipment WHERE org_id = :org_id')->fetchColumn();
?>
<div class="fsm-content">
  <?php if ($totalEq === 0): ?>
    <div class="fsm-card p-4" style="min-height:calc(100vh - 120px);">
      <div class="d-flex justify-content-end mb-4">
        <a href="javascript:void(0)" class="fsm-link-green" onclick="fsmToast('Equipment Help Guide (static)')">
          Help <i class="bi bi-question-circle ms-1"></i>
        </a>
      </div>
      <div class="d-flex flex-column flex-md-row align-items-center justify-content-center gap-5 py-5 my-4 mx-auto" style="max-width:860px;">
        <div class="flex-shrink-0">
          <svg width="210" height="160" viewBox="0 0 210 160" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <circle cx="105" cy="80" r="64" fill="#eef7f2"/>
            <rect x="28" y="34" width="118" height="86" rx="8" fill="#ffffff" stroke="#1f2937" stroke-width="1.5"/>
            <rect x="28" y="34" width="118" height="14" rx="4" fill="#a7e3c4" stroke="#1f2937" stroke-width="1.5"/>
            <rect x="42" y="60" width="46" height="6" rx="3" fill="#9ca3af"/>
            <rect x="42" y="74" width="32" height="5" rx="2.5" fill="#cbd5e1"/>
            <rect x="92" y="96" width="54" height="24" rx="6" fill="#27b679" stroke="#1f2937" stroke-width="1.5"/>
            <rect x="104" y="78" width="28" height="18" rx="3" fill="#d1fae5" stroke="#1f2937" stroke-width="1.5"/>
            <path d="M132 82L166 56L166 90" stroke="#1f2937" stroke-width="1.8" stroke-linecap="round"/>
            <rect x="154" y="90" width="24" height="18" rx="3" fill="#ffffff" stroke="#1f2937" stroke-width="1.5"/>
            <circle cx="104" cy="122" r="7" fill="#ffffff" stroke="#1f2937" stroke-width="1.5"/>
            <circle cx="134" cy="122" r="7" fill="#ffffff" stroke="#1f2937" stroke-width="1.5"/>
          </svg>
        </div>
        <div style="max-width:530px;">
          <h5 class="fw-semibold mb-3" style="font-size:16px;color:#111119;">Equipment</h5>
          <p class="mb-4" style="font-size:13px;line-height:20px;color:#111119;">
            The Equipment Module helps manage and schedule tools, machinery, and company assets, ensuring efficient use and maintenance. It streamlines resource allocation, tracks availability, and improves overall operational efficiency.
          </p>
          <?php if ($canCreate): ?>
            <button type="button" class="btn fsm-btn-primary" id="btnCreateEquipmentEmpty">Create Equipment</button>
          <?php endif; ?>
        </div>
      </div>
    </div>
  <?php else: ?>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div class="d-flex flex-wrap align-items-center gap-2">
        <select id="eqStatusFilter" class="form-select form-select-sm" style="width:165px;">
          <option value="">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
          <option value="Out of Service">Out of Service</option>
          <option value="Under Maintenance">Under Maintenance</option>
        </select>
        <select id="eqTypeFilter" class="form-select form-select-sm" style="width:145px;">
          <option value="">All Types</option>
          <option value="Power Tools">Power Tools</option>
          <option value="Vehicle">Vehicle</option>
        </select>
        <div class="position-relative" style="width:220px;">
          <i class="bi bi-search position-absolute top-50 translate-middle-y text-muted" style="left:10px;font-size:12.5px;"></i>
          <input type="text" id="eqSearch" class="form-control form-control-sm ps-4" placeholder="Search Equipment">
        </div>
      </div>
      <div class="d-flex align-items-center gap-3">
        <a href="javascript:void(0)" class="fsm-link-green" onclick="fsmToast('Equipment Help Guide (static)')">
          <i class="bi bi-question-circle me-1"></i>Help
        </a>
        <?php if ($canCreate): ?>
          <button type="button" class="btn fsm-btn-primary" id="btnCreateEquipmentHeader">
            <i class="bi bi-plus-lg"></i> Create Equipment
          </button>
        <?php endif; ?>
      </div>
    </div>

    <div class="fsm-table-wrap">
      <div class="table-responsive">
        <table class="table fsm-table">
          <thead>
            <tr>
              <th>Equipment Name</th>
              <th>Type</th>
              <th>Status</th>
              <th>Serial Number</th>
              <th>Model Number</th>
              <th>Warranty Status</th>
              <th>Purchase Date</th>
              <th>Created Time</th>
              <?php if ($canEdit || $canDelete): ?><th class="text-end">Actions</th><?php endif; ?>
            </tr>
          </thead>
          <tbody id="eqTableBody">
            <tr><td colspan="9" class="text-center py-5 text-muted">Loading...</td></tr>
          </tbody>
        </table>
      </div>
      <div class="d-flex justify-content-between align-items-center px-3 py-2 border-top bg-white" style="font-size:13px;color:#55617a;">
        <span id="eqTotalLabel">Total Equipment : 0</span>
        <span>10 Records per page</span>
      </div>
    </div>
  <?php endif; ?>
</div>

<!-- Create / Edit Equipment Right-Slide Drawer -->
<div class="offcanvas offcanvas-end fsm-drawer" tabindex="-1" id="equipmentDrawer">
  <div class="offcanvas-header">
    <h5 class="offcanvas-title" id="eqDrawerTitle">Create Equipment</h5>
    <button type="button" class="btn-close" data-bs-dismiss="offcanvas"></button>
  </div>
  <form id="equipmentForm" class="d-flex flex-column flex-grow-1 overflow-hidden">
    <input type="hidden" name="equipment_id" id="eqId" value="">
    <div class="offcanvas-body overflow-auto p-4">
      <div class="fw-semibold mb-3" style="font-size:14px;">Equipment Information</div>
      <div class="row mb-3 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Equipment Name</label>
        <div class="col-sm-8"><input type="text" name="name" id="eqName" class="form-control fsm-required" required></div>
      </div>
      <div class="row mb-3 align-items-start">
        <label class="col-sm-4 text-sm-end text-muted pt-1" style="font-size:13.5px;">Description</label>
        <div class="col-sm-8"><textarea name="description" id="eqDesc" class="form-control" rows="3"></textarea></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Status</label>
        <div class="col-sm-8">
          <select name="status" id="eqStatus" class="form-select">
            <option value="">-None-</option>
            <option value="Active" selected>Active</option>
            <option value="Inactive">Inactive</option>
            <option value="Out of Service">Out of Service</option>
            <option value="Under Maintenance">Under Maintenance</option>
          </select>
        </div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Type</label>
        <div class="col-sm-8">
          <select name="type" id="eqType" class="form-select">
            <option value="">-None-</option>
            <option value="Power Tools" selected>Power Tools</option>
            <option value="Vehicle">Vehicle</option>
          </select>
        </div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Serial Number</label>
        <div class="col-sm-8"><input type="text" name="serial_number" id="eqSerial" class="form-control"></div>
      </div>
      <div class="row mb-4 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Model Number</label>
        <div class="col-sm-8"><input type="text" name="model_number" id="eqModel" class="form-control"></div>
      </div>

      <div class="fw-semibold mb-3" style="font-size:14px;">Other Information</div>
      <div class="row mb-3 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Warranty Status</label>
        <div class="col-sm-8">
          <select name="warranty_status" id="eqWarrantyStatus" class="form-select">
            <option value="">-None-</option>
            <option value="Active" selected>Active</option>
            <option value="Expired">Expired</option>
          </select>
        </div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Warranty Expiry Date</label>
        <div class="col-sm-8"><input type="date" name="warranty_expiry_date" id="eqWarrantyExpiry" class="form-control"></div>
      </div>
      <div class="row mb-2 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Purchase Date</label>
        <div class="col-sm-8"><input type="date" name="purchase_date" id="eqPurchaseDate" class="form-control"></div>
      </div>
    </div>
    <div class="fsm-drawer-footer">
      <button type="button" class="btn fsm-btn-secondary" data-bs-dismiss="offcanvas">Cancel</button>
      <button type="submit" class="btn fsm-btn-primary">Save</button>
    </div>
  </form>
</div>

<script>
window.EQ_PERMS = {
  canCreate: <?= $canCreate ? 'true' : 'false' ?>,
  canEdit: <?= $canEdit ? 'true' : 'false' ?>,
  canDelete: <?= $canDelete ? 'true' : 'false' ?>
};
</script>
<?php render_app_end([url_for('workforce/equipment/equipment.js')]); ?>
