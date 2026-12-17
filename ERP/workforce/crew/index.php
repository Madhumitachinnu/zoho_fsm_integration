<?php
// Workforce > Crew list view, Zoho empty state, and Create Crew right-slide drawer.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

render_app_start([
    'title'         => 'Workforce - Crew | Zoho FSM',
    'parent_crumb'  => 'Workforce',
    'current_crumb' => 'Crew',
    'active_nav'    => 'crew',
]);

if (!can('crew', 'view')) {
    render_access_denied_page();
}

$canManage = can_manage_crew();

// Check total crews across org (active + inactive) to decide empty state vs list
$totalAnyCrew = (int) org_query('SELECT COUNT(*) FROM crews WHERE org_id = :org_id')->fetchColumn();
?>
<div class="fsm-content">
  <?php if ($totalAnyCrew === 0): ?>
    <!-- Exact Zoho FSM Crew Empty State -->
    <div class="fsm-card p-4" style="min-height:calc(100vh - 120px);">
      <div class="d-flex justify-content-end mb-4">
        <a href="javascript:void(0)" class="fsm-link-green" onclick="fsmToast('Crew Help Guide (static)')">
          Help <i class="bi bi-question-circle ms-1"></i>
        </a>
      </div>
      <div class="d-flex flex-column flex-md-row align-items-center justify-content-center gap-5 py-5 my-4 mx-auto" style="max-width:860px;">
        <!-- Inline SVG Vector Illustration (no hotlinked Zoho assets) -->
        <div class="flex-shrink-0">
          <svg width="210" height="160" viewBox="0 0 210 160" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <circle cx="105" cy="80" r="64" fill="#eef7f2"/>
            <rect x="30" y="34" width="128" height="92" rx="8" fill="#ffffff" stroke="#1f2937" stroke-width="1.5"/>
            <path d="M30 42C30 37.5817 33.5817 34 37.5 34H150.5C154.418 34 158 37.5817 158 42V48H30V42Z" fill="#a7e3c4" stroke="#1f2937" stroke-width="1.5"/>
            <rect x="44" y="64" width="38" height="6" rx="3" fill="#9ca3af"/>
            <rect x="44" y="78" width="22" height="5" rx="2.5" fill="#cbd5e1"/>
            <rect x="74" y="78" width="26" height="5" rx="2.5" fill="#cbd5e1"/>
            <rect x="44" y="96" width="34" height="6" rx="3" fill="#86efac"/>
            <rect x="84" y="96" width="20" height="6" rx="3" fill="#cbd5e1"/>
            <circle cx="145" cy="108" r="28" fill="#a7e3c4" stroke="#1f2937" stroke-width="1.5"/>
            <circle cx="145" cy="101" r="8" fill="#ffffff" stroke="#1f2937" stroke-width="1.5"/>
            <path d="M130 124C130 116.82 136.716 111 145 111C153.284 111 160 116.82 160 124" fill="#ffffff" stroke="#1f2937" stroke-width="1.5"/>
            <circle cx="176" cy="116" r="14" fill="#d1fae5" stroke="#1f2937" stroke-width="1.3"/>
            <circle cx="114" cy="116" r="14" fill="#d1fae5" stroke="#1f2937" stroke-width="1.3"/>
          </svg>
        </div>
        <div style="max-width:530px;">
          <h5 class="fw-semibold mb-3" style="font-size:16px;color:#111119;">Crew</h5>
          <p class="mb-4" style="font-size:13px;line-height:20px;color:#111119;">
            Crew refers to a group of field technicians who are assigned to work together on specific work orders. Crews are typically created when a job requires more than one person with different set of skills for jobs such as large-scale installations, complex repairs. It is possible to track the activities, time spent, and performance of crews, just as it is done for individual technicians.
          </p>
          <?php if ($canManage): ?>
            <button type="button" class="btn fsm-btn-primary" id="btnCreateCrewEmpty">Create Crew</button>
          <?php endif; ?>
        </div>
      </div>
    </div>
  <?php else: ?>
    <!-- Crew List View -->
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div class="d-flex align-items-center gap-2">
        <select id="crewStatusFilter" class="form-select form-select-sm" style="width:155px;">
          <option value="1" selected>Active Crew</option>
          <option value="0">Inactive Crew</option>
        </select>
        <div class="position-relative" style="width:230px;">
          <i class="bi bi-search position-absolute top-50 translate-middle-y text-muted" style="left:10px;font-size:12.5px;"></i>
          <input type="text" id="crewSearch" class="form-control form-control-sm ps-4" placeholder="Search Crew">
        </div>
      </div>
      <div class="d-flex align-items-center gap-3">
        <a href="javascript:void(0)" class="fsm-link-green" onclick="fsmToast('Crew Help Guide (static)')">
          <i class="bi bi-question-circle me-1"></i>Help
        </a>
        <?php if ($canManage): ?>
          <button type="button" class="btn fsm-btn-primary" id="btnCreateCrewHeader">
            <i class="bi bi-plus-lg"></i> Create Crew
          </button>
        <?php endif; ?>
      </div>
    </div>

    <div class="fsm-table-wrap">
      <div class="table-responsive">
        <table class="table fsm-table">
          <thead>
            <tr>
              <th>Crew Name</th>
              <th>Crew Lead</th>
              <th>Crew Size</th>
              <th>Active Members</th>
              <th>Territories</th>
              <th>Created By</th>
              <th>Created Time</th>
            </tr>
          </thead>
          <tbody id="crewTableBody">
            <tr><td colspan="7" class="text-center py-5 text-muted">Loading...</td></tr>
          </tbody>
        </table>
      </div>
      <div class="d-flex justify-content-between align-items-center px-3 py-2 border-top bg-white" style="font-size:13px;color:#55617a;">
        <span id="crewTotalLabel">Total Crews : 0</span>
        <span>10 Records per page</span>
      </div>
    </div>
  <?php endif; ?>
</div>

<!-- Create Crew Right-Slide Drawer -->
<div class="offcanvas offcanvas-end fsm-drawer" tabindex="-1" id="crewDrawer">
  <div class="offcanvas-header">
    <h5 class="offcanvas-title">Create Crew</h5>
    <button type="button" class="btn-close" data-bs-dismiss="offcanvas"></button>
  </div>
  <form id="createCrewForm" class="d-flex flex-column flex-grow-1 overflow-hidden">
    <div class="offcanvas-body overflow-auto p-4">
      <div class="fw-semibold mb-3" style="font-size:14px;">Crew Information</div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Crew Name</label>
        <div class="col-8"><input type="text" name="name" class="form-control fsm-required" required></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Crew Size</label>
        <div class="col-8"><input type="number" name="size" class="form-control" min="1" placeholder="Optional max headcount"></div>
      </div>
      <div class="row mb-2 align-items-start">
        <label class="col-4 text-end text-muted pt-1" style="font-size:13.5px;">Description</label>
        <div class="col-8"><textarea name="description" class="form-control" rows="3"></textarea></div>
      </div>
    </div>
    <div class="fsm-drawer-footer">
      <button type="button" class="btn fsm-btn-secondary" data-bs-dismiss="offcanvas">Cancel</button>
      <button type="submit" class="btn fsm-btn-primary">Save</button>
    </div>
  </form>
</div>

<?php render_app_end([url_for('workforce/crew/crew.js')]); ?>
