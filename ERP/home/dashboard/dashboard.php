<?php
// Home > Dashboard controller rendering greeting, KPIs, and empty-state widgets.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';
require_once __DIR__ . '/../../includes/partials/empty_state.php';

$user = current_user();

$kpis = [
    ['title' => 'Total Work Orders', 'icon' => 'bi-file-earmark-text'],
    ['title' => 'Completed Work Orders', 'icon' => 'bi-file-earmark-check'],
    ['title' => 'Total Service Appointments', 'icon' => 'bi-calendar2'],
    ['title' => 'Completed Service Appointments', 'icon' => 'bi-calendar2-check'],
];

$widgets = [
    ['title' => 'New Requests', 'icon' => 'bi-chat-square-dots', 'theme' => 'dash-theme-indigo'],
    ['title' => 'New Work Orders', 'icon' => 'bi-file-earmark-text', 'theme' => 'dash-theme-sky'],
    ['title' => 'Approved Estimates', 'icon' => 'bi-calculator', 'theme' => 'dash-theme-green'],
    ['title' => 'Estimates Waiting for Approval', 'icon' => 'bi-calculator', 'theme' => 'dash-theme-green'],
];

render_app_start([
    'title'         => 'Home - Dashboard | Zoho FSM',
    'parent_crumb'  => 'Home',
    'current_crumb' => 'Dashboard',
    'active_nav'    => 'dashboard',
    'extra_styles'  => [module_asset_url('home/dashboard/dashboard.css')],
]);

require __DIR__ . '/dashboard.html';

render_app_end([module_asset_url('home/dashboard/dashboard.js')]);

