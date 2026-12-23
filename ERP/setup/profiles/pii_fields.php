<?php
// Stretch: Setup > Security Control > PII Fields controller (Contacts).

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

render_app_start([
    'title'         => 'PII Fields - Security Control | Zoho FSM',
    'is_setup'      => true,
    'setup_active'  => 'pii_fields',
    'parent_crumb'  => 'Security Control',
    'current_crumb' => 'PII Fields',
    'extra_styles'  => [module_asset_url('setup/profiles/pii_fields.css')],
]);

if (!can_manage_profiles()) {
    render_access_denied_page('Only the Administrator profile can view PII Fields.');
}

$rows = org_query("SELECT * FROM pii_fields WHERE org_id = :org_id AND module = 'Contacts' ORDER BY id ASC")->fetchAll();

require __DIR__ . '/pii_fields.html';

render_app_end([module_asset_url('setup/profiles/pii_fields.js')]);
