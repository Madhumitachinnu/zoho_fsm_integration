<?php
// Crew Detail page with Lead summary, Crew Members, Territories, Skills, Service Appointments & Calendar tabs.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';
require_once __DIR__ . '/../../includes/partials/empty_state.php';

$crewId = (int) ($_GET['id'] ?? 0);
$crew = org_query(
    "SELECT c.*, TRIM(CONCAT(COALESCE(lu.first_name,''), ' ', COALESCE(lu.last_name,''))) AS lead_name
     FROM crews c
     LEFT JOIN users lu ON lu.user_id = c.lead_user_id AND lu.org_id = c.org_id
     WHERE c.crew_id = :cid AND c.org_id = :org_id LIMIT 1",
    [':cid' => $crewId]
)->fetch();

render_app_start([
    'title'         => ($crew['name'] ?? 'Crew') . ' - Crew | Zoho FSM',
    'parent_crumb'  => 'Crew',
    'current_crumb' => $crew['name'] ?? 'Crew Detail',
    'active_nav'    => 'crew',
]);

if (!can('crew', 'view')) {
    render_access_denied_page();
}

if (!$crew) {
    echo '<div class="fsm-content"><div class="fsm-card p-5 text-center"><h5>Crew not found</h5><a href="' . e(url_for('workforce/crew/index.php')) . '" class="btn fsm-btn-primary mt-3">Back to Crew</a></div></div>';
    render_app_end();
    exit;
}

$canManage = can_manage_crew() && ((int) $crew['is_active'] === 1);
$canDelete = can('crew', 'delete') && can('user_management', 'any') && ((int) $crew['is_active'] === 1);

// Crew Territories
$crewTerritories = org_query(
    "SELECT ct.*, t.name AS territory_name
     FROM crew_territories ct
     INNER JOIN territories t ON t.territory_id = ct.territory_id AND t.org_id = ct.org_id
     WHERE ct.crew_id = :cid AND ct.org_id = :org_id
     ORDER BY ct.start_dt DESC",
    [':cid' => $crewId]
)->fetchAll();

$activeTerritories = array_values(array_filter($crewTerritories, function ($ct) {
    $now = time();
    $st = strtotime($ct['start_dt']);
    $en = $ct['end_dt'] ? strtotime($ct['end_dt']) : null;
    return $st <= $now && ($en === null || $en >= $now);
}));
$hasTerritoryAssigned = !empty($crewTerritories);
$primaryTerritoryLabel = !empty($activeTerritories) ? $activeTerritories[0]['territory_name'] : (!empty($crewTerritories) ? $crewTerritories[0]['territory_name'] : 'Not Assigned');

// Crew Members
$crewMembers = org_query(
    "SELECT cm.*, TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) AS full_name,
            u.email, p.name AS profile_name
     FROM crew_members cm
     INNER JOIN users u ON u.user_id = cm.user_id AND u.org_id = cm.org_id
     INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
     WHERE cm.crew_id = :cid AND cm.org_id = :org_id
     ORDER BY cm.is_lead DESC, cm.start_dt DESC",
    [':cid' => $crewId]
)->fetchAll();

$activeMembers = array_values(array_filter($crewMembers, function ($cm) {
    $en = $cm['end_dt'] ? strtotime($cm['end_dt']) : null;
    return $en === null || $en >= time();
}));

// Crew Skills
$crewSkills = org_query(
    "SELECT cs.*, s.name AS skill_name
     FROM crew_skills cs
     INNER JOIN skills s ON s.skill_id = cs.skill_id AND s.org_id = cs.org_id
     WHERE cs.crew_id = :cid AND cs.org_id = :org_id
     ORDER BY s.name ASC",
    [':cid' => $crewId]
)->fetchAll();

// Eligible Field Agents in the crew's active/assigned territories for "+ Create" Member dropdown
$terrIds = array_values(array_unique(array_map(fn($ct) => (int) $ct['territory_id'], $crewTerritories)));
$eligibleUsers = [];
if (!empty($terrIds)) {
    $inPh = [];
    $euParams = [];
    foreach ($terrIds as $idx => $tid) {
        $inPh[] = ':t' . $idx;
        $euParams[':t' . $idx] = $tid;
    }
    $inSql = implode(',', $inPh);
    $eligibleUsers = org_query(
        "SELECT DISTINCT u.user_id, TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) AS full_name, p.name AS profile_name
         FROM users u
         INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
         INNER JOIN user_territories ut ON ut.user_id = u.user_id AND ut.org_id = u.org_id
         WHERE u.org_id = :org_id AND u.status = 'Active'
           AND p.name IN ('Field Agent', 'Limited Field Agent')
           AND ut.territory_id IN ($inSql)
           AND (ut.end_dt IS NULL OR ut.end_dt >= NOW())
         ORDER BY full_name ASC",
        $euParams
    )->fetchAll();
}

// Lookups
$allTerritories = org_query('SELECT territory_id, name FROM territories WHERE org_id = :org_id AND is_active = 1 ORDER BY name ASC')->fetchAll();
$allSkills      = org_query('SELECT skill_id, name FROM skills WHERE org_id = :org_id ORDER BY name ASC')->fetchAll();
?>
<div class="fsm-content">
  <!-- Crew Detail Header -->
  <div class="fsm-card p-3 mb-3">
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
      <div class="d-flex align-items-center gap-3">
        <a href="<?= e(url_for('workforce/crew/index.php')) ?>" class="btn btn-sm btn-light border rounded-circle" style="width:30px;height:30px;padding:3px;" title="Back to Crew">
          <i class="bi bi-arrow-left"></i>
        </a>
        <div>
          <div class="d-flex align-items-center gap-2">
            <h5 class="fw-semibold mb-0"><?= e($crew['name']) ?></h5>
            <?php if ((int) $crew['is_active'] === 1): ?>
              <span class="badge bg-success-subtle text-success">Active</span>
            <?php else: ?>
              <span class="badge bg-secondary-subtle text-secondary">Inactive</span>
            <?php endif; ?>
            <?php if (!empty($activeTerritories)): ?>
              <span class="badge bg-info-subtle text-info-emphasis border" style="font-size:11px;">Resource Available</span>
            <?php endif; ?>
          </div>
          <div class="d-flex flex-wrap align-items-center gap-3 mt-1 text-muted" style="font-size:13px;">
            <span><i class="bi bi-award text-warning me-1"></i>Lead: <strong><?= e($crew['lead_name'] ?: 'Not assigned') ?></strong></span>
            <span><i class="bi bi-geo-alt text-success me-1"></i>Territory: <strong><?= e($primaryTerritoryLabel) ?></strong></span>
            <span><i class="bi bi-people me-1"></i>Members: <?= count($activeMembers) ?><?= $crew['size'] ? ' / ' . (int) $crew['size'] : '' ?></span>
          </div>
        </div>
      </div>

      <div class="d-flex align-items-center gap-2">
        <?php if ($canManage): ?>
          <div class="btn-group">
            <button type="button" class="btn fsm-btn-primary btn-sm" id="btnEditCrew">Edit</button>
            <button type="button" class="btn fsm-btn-primary btn-sm dropdown-toggle dropdown-toggle-split" data-bs-toggle="dropdown"></button>
            <ul class="dropdown-menu dropdown-menu-end" style="font-size:13.5px;">
              <li><a class="dropdown-item" href="javascript:void(0)" id="btnOpenChangeLead"><i class="bi bi-award me-2 text-warning"></i>Change Lead</a></li>
              <?php if ($canDelete): ?>
                <li><hr class="dropdown-divider"></li>
                <li><a class="dropdown-item text-danger" href="javascript:void(0)" id="btnDeactivateCrew"><i class="bi bi-trash me-2"></i>Delete (Deactivate)</a></li>
              <?php endif; ?>
            </ul>
          </div>
        <?php endif; ?>
      </div>
    </div>

    <?php if (!$hasTerritoryAssigned && (int) $crew['is_active'] === 1): ?>
      <div class="alert alert-warning py-2 px-3 mt-3 mb-0 d-flex align-items-center gap-2" style="font-size:13px;">
        <i class="bi bi-exclamation-circle"></i>
        <span>This crew is not yet assigned to a territory. Assign a territory under the <strong>Territories</strong> tab to make this crew available as a Service Resource and add members.</span>
      </div>
    <?php endif; ?>
  </div>

  <div class="row g-3">
    <!-- Left Summary Column -->
    <div class="col-12 col-lg-4 col-xl-3">
      <div class="fsm-card p-3 mb-3">
        <div class="fw-semibold mb-2" style="font-size:14px;">Crew Information</div>
        <div style="font-size:13.5px;">
          <div class="row py-1"><div class="col-5 text-muted">Crew Name</div><div class="col-7 fw-medium"><?= e($crew['name']) ?></div></div>
          <div class="row py-1"><div class="col-5 text-muted">Crew Size</div><div class="col-7"><?= $crew['size'] ? (int) $crew['size'] : 'Unlimited' ?></div></div>
          <div class="row py-1"><div class="col-5 text-muted">Territory</div><div class="col-7"><?= e($primaryTerritoryLabel) ?></div></div>
          <div class="row py-1"><div class="col-5 text-muted">Description</div><div class="col-7"><?= e($crew['description'] ?: '--') ?></div></div>
        </div>
      </div>

      <div class="fsm-card p-3 mb-3">
        <div class="fw-semibold mb-2" style="font-size:14px;">Territories</div>
        <div style="font-size:13px;">
          <?php if (empty($crewTerritories)): ?>
            <div class="text-muted">No Territories Assigned</div>
          <?php else: ?>
            <?php foreach ($crewTerritories as $ct): ?>
              <div class="mb-2">
                <div class="fw-medium"><i class="bi bi-geo-alt me-1 text-success"></i><?= e($ct['territory_name']) ?></div>
                <div class="text-muted"><?= e(format_fsm_date($ct['start_dt'])) ?> &rarr; <?= $ct['end_dt'] ? e(format_fsm_date($ct['end_dt'])) : 'Ongoing' ?></div>
              </div>
            <?php endforeach; ?>
          <?php endif; ?>
        </div>
      </div>

      <div class="fsm-card p-3">
        <div class="fw-semibold mb-2" style="font-size:14px;">Members (<?= count($activeMembers) ?> active)</div>
        <div style="font-size:13px;">
          <?php if (empty($activeMembers)): ?>
            <div class="text-muted">No Active Members</div>
          <?php else: ?>
            <?php foreach ($activeMembers as $am): ?>
              <div class="d-flex align-items-center justify-content-between py-1">
                <span><?= e($am['full_name']) ?></span>
                <?php if ((int) $am['is_lead'] === 1): ?>
                  <span class="badge bg-warning-subtle text-dark border" style="font-size:11px;">Lead</span>
                <?php endif; ?>
              </div>
            <?php endforeach; ?>
          <?php endif; ?>
        </div>
      </div>
    </div>

    <!-- Right Tabs Column -->
    <div class="col-12 col-lg-8 col-xl-9">
      <div class="fsm-card">
        <ul class="nav fsm-tabs" role="tablist">
          <li class="nav-item"><a class="nav-link fsm-tab-link active" data-bs-toggle="tab" href="#tabCrewMembers">Crew Members</a></li>
          <li class="nav-item"><a class="nav-link fsm-tab-link" data-bs-toggle="tab" href="#tabCrewTerritories">Territories</a></li>
          <li class="nav-item"><a class="nav-link fsm-tab-link" data-bs-toggle="tab" href="#tabCrewSkills">Skills</a></li>
          <li class="nav-item"><a class="nav-link fsm-tab-link" data-bs-toggle="tab" href="#tabCrewSA">Service Appointments</a></li>
          <li class="nav-item"><a class="nav-link fsm-tab-link" data-bs-toggle="tab" href="#tabCrewCalendar">Calendar</a></li>
        </ul>

        <div class="tab-content p-4">
          <!-- Crew Members Tab -->
          <div class="tab-pane fade show active" id="tabCrewMembers">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h6 class="fw-semibold mb-0">Crew Members</h6>
              <?php if ($canManage): ?>
                <button type="button" class="btn btn-link fsm-link-green p-0 text-decoration-none" id="btnAddCrewMember">+ Create</button>
              <?php endif; ?>
            </div>
            <div class="fsm-table-wrap">
              <table class="table fsm-table">
                <thead>
                  <tr>
                    <th>Service Resource</th>
                    <th>Profile</th>
                    <th>Start Date Time</th>
                    <th>End Date Time</th>
                    <th>Role</th>
                    <?php if ($canManage): ?><th class="text-end">Actions</th><?php endif; ?>
                  </tr>
                </thead>
                <tbody>
                  <?php if (empty($crewMembers)): ?>
                    <tr><td colspan="<?= $canManage ? 6 : 5 ?>" class="text-center py-4 text-muted">No Records Found</td></tr>
                  <?php else: ?>
                    <?php foreach ($crewMembers as $cm): ?>
                      <?php
                        $isPastStart = strtotime($cm['start_dt']) < time();
                        $isActiveMem = ($cm['end_dt'] === null || strtotime($cm['end_dt']) >= time());
                      ?>
                      <tr>
                        <td>
                          <a href="<?= e(url_for('workforce/users/view.php?id=' . (int) $cm['user_id'])) ?>" class="fw-medium text-dark">
                            <?= e($cm['full_name']) ?>
                          </a>
                        </td>
                        <td><?= e($cm['profile_name']) ?></td>
                        <td><?= e(format_fsm_dt($cm['start_dt'])) ?></td>
                        <td><?= $cm['end_dt'] ? e(format_fsm_dt($cm['end_dt'])) : '-' ?></td>
                        <td>
                          <?= (int) $cm['is_lead'] === 1 ? '<span class="badge bg-warning-subtle text-dark border"><i class="bi bi-award-fill text-warning me-1"></i>Lead</span>' : '<span class="text-muted">Member</span>' ?>
                        </td>
                        <?php if ($canManage): ?>
                          <td class="text-end text-nowrap">
                            <?php if ($isActiveMem && (int) $cm['is_lead'] === 0): ?>
                              <button type="button" class="btn btn-sm btn-link text-warning p-0 me-2 btn-make-lead" data-user-id="<?= (int) $cm['user_id'] ?>">Make Lead</button>
                            <?php endif; ?>
                            <button type="button" class="btn btn-sm btn-link text-success p-0 btn-edit-member"
                              data-id="<?= (int) $cm['id'] ?>"
                              data-user-id="<?= (int) $cm['user_id'] ?>"
                              data-user-name="<?= e($cm['full_name']) ?>"
                              data-start="<?= e(date('Y-m-d\TH:i', strtotime($cm['start_dt']))) ?>"
                              data-end="<?= $cm['end_dt'] ? e(date('Y-m-d\TH:i', strtotime($cm['end_dt']))) : '' ?>"
                              data-past-start="<?= $isPastStart ? '1' : '0' ?>">
                              <?= $isActiveMem ? 'Set End / Edit' : 'View Dates' ?>
                            </button>
                          </td>
                        <?php endif; ?>
                      </tr>
                    <?php endforeach; ?>
                  <?php endif; ?>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Territories Tab -->
          <div class="tab-pane fade" id="tabCrewTerritories">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h6 class="fw-semibold mb-0">Territories</h6>
              <?php if ($canManage): ?>
                <button type="button" class="btn btn-link fsm-link-green p-0 text-decoration-none" id="btnAddCrewTerritory">+ Create</button>
              <?php endif; ?>
            </div>
            <div class="fsm-table-wrap">
              <table class="table fsm-table">
                <thead><tr><th>Territory</th><th>Start Date Time</th><th>End Date Time</th></tr></thead>
                <tbody>
                  <?php if (empty($crewTerritories)): ?>
                    <tr><td colspan="3" class="text-center py-4 text-muted">No Records Found</td></tr>
                  <?php else: ?>
                    <?php foreach ($crewTerritories as $ct): ?>
                      <tr>
                        <td class="fw-medium"><?= e($ct['territory_name']) ?></td>
                        <td><?= e(format_fsm_dt($ct['start_dt'])) ?></td>
                        <td><?= $ct['end_dt'] ? e(format_fsm_dt($ct['end_dt'])) : '-' ?></td>
                      </tr>
                    <?php endforeach; ?>
                  <?php endif; ?>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Skills Tab -->
          <div class="tab-pane fade" id="tabCrewSkills">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h6 class="fw-semibold mb-0">Crew Skills</h6>
              <?php if ($canManage): ?>
                <button type="button" class="btn btn-link fsm-link-green p-0 text-decoration-none" id="btnAssignCrewSkill">+ Assign</button>
              <?php endif; ?>
            </div>
            <div class="fsm-table-wrap">
              <table class="table fsm-table">
                <thead>
                  <tr><th>Skill</th><th>Rating</th><?php if ($canManage): ?><th class="text-end">Action</th><?php endif; ?></tr>
                </thead>
                <tbody>
                  <?php if (empty($crewSkills)): ?>
                    <tr><td colspan="<?= $canManage ? 3 : 2 ?>" class="text-center py-4 text-muted">No Records Found</td></tr>
                  <?php else: ?>
                    <?php foreach ($crewSkills as $cs): ?>
                      <tr>
                        <td class="fw-medium"><?= e($cs['skill_name']) ?></td>
                        <td>
                          <?php for ($i = 1; $i <= 5; $i++): ?>
                            <i class="bi bi-star<?= $i <= (int) $cs['rating'] ? '-fill text-warning' : ' text-muted' ?>"></i>
                          <?php endfor; ?>
                          <span class="ms-1 text-muted small">(<?= (int) $cs['rating'] ?>/5)</span>
                        </td>
                        <?php if ($canManage): ?>
                          <td class="text-end">
                            <button type="button" class="btn btn-sm btn-link text-danger p-0 btn-del-cskill" data-id="<?= (int) $cs['id'] ?>">Remove</button>
                          </td>
                        <?php endif; ?>
                      </tr>
                    <?php endforeach; ?>
                  <?php endif; ?>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Service Appointments Shell -->
          <div class="tab-pane fade" id="tabCrewSA">
            <div class="border rounded"><?php render_empty_state('No Records Found', 'bi-calendar2-x'); ?></div>
          </div>

          <!-- Calendar Shell -->
          <div class="tab-pane fade" id="tabCrewCalendar">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <span class="fw-semibold">&lsaquo; December, 2026 &rsaquo;</span>
              <span class="badge bg-light text-secondary border">Month View</span>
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
        </div>
      </div>
    </div>
  </div>
</div>

<!-- Edit Crew Drawer -->
<div class="offcanvas offcanvas-end fsm-drawer" tabindex="-1" id="editCrewDrawer">
  <div class="offcanvas-header">
    <h5 class="offcanvas-title">Edit Crew</h5>
    <button type="button" class="btn-close" data-bs-dismiss="offcanvas"></button>
  </div>
  <form id="editCrewForm" class="d-flex flex-column flex-grow-1 overflow-hidden">
    <input type="hidden" name="id" value="<?= $crewId ?>">
    <div class="offcanvas-body overflow-auto p-4">
      <div class="fw-semibold mb-3" style="font-size:14px;">Crew Information</div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Crew Name</label>
        <div class="col-8"><input type="text" name="name" class="form-control fsm-required" value="<?= e($crew['name']) ?>" required></div>
      </div>
      <div class="row mb-3 align-items-center">
        <label class="col-4 text-end text-muted" style="font-size:13.5px;">Crew Size</label>
        <div class="col-8"><input type="number" name="size" class="form-control" min="1" value="<?= e((string) ($crew['size'] ?? '')) ?>"></div>
      </div>
      <div class="row mb-2 align-items-start">
        <label class="col-4 text-end text-muted pt-1" style="font-size:13.5px;">Description</label>
        <div class="col-8"><textarea name="description" class="form-control" rows="3"><?= e($crew['description']) ?></textarea></div>
      </div>
    </div>
    <div class="fsm-drawer-footer">
      <button type="button" class="btn fsm-btn-secondary" data-bs-dismiss="offcanvas">Cancel</button>
      <button type="submit" class="btn fsm-btn-primary">Save</button>
    </div>
  </form>
</div>

<!-- Create / Edit Crew Member Modal -->
<div class="modal fade" id="crewMemberModal" tabindex="-1">
  <div class="modal-dialog modal-dialog-centered">
    <div class="modal-content">
      <div class="modal-header border-0 pb-1">
        <h6 class="modal-title fw-semibold" id="cmModalTitle">Create Member</h6>
        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
      </div>
      <form id="crewMemberForm">
        <input type="hidden" name="id" id="cmId" value="">
        <input type="hidden" name="crew_id" value="<?= $crewId ?>">
        <div class="modal-body pt-2">
          <div id="cmErrorBanner" class="fsm-error-banner mb-3" style="display:none;"></div>

          <div class="row mb-3 align-items-center" id="cmUserSelectRow">
            <label class="col-4 text-end text-muted" style="font-size:13.5px;">Service Resource</label>
            <div class="col-8">
              <select name="user_id" id="cmUserId" class="form-select fsm-required" required>
                <option value="">Select Field Agent</option>
                <?php foreach ($eligibleUsers as $eu): ?>
                  <option value="<?= (int) $eu['user_id'] ?>"><?= e($eu['full_name']) ?> (<?= e($eu['profile_name']) ?>)</option>
                <?php endforeach; ?>
              </select>
            </div>
          </div>
          <div class="row mb-3 align-items-center" id="cmUserReadonlyRow" style="display:none;">
            <label class="col-4 text-end text-muted" style="font-size:13.5px;">Service Resource</label>
            <div class="col-8 fw-medium" id="cmUserReadonlyName"></div>
          </div>

          <div class="row mb-3 align-items-center">
            <label class="col-4 text-end text-muted" style="font-size:13.5px;">Start Date Time</label>
            <div class="col-8"><input type="datetime-local" name="start_dt" id="cmStartDt" class="form-control fsm-required" required></div>
          </div>
          <div class="row mb-3 align-items-center">
            <label class="col-4 text-end text-muted" style="font-size:13.5px;">End Date Time</label>
            <div class="col-8"><input type="datetime-local" name="end_dt" id="cmEndDt" class="form-control"></div>
          </div>
          <div class="row mb-1 align-items-center" id="cmLeadRow">
            <div class="col-8 offset-4">
              <div class="form-check">
                <input class="form-check-input" type="checkbox" name="is_lead" value="1" id="cmIsLead">
                <label class="form-check-label" for="cmIsLead" style="font-size:13.5px;">Set as Crew Lead</label>
              </div>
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

<!-- Add Crew Territory Modal -->
<div class="modal fade" id="crewTerritoryModal" tabindex="-1">
  <div class="modal-dialog modal-dialog-centered">
    <div class="modal-content">
      <div class="modal-header border-0 pb-1">
        <h6 class="modal-title fw-semibold">Assign Territory</h6>
        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
      </div>
      <form id="crewTerritoryForm">
        <input type="hidden" name="crew_id" value="<?= $crewId ?>">
        <div class="modal-body pt-2">
          <div id="ctErrorBanner" class="fsm-error-banner mb-3" style="display:none;"></div>
          <div class="row mb-3 align-items-center">
            <label class="col-4 text-end text-muted" style="font-size:13.5px;">Territory</label>
            <div class="col-8">
              <select name="territory_id" class="form-select fsm-required" required>
                <option value="">Select Territory</option>
                <?php foreach ($allTerritories as $t): ?>
                  <option value="<?= (int) $t['territory_id'] ?>"><?= e($t['name']) ?></option>
                <?php endforeach; ?>
              </select>
            </div>
          </div>
          <div class="row mb-3 align-items-center">
            <label class="col-4 text-end text-muted" style="font-size:13.5px;">Start Date Time</label>
            <div class="col-8"><input type="datetime-local" name="start_dt" id="ctStartDt" class="form-control fsm-required" required></div>
          </div>
          <div class="row mb-2 align-items-center">
            <label class="col-4 text-end text-muted" style="font-size:13.5px;">End Date Time</label>
            <div class="col-8"><input type="datetime-local" name="end_dt" class="form-control"></div>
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

<!-- Assign Crew Skill Modal -->
<div class="modal fade" id="crewSkillModal" tabindex="-1">
  <div class="modal-dialog modal-dialog-centered">
    <div class="modal-content">
      <div class="modal-header border-0 pb-1">
        <h6 class="modal-title fw-semibold">Assign Skill</h6>
        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
      </div>
      <form id="crewSkillForm">
        <input type="hidden" name="crew_id" value="<?= $crewId ?>">
        <div class="modal-body pt-2">
          <div class="row mb-3 align-items-center">
            <label class="col-4 text-end text-muted" style="font-size:13.5px;">Skill</label>
            <div class="col-8">
              <select name="skill_id" class="form-select fsm-required" required>
                <option value="">Select Skill</option>
                <?php foreach ($allSkills as $sk): ?>
                  <option value="<?= (int) $sk['skill_id'] ?>"><?= e($sk['name']) ?></option>
                <?php endforeach; ?>
              </select>
            </div>
          </div>
          <div class="row mb-2 align-items-center">
            <label class="col-4 text-end text-muted" style="font-size:13.5px;">Rating</label>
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
        </div>
        <div class="modal-footer border-0">
          <button type="button" class="btn fsm-btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn fsm-btn-primary">Save</button>
        </div>
      </form>
    </div>
  </div>
</div>

<!-- Change Lead Modal -->
<div class="modal fade" id="changeLeadModal" tabindex="-1">
  <div class="modal-dialog modal-dialog-centered">
    <div class="modal-content">
      <div class="modal-header border-0 pb-1">
        <h6 class="modal-title fw-semibold">Change Crew Lead</h6>
        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
      </div>
      <form id="changeLeadForm">
        <input type="hidden" name="crew_id" value="<?= $crewId ?>">
        <div class="modal-body">
          <label class="form-label text-muted" style="font-size:13px;">Select Active Member as Lead</label>
          <select name="user_id" class="form-select fsm-required" required>
            <?php foreach ($activeMembers as $am): ?>
              <option value="<?= (int) $am['user_id'] ?>" <?= (int) $am['user_id'] === (int) $crew['lead_user_id'] ? 'selected' : '' ?>>
                <?= e($am['full_name']) ?>
              </option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="modal-footer border-0">
          <button type="button" class="btn fsm-btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn fsm-btn-primary">Update Lead</button>
        </div>
      </form>
    </div>
  </div>
</div>

<script>
window.DETAIL_CREW_ID = <?= $crewId ?>;
</script>
<?php render_app_end([url_for('workforce/crew/crew.js')]); ?>
