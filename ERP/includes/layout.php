<?php
// Reusable shell wrapper helpers that coordinate header, sidebar, setup nav, and footer.

declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

function render_app_start(array $opts = []): void
{
    $GLOBALS['PAGE_OPTS'] = array_merge([
        'title'         => 'Zoho FSM',
        'parent_crumb'  => 'Home',
        'current_crumb' => 'Dashboard',
        'active_nav'    => 'dashboard',
        'is_setup'      => false,
        'setup_active'  => '',
        'back_url'      => '',
        'back_label'    => 'Setup Home',
        'extra_styles'  => [],
    ], $opts);

    require __DIR__ . '/header.php';
    if (empty($GLOBALS['PAGE_OPTS']['is_setup'])) {
        require __DIR__ . '/sidebar.php';
    }
    echo '<div class="fsm-main-wrap">';
    require __DIR__ . '/topbar.php';
    if (!empty($GLOBALS['PAGE_OPTS']['is_setup']) && empty($GLOBALS['PAGE_OPTS']['is_setup_home'])) {
        echo '<div class="fsm-setup-shell">';
        require __DIR__ . '/setup_nav.php';
        echo '<main class="flex-grow-1 p-3 p-md-4" style="min-width:0;">';
        echo '<div class="d-lg-none mb-3"><button type="button" class="btn fsm-btn-secondary btn-sm w-100 justify-content-between" id="fsmMobileSetupToggle"><span><i class="bi bi-list me-2"></i>Setup Menu</span><i class="bi bi-chevron-down"></i></button></div>';
    } else {
        echo '<main class="flex-grow-1" style="min-width:0;">';
    }
}

function render_app_end(array $extraScripts = []): void
{
    $GLOBALS['PAGE_EXTRA_SCRIPTS'] = $extraScripts;
    echo '</main>';
    if (!empty($GLOBALS['PAGE_OPTS']['is_setup']) && empty($GLOBALS['PAGE_OPTS']['is_setup_home'])) {
        echo '</div>';
    }
    echo '</div>';
    require __DIR__ . '/footer.php';
}
