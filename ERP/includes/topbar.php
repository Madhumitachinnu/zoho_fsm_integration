<?php
// Top navigation bar with breadcrumb, DEV Org & Profile switchers, quick-create menu, Setup gear, bell, and avatar drawer.

declare(strict_types=1);

$opts = $GLOBALS['PAGE_OPTS'] ?? [];
$user = current_user();
$org = current_org();
$profiles = get_all_profiles();
$orgs = get_all_organizations();
$isSetup = !empty($opts['is_setup']);
?>
<header class="fsm-topbar">
  <div class="d-flex align-items-center gap-2 gap-md-3 min-w-0">
    <?php if (!$isSetup): ?>
      <button type="button" class="fsm-top-icon-btn d-lg-none flex-shrink-0" id="fsmMobileMenuBtn" aria-label="Toggle Menu">
        <i class="bi bi-list fs-5"></i>
      </button>
    <?php endif; ?>
    <div class="fsm-breadcrumb min-w-0">
      <?php if (!empty($opts['parent_crumb'])): ?>
        <span class="fsm-breadcrumb-parent d-none d-sm-inline"><?= e($opts['parent_crumb']) ?></span>
        <i class="bi bi-caret-right-fill fsm-breadcrumb-sep d-none d-sm-inline"></i>
      <?php endif; ?>
      <span class="fsm-breadcrumb-current text-truncate"><?= e($opts['current_crumb'] ?? ($isSetup ? 'Setup' : 'Dashboard')) ?></span>
    </div>
  </div>

  <div class="fsm-topbar-right">
    <div class="fsm-dev-bar">
      <?php if (count($orgs) > 1): // the organization switcher only exists when there is more than one organization to switch between ?>
      <!-- DEV-ONLY Organization Switcher -->
      <div class="fsm-dev-switcher <?= (int) $org['org_id'] !== 1 ? 'is-impersonating' : '' ?>" title="DEV-ONLY: Switch active organization">
        <span class="text-muted d-none d-md-inline">Org:</span>
        <select id="devViewOrgSelect" aria-label="Switch organization">
          <?php foreach ($orgs as $o): ?>
            <option value="<?= (int) $o['org_id'] ?>" <?= (int) $o['org_id'] === (int) $org['org_id'] ? 'selected' : '' ?>>
              <?= e($o['name']) ?> (<?= (int) $o['org_id'] ?>)
            </option>
          <?php endforeach; ?>
        </select>
      </div>
      <?php endif; ?>


      <?php if (!empty($user['is_org_admin']) || !empty($user['is_impersonated_profile'])): // only an organization administrator may preview other profiles ?>
      <!-- DEV-ONLY View as Profile switcher -->
      <div class="fsm-dev-switcher <?= !empty($user['is_impersonated_profile']) ? 'is-impersonating' : '' ?>" title="DEV-ONLY: Preview permissions as any profile">
        <span class="text-muted d-none d-md-inline">View as:</span>
        <select id="devViewProfileSelect" aria-label="View as profile">
          <?php foreach ($profiles as $prof): ?>
            <option value="<?= (int) $prof['profile_id'] ?>" <?= (int) $prof['profile_id'] === (int) $user['profile_id'] ? 'selected' : '' ?>>
              <?= e($prof['name']) ?>
            </option>
          <?php endforeach; ?>
        </select>
      </div>
      <?php endif; ?>

    </div>

    <div class="fsm-topbar-actions">
      <div class="fsm-trial-wrap d-none d-xl-inline-flex">
      <span>Premium Trial</span>
      <span>&bull;</span>
      <a href="<?= e(url_for('placeholder/placeholder.php?module=Upgrade')) ?>" class="fsm-upgrade-link">Upgrade</a>
    </div>

    <span class="fsm-divider-v d-none d-xl-inline-block"></span>

    <div class="dropdown">
      <button type="button" class="fsm-quick-add-btn" data-bs-toggle="dropdown" aria-expanded="false" title="Quick Create">
        <i class="bi bi-plus"></i>
      </button>
      <ul class="dropdown-menu dropdown-menu-end shadow-sm" style="font-size:13.5px;min-width:190px;">
        <li class="dropdown-header text-uppercase" style="font-size:11px;">Quick Create</li>
        <?php if (can('user_management', 'add_user')): ?>
          <li><a class="dropdown-item" href="<?= e(url_for('workforce/users/users.php?new=1')) ?>"><i class="bi bi-person-plus me-2 text-success"></i>New User</a></li>
        <?php endif; ?>
        <?php if (can_manage_crew()): ?>
          <li><a class="dropdown-item" href="<?= e(url_for('workforce/crew/crew.php?new=1')) ?>"><i class="bi bi-people me-2 text-success"></i>New Crew</a></li>
        <?php endif; ?>
        <?php if (can('equipment', 'create')): ?>
          <li><a class="dropdown-item" href="<?= e(url_for('workforce/equipment/equipment.php?new=1')) ?>"><i class="bi bi-wrench-adjustable me-2 text-success"></i>New Equipment</a></li>
        <?php endif; ?>
        <?php if (can('time_off', 'create', 'own')): ?>
          <li><a class="dropdown-item" href="<?= e(url_for('workforce/time_off/time_off.php?new=1')) ?>"><i class="bi bi-calendar-x me-2 text-success"></i>New Time Off</a></li>
        <?php endif; ?>
        <?php if (can('territories', 'create')): ?>
          <li><a class="dropdown-item" href="<?= e(url_for('setup/territories/territories.php?new=1')) ?>"><i class="bi bi-geo-alt me-2 text-success"></i>New Territory</a></li>
        <?php endif; ?>
        <?php if (can('skills', 'create')): ?>
          <li><a class="dropdown-item" href="<?= e(url_for('setup/skills/skills.php?new=1')) ?>"><i class="bi bi-award me-2 text-success"></i>New Skill</a></li>
        <?php endif; ?>
        <?php if (can_manage_profiles()): ?>
          <li><a class="dropdown-item" href="<?= e(url_for('setup/profiles/profiles.php?new=1')) ?>"><i class="bi bi-shield-plus me-2 text-success"></i>Clone Profile</a></li>
        <?php endif; ?>
        <li><hr class="dropdown-divider"></li>
        <li><a class="dropdown-item" href="<?= e(url_for('work_order_management/work_orders/work_orders.php')) ?>"><i class="bi bi-file-earmark-plus me-2 text-muted"></i>New Work Order</a></li>
      </ul>
    </div>

    <a href="<?= e(url_for('setup/profiles/profiles.php')) ?>" class="fsm-top-icon-btn <?= $isSetup ? 'is-active' : '' ?>" title="Setup">
      <i class="bi bi-gear"></i>
    </a>

    <div class="dropdown">
      <button type="button" class="fsm-top-icon-btn" data-bs-toggle="dropdown" aria-expanded="false" title="Notifications">
        <i class="bi bi-bell"></i>
      </button>
      <div class="dropdown-menu dropdown-menu-end p-3 shadow-sm" style="width:270px;font-size:13px;">
        <div class="fw-semibold mb-2">Notifications</div>
        <div class="text-muted text-center py-3"><i class="bi bi-bell-slash d-block fs-4 mb-1"></i>No new notifications</div>
      </div>
    </div>

    <button type="button" class="fsm-avatar-btn" data-bs-toggle="offcanvas" data-bs-target="#fsmAvatarDrawer" title="<?= e($user['full_name']) ?>">
      <i class="bi bi-person-fill"></i>
    </button>
    </div>
  </div>
</header>

<!-- Right Avatar Drawer -->
<div class="offcanvas offcanvas-end" tabindex="-1" id="fsmAvatarDrawer" style="width:390px;">
  <div class="offcanvas-body p-0 d-flex flex-column">
    <div class="p-3 border-bottom d-flex align-items-start gap-3 bg-light">
      <div class="rounded-circle bg-secondary-subtle text-secondary d-flex align-items-center justify-content-center flex-shrink-0" style="width:52px;height:52px;font-size:24px;">
        <i class="bi bi-person-fill"></i>
      </div>
      <div class="flex-grow-1 min-w-0">
        <div class="d-flex justify-content-between align-items-start">
          <div>
            <div class="fw-semibold text-dark" style="font-size:15px;"><?= e($user['full_name']) ?></div>
            <div class="text-muted" style="font-size:12px;">User Id: <?= (int) ($user['user_id'] ?? $user['id']) ?></div>
            <div class="text-success fw-medium mt-1" style="font-size:12px;"><i class="bi bi-shield-check me-1"></i><?= e($user['profile_name']) ?></div>
          </div>
          <button type="button" class="btn-close" data-bs-dismiss="offcanvas"></button>
        </div>
        <div class="d-flex gap-2 mt-2">
          <button type="button" class="btn fsm-btn-secondary btn-sm py-1 px-2" style="font-size:12px;" onclick="fsmToast('My Account is static in this replica')">My Account</button>
          <button type="button" class="btn fsm-btn-secondary btn-sm py-1 px-2 text-danger" style="font-size:12px;" onclick="fsmToast('Authentication is handled by another team member')">Sign Out</button>
        </div>
      </div>
    </div>

    <div class="p-3 overflow-auto flex-grow-1">
      <div class="fsm-card p-3 mb-3">
        <div class="d-flex align-items-center justify-content-between">
          <div>
            <div class="text-muted" style="font-size:11.5px;">Organization</div>
            <div class="fw-semibold" style="font-size:14px;"><?= e($org['name']) ?></div>
            <div class="text-muted" style="font-size:12px;">Org ID: <?= (int) $org['org_id'] ?></div>
          </div>
          <span class="badge bg-success-subtle text-success">Active</span>
        </div>
      </div>

      <div class="fsm-card p-3 mb-3">
        <div class="d-flex align-items-center justify-content-between mb-2">
          <span class="fw-semibold" style="font-size:13.5px;">Subscription</span>
          <span class="badge text-bg-success" style="font-size:11px;">PremiumTrial</span>
        </div>
        <div class="text-muted mb-2" style="font-size:12px;">0.00 GB Used of 10.00 GB &bull; Expires Dec 17, 2026</div>
        <div class="row g-2 text-center" style="font-size:12px;">
          <div class="col-4">
            <div class="p-2 bg-light rounded">
              <div class="fw-semibold">0 / 120</div>
              <div class="text-muted" style="font-size:11px;">Work Orders</div>
            </div>
          </div>
          <div class="col-4">
            <div class="p-2 bg-light rounded">
              <div class="fw-semibold">0 / 60</div>
              <div class="text-muted" style="font-size:11px;">Appointments</div>
            </div>
          </div>
          <div class="col-4">
            <div class="p-2 bg-light rounded">
              <div class="fw-semibold">0 / 60</div>
              <div class="text-muted" style="font-size:11px;">Invoices</div>
            </div>
          </div>
        </div>
      </div>

      <div class="mb-3">
        <div class="fw-semibold mb-2" style="font-size:13px;">Need Help?</div>
        <div class="row g-2" style="font-size:12.5px;">
          <?php
            $helpItems = [
              ['bi-book', 'Help Guide'],
              ['bi-question-circle', 'FAQ'],
              ['bi-envelope', 'Write to us'],
              ['bi-people', 'Community'],
              ['bi-camera-video', 'Live Webinar'],
              ['bi-display', 'Request Demo'],
              ['bi-rocket-takeoff', 'Getting Started'],
            ];
            foreach ($helpItems as [$ico, $lbl]):
          ?>
            <div class="col-6">
              <a href="javascript:void(0)" onclick="fsmToast('<?= e($lbl) ?> (static help link)')" class="d-flex align-items-center gap-2 p-2 rounded border bg-white text-dark">
                <i class="bi <?= e($ico) ?> text-success"></i>
                <span><?= e($lbl) ?></span>
              </a>
            </div>
          <?php endforeach; ?>
        </div>
      </div>

      <div class="p-3 rounded bg-light border d-flex align-items-center justify-content-between">
        <div>
          <div class="fw-semibold" style="font-size:13px;">Mobile Apps</div>
          <div class="text-muted" style="font-size:11.5px;">Manage field work on iOS &amp; Android</div>
        </div>
        <div class="d-flex gap-2 fs-5 text-secondary">
          <i class="bi bi-apple"></i>
          <i class="bi bi-android2"></i>
        </div>
      </div>
    </div>
  </div>
</div>
