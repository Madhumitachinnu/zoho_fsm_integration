<?php
// Workforce > Equipment detail view with summary cards, Edit/Delete, and related shells.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';
require_once __DIR__ . '/../../includes/partials/empty_state.php';

$eqId = (int) ($_GET['id'] ?? 0);
$eq = org_query(
    "SELECT e.*, TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS created_by_name
     FROM equipment e
     LEFT JOIN users cb ON cb.user_id = e.created_by AND cb.org_id = e.org_id
     WHERE e.equipment_id = :id AND e.org_id = :org_id LIMIT 1",
    [':id' => $eqId]
)->fetch();

render_app_start([
    'title'         => ($eq['name'] ?? 'Equipment') . ' - Equipment | Zoho FSM',
    'parent_crumb'  => 'Equipment',
    'current_crumb' => $eq['name'] ?? 'Equipment Detail',
    'active_nav'    => 'equipment',
]);

if (!can('equipment', 'view')) {
    render_access_denied_page();
}

if (!$eq) {
    echo '<div class="fsm-content"><div class="fsm-card p-5 text-center"><h5>Equipment not found</h5><a href="' . e(url_for('workforce/equipment/index.php')) . '" class="btn fsm-btn-primary mt-3">Back to Equipment</a></div></div>';
    render_app_end();
    exit;
}

$canEdit   = can('equipment', 'edit');
$canDelete = can('equipment', 'delete');
?>
<div class="fsm-content">
  <div class="fsm-card p-3 mb-3">
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
      <div class="d-flex align-items-center gap-3">
        <a href="<?= e(url_for('workforce/equipment/index.php')) ?>" class="btn btn-sm btn-light border rounded-circle" style="width:30px;height:30px;padding:3px;">
          <i class="bi bi-arrow-left"></i>
        </a>
        <div>
          <div class="d-flex align-items-center gap-2">
            <h5 class="fw-semibold mb-0"><?= e($eq['name']) ?></h5>
            <span class="badge <?= $eq['status'] === 'Active' ? 'bg-success-subtle text-success' : 'bg-secondary-subtle text-secondary' ?>"><?= e($eq['status']) ?></span>
          </div>
          <div class="text-muted mt-1" style="font-size:13px;">
            <span class="me-3"><i class="bi bi-tools me-1"></i><?= e($eq['type'] ?: '-') ?></span>
            <?php if (!empty($eq['serial_number'])): ?><span class="me-3">S/N: <?= e($eq['serial_number']) ?></span><?php endif; ?>
            <span>Created: <?= e(format_fsm_ddmmyy_time($eq['created_time'])) ?></span>
          </div>
        </div>
      </div>
      <div class="d-flex gap-2">
        <?php if ($canEdit): ?>
          <button type="button" class="btn fsm-btn-primary btn-sm" id="btnEditEqDetail">Edit</button>
        <?php endif; ?>
        <?php if ($canDelete): ?>
          <button type="button" class="btn fsm-btn-secondary btn-sm text-danger" id="btnDelEqDetail" data-id="<?= $eqId ?>">Delete</button>
        <?php endif; ?>
      </div>
    </div>
  </div>

  <div class="row g-3">
    <div class="col-12 col-lg-4">
      <div class="fsm-card p-3 mb-3">
        <div class="fw-semibold mb-2" style="font-size:14px;">Equipment Information</div>
        <div style="font-size:13.5px;">
          <div class="row py-1"><div class="col-5 text-muted">Equipment Name</div><div class="col-7 fw-medium"><?= e($eq['name']) ?></div></div>
          <div class="row py-1"><div class="col-5 text-muted">Status</div><div class="col-7"><?= e($eq['status']) ?></div></div>
          <div class="row py-1"><div class="col-5 text-muted">Type</div><div class="col-7"><?= e($eq['type'] ?: '--') ?></div></div>
          <div class="row py-1"><div class="col-5 text-muted">Serial Number</div><div class="col-7"><?= e($eq['serial_number'] ?: '--') ?></div></div>
          <div class="row py-1"><div class="col-5 text-muted">Model Number</div><div class="col-7"><?= e($eq['model_number'] ?: '--') ?></div></div>
          <div class="row py-1"><div class="col-5 text-muted">Description</div><div class="col-7"><?= e($eq['description'] ?: '--') ?></div></div>
        </div>
      </div>

      <div class="fsm-card p-3">
        <div class="fw-semibold mb-2" style="font-size:14px;">Other Information</div>
        <div style="font-size:13.5px;">
          <div class="row py-1"><div class="col-5 text-muted">Warranty Status</div><div class="col-7"><?= e($eq['warranty_status'] ?: '--') ?></div></div>
          <div class="row py-1"><div class="col-5 text-muted">Warranty Expiry</div><div class="col-7"><?= e(format_fsm_ddmmyy($eq['warranty_expiry_date'])) ?></div></div>
          <div class="row py-1"><div class="col-5 text-muted">Purchase Date</div><div class="col-7"><?= e(format_fsm_ddmmyy($eq['purchase_date'])) ?></div></div>
          <div class="row py-1"><div class="col-5 text-muted">Created By</div><div class="col-7"><?= e($eq['created_by_name'] ?: current_user()['full_name']) ?></div></div>
        </div>
      </div>
    </div>

    <div class="col-12 col-lg-8">
      <div class="fsm-card">
        <ul class="nav fsm-tabs" role="tablist">
          <li class="nav-item"><a class="nav-link fsm-tab-link active" data-bs-toggle="tab" href="#eqTabSA">Service Appointments</a></li>
          <li class="nav-item"><a class="nav-link fsm-tab-link" data-bs-toggle="tab" href="#eqTabTerr">Territories</a></li>
          <li class="nav-item"><a class="nav-link fsm-tab-link" data-bs-toggle="tab" href="#eqTabCrews">Crews</a></li>
          <li class="nav-item"><a class="nav-link fsm-tab-link" data-bs-toggle="tab" href="#eqTabNotes">Notes</a></li>
        </ul>
        <div class="tab-content p-4">
          <div class="tab-pane fade show active" id="eqTabSA"><?php render_empty_state('No Records Found', 'bi-calendar2-x'); ?></div>
          <div class="tab-pane fade" id="eqTabTerr"><?php render_empty_state('No Records Found', 'bi-geo-alt'); ?></div>
          <div class="tab-pane fade" id="eqTabCrews"><?php render_empty_state('No Records Found', 'bi-people'); ?></div>
          <div class="tab-pane fade" id="eqTabNotes"><?php render_empty_state('No Records Found', 'bi-journal-text'); ?></div>
        </div>
      </div>
    </div>
  </div>
</div>

<!-- Edit Equipment Drawer -->
<div class="offcanvas offcanvas-end fsm-drawer" tabindex="-1" id="equipmentDrawer">
  <div class="offcanvas-header">
    <h5 class="offcanvas-title">Edit Equipment</h5>
    <button type="button" class="btn-close" data-bs-dismiss="offcanvas"></button>
  </div>
  <form id="equipmentForm" class="d-flex flex-column flex-grow-1 overflow-hidden">
    <input type="hidden" name="equipment_id" value="<?= $eqId ?>">
    <div class="offcanvas-body overflow-auto p-4">
      <div class="fw-semibold mb-3" style="font-size:14px;">Equipment Information</div>
      <div class="row mb-3 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Equipment Name</label>
        <div class="col-sm-8"><input type="text" name="name" class="form-control fsm-required" value="<?= e($eq['name']) ?>" required></div>
      </div>
      <div class="row mb-3 align-items-start">
        <label class="col-sm-4 text-sm-end text-muted pt-1" style="font-size:13.5px;">Description</label>
        <div class="col-sm-8"><textarea name="description" class="form-control" rows="3"><?= e($eq['description']) ?></textarea></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Status</label>
        <div class="col-sm-8">
          <select name="status" class="form-select">
            <?php foreach (['' => '-None-', 'Active' => 'Active', 'Inactive' => 'Inactive', 'Out of Service' => 'Out of Service', 'Under Maintenance' => 'Under Maintenance'] as $val => $lbl): ?>
              <option value="<?= e($val) ?>" <?= $eq['status'] === $val ? 'selected' : '' ?>><?= e($lbl) ?></option>
            <?php endforeach; ?>
          </select>
        </div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Type</label>
        <div class="col-sm-8">
          <select name="type" class="form-select">
            <?php foreach (['' => '-None-', 'Power Tools' => 'Power Tools', 'Vehicle' => 'Vehicle'] as $val => $lbl): ?>
              <option value="<?= e($val) ?>" <?= $eq['type'] === $val ? 'selected' : '' ?>><?= e($lbl) ?></option>
            <?php endforeach; ?>
          </select>
        </div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Serial Number</label>
        <div class="col-sm-8"><input type="text" name="serial_number" class="form-control" value="<?= e($eq['serial_number']) ?>"></div>
      </div>
      <div class="row mb-4 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Model Number</label>
        <div class="col-sm-8"><input type="text" name="model_number" class="form-control" value="<?= e($eq['model_number']) ?>"></div>
      </div>

      <div class="fw-semibold mb-3" style="font-size:14px;">Other Information</div>
      <div class="row mb-3 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Warranty Status</label>
        <div class="col-sm-8">
          <select name="warranty_status" class="form-select">
            <?php foreach (['' => '-None-', 'Active' => 'Active', 'Expired' => 'Expired'] as $val => $lbl): ?>
              <option value="<?= e($val) ?>" <?= $eq['warranty_status'] === $val ? 'selected' : '' ?>><?= e($lbl) ?></option>
            <?php endforeach; ?>
          </select>
        </div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Warranty Expiry Date</label>
        <div class="col-sm-8"><input type="date" name="warranty_expiry_date" class="form-control" value="<?= e($eq['warranty_expiry_date']) ?>"></div>
      </div>
      <div class="row mb-2 align-items-center">
        <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Purchase Date</label>
        <div class="col-sm-8"><input type="date" name="purchase_date" class="form-control" value="<?= e($eq['purchase_date']) ?>"></div>
      </div>
    </div>
    <div class="fsm-drawer-footer">
      <button type="button" class="btn fsm-btn-secondary" data-bs-dismiss="offcanvas">Cancel</button>
      <button type="submit" class="btn fsm-btn-primary">Save</button>
    </div>
  </form>
</div>

<script>window.DETAIL_EQ_ID = <?= $eqId ?>;</script>
<?php render_app_end([url_for('workforce/equipment/equipment.js')]); ?>
