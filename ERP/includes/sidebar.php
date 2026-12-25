<?php
// Dark collapsible left sidebar built from the single get_sidebar_menu() configuration array.

declare(strict_types=1);

$opts = $GLOBALS['PAGE_OPTS'] ?? [];
$activeNav = $opts['active_nav'] ?? 'dashboard';
$menu = get_sidebar_menu();
?>
<div class="fsm-sidebar-backdrop" id="fsmSidebarBackdrop"></div>
<aside class="fsm-sidebar" aria-label="Primary Navigation">
  <a href="<?= e(url_for('home/dashboard/dashboard.php')) ?>" class="fsm-sidebar-brand">
    <span class="fsm-brand-logo"><i class="bi bi-truck"></i></span>
    <span class="fsm-brand-name">Zoho FSM</span>
  </a>

  <div class="fsm-sidebar-scroll">
    <?php foreach ($menu as $group): ?>
      <?php
        if (!empty($group['perm']) && !can($group['perm'][0], $group['perm'][1] ?? 'view')) {
            continue;
        }
        $children = array_values(array_filter($group['children'] ?? [], function ($child) {
            return empty($child['perm']) || can($child['perm'][0], $child['perm'][1] ?? 'view');
        }));
        $isLeaf = empty($group['children']) && !empty($group['url']);
        $groupActive = ($activeNav === $group['key']);
        foreach ($children as $c) {
            if ($c['key'] === $activeNav) {
                $groupActive = true;
            }
        }
      ?>
      <?php if ($isLeaf): ?>
        <div class="fsm-nav-group">
          <a href="<?= e($group['url']) ?>" class="fsm-nav-leaf <?= $groupActive ? 'is-active' : '' ?>" title="<?= e($group['label']) ?>">
            <i class="bi <?= e($group['icon']) ?>"></i>
            <span class="fsm-nav-label"><?= e($group['label']) ?></span>
          </a>
        </div>
      <?php elseif (!empty($children)): ?>
        <div class="fsm-nav-group">
          <div class="fsm-nav-parent <?= $groupActive ? 'is-active' : '' ?>" title="<?= e($group['label']) ?>">
            <i class="bi <?= e($group['icon']) ?>"></i>
            <span class="fsm-nav-label"><?= e($group['label']) ?></span>
          </div>
          <div class="fsm-nav-submenu" style="<?= $groupActive ? '' : '' ?>">
            <?php foreach ($children as $child): ?>
              <a href="<?= e($child['url']) ?>" class="fsm-nav-child <?= $activeNav === $child['key'] ? 'is-active' : '' ?>">
                <i class="bi <?= e($child['icon']) ?>"></i>
                <span class="fsm-nav-label"><?= e($child['label']) ?></span>
              </a>
            <?php endforeach; ?>
          </div>
        </div>
      <?php endif; ?>
    <?php endforeach; ?>
  </div>

  <div class="fsm-sidebar-footer">
    <button type="button" id="fsmSidebarToggle" class="fsm-collapse-btn" title="Collapse/Expand sidebar">
      <i class="bi bi-layout-sidebar-inset"></i>
    </button>
  </div>
</aside>
