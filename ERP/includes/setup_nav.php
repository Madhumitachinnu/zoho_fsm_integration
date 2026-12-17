<?php
// Left navigation panel titled "Setup Home" with back arrow to Home > Dashboard, live search, and collapsible groups.

declare(strict_types=1);

$opts = $GLOBALS['PAGE_OPTS'] ?? [];
$setupActive = $opts['setup_active'] ?? 'profiles';
$sections = get_setup_sections();
?>
<aside class="fsm-setup-nav" aria-label="Setup Home Navigation">
  <div class="d-flex align-items-center gap-2 mb-3 pb-2 border-bottom">
    <a href="<?= e(url_for('home/dashboard.php')) ?>"
       class="d-inline-flex align-items-center justify-content-center rounded-circle border text-dark flex-shrink-0"
       style="width:28px;height:28px;background:#f8fafc;" title="Back to Home > Dashboard">
      <i class="bi bi-arrow-left"></i>
    </a>
    <span class="fw-semibold" style="font-size:15px;color:#111119;">Setup Home</span>
  </div>

  <div class="mb-3 position-relative">
    <i class="bi bi-search position-absolute top-50 translate-middle-y text-muted" style="left:10px;font-size:12px;"></i>
    <input type="text" id="setupNavSearch" class="form-control form-control-sm ps-4" placeholder="Search">
  </div>

  <div id="setupNavAccordion">
    <?php foreach ($sections as $sec): ?>
      <?php
        $items = array_values(array_filter($sec['items'], function ($it) {
            return empty($it['perm']) || can($it['perm'][0], $it['perm'][1] ?? 'view');
        }));
        if (empty($items)) continue;
        $isOpen = false;
        foreach ($items as $it) {
            if ($it['key'] === $setupActive) $isOpen = true;
        }
      ?>
      <div class="mb-2 setup-nav-group">
        <div class="d-flex align-items-center gap-1 fw-semibold text-dark py-1 px-1 setup-nav-group-toggle" style="font-size:13px;cursor:pointer;"
             onclick="const $m=$(this).next(); $m.slideToggle(120); $(this).find('i').toggleClass('bi-caret-right-fill bi-caret-down-fill');">
          <i class="bi bi-caret-<?= $isOpen ? 'down' : 'right' ?>-fill" style="font-size:10px;color:#627282;"></i>
          <span><?= e($sec['title']) ?></span>
        </div>
        <div class="ps-3" style="<?= $isOpen ? '' : 'display:none;' ?>">
          <?php foreach ($items as $it): ?>
            <a href="<?= e($it['url']) ?>" class="fsm-setup-nav-item <?= $setupActive === $it['key'] ? 'is-active' : '' ?>" data-label="<?= e(strtolower($it['label'])) ?>">
              <span><?= e($it['label']) ?></span>
              <?php if (($it['badge'] ?? '') === 'sparkle'): ?>
                <i class="bi bi-stars text-danger" style="font-size:11px;"></i>
              <?php endif; ?>
            </a>
          <?php endforeach; ?>
        </div>
      </div>
    <?php endforeach; ?>
  </div>
</aside>
