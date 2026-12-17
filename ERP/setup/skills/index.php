<?php
// Setup > Workforce > Skills page with Zoho empty state, skill list, and Create/Edit modal.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

render_app_start([
    'title'         => 'Skills - Setup | Zoho FSM',
    'is_setup'      => true,
    'setup_active'  => 'skills',
    'parent_crumb'  => 'Workforce',
    'current_crumb' => 'Skills',
]);

if (!can('skills', 'view')) {
    render_access_denied_page();
}

$canCreate = can('skills', 'create');
$canEdit   = can('skills', 'edit');
$canDelete = can('skills', 'delete');
?>
<div class="fsm-card p-4">
  <div id="skillsListContainer" style="display:none;">
    <div class="d-flex justify-content-between align-items-start mb-3">
      <div>
        <h5 class="fw-semibold mb-1" style="color:#111119;">Skills</h5>
        <p class="text-muted mb-0" style="font-size:13.5px;">Create skills to cover the different work specializations available in your organization.</p>
      </div>
      <div class="d-flex align-items-center gap-3">
        <a href="javascript:void(0)" class="fsm-link-green" onclick="fsmToast('Skills Help Guide (static)')"><i class="bi bi-question-circle me-1"></i>Help</a>
        <?php if ($canCreate): ?>
          <button type="button" class="btn fsm-btn-primary" id="btnAddSkillHeader">Add Skill</button>
        <?php endif; ?>
      </div>
    </div>

    <div class="mb-3" style="max-width:260px;">
      <div class="position-relative">
        <i class="bi bi-search position-absolute top-50 translate-middle-y text-muted" style="left:10px;font-size:12.5px;"></i>
        <input type="text" id="skillSearch" class="form-control form-control-sm ps-4" placeholder="Search">
      </div>
    </div>

    <div class="fsm-table-wrap">
      <table class="table fsm-table">
        <thead>
          <tr>
            <th>Skill Name</th>
            <th>Description</th>
            <th>Assigned Resources</th>
            <th>Created By</th>
            <th>Created Time</th>
            <?php if ($canEdit || $canDelete): ?><th class="text-end">Actions</th><?php endif; ?>
          </tr>
        </thead>
        <tbody id="skillsTableBody"></tbody>
      </table>
    </div>
  </div>

  <!-- Zoho FSM Skills Empty State -->
  <div id="skillsEmptyContainer" class="py-5" style="display:none;">
    <div class="d-flex justify-content-end mb-2">
      <a href="javascript:void(0)" class="fsm-link-green" onclick="fsmToast('Skills Help Guide (static)')"><i class="bi bi-question-circle me-1"></i>Help</a>
    </div>
    <div class="d-flex flex-column flex-md-row align-items-center justify-content-center gap-4 py-5 mx-auto" style="max-width:740px;">
      <div class="rounded-4 border bg-light d-flex align-items-center justify-content-center flex-shrink-0" style="width:180px;height:140px;color:#11995f;">
        <i class="bi bi-award" style="font-size:56px;"></i>
      </div>
      <div>
        <h5 class="fw-semibold mb-2" style="color:#111119;">Skills</h5>
        <p class="text-muted mb-3" style="font-size:13.5px;line-height:1.6;">
          Create skills to cover the different work specializations available in your organization. Associate skills to each field technician and assign the right type of technician to each service request.
        </p>
        <?php if ($canCreate): ?>
          <button type="button" class="btn fsm-btn-primary" id="btnAddSkillEmpty">Add Skill</button>
        <?php endif; ?>
      </div>
    </div>
  </div>
</div>

<!-- Create / Edit Skill Modal -->
<div class="modal fade" id="skillModal" tabindex="-1">
  <div class="modal-dialog modal-dialog-centered">
    <div class="modal-content">
      <div class="modal-header border-0 pb-1">
        <h6 class="modal-title fw-semibold" id="skillModalTitle">Create Skill</h6>
        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
      </div>
      <form id="skillForm">
        <input type="hidden" name="id" id="skillId" value="">
        <div class="modal-body pt-3">
          <div class="row mb-3 align-items-center">
            <label class="col-4 text-end text-muted" style="font-size:13.5px;">Skill Name</label>
            <div class="col-8">
              <input type="text" name="name" id="skillName" class="form-control fsm-required" required>
            </div>
          </div>
          <div class="row mb-2 align-items-start">
            <label class="col-4 text-end text-muted pt-1" style="font-size:13.5px;">Description</label>
            <div class="col-8">
              <textarea name="description" id="skillDesc" class="form-control" rows="3"></textarea>
            </div>
          </div>
        </div>
        <div class="modal-footer border-0">
          <button type="button" class="btn fsm-btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn fsm-btn-primary" id="btnSaveSkill">Create</button>
        </div>
      </form>
    </div>
  </div>
</div>

<script>
window.SKILL_PERMS = {
  canCreate: <?= $canCreate ? 'true' : 'false' ?>,
  canEdit: <?= $canEdit ? 'true' : 'false' ?>,
  canDelete: <?= $canDelete ? 'true' : 'false' ?>
};
</script>
<?php render_app_end([url_for('setup/skills/skills.js')]); ?>
