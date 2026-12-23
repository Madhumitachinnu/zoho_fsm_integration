<?php
// Setup > Security Control > Profiles controller, dependency rules, and JSON action endpoints.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

/**
 * Enforces all Zoho FSM permission dependency rules on a matrix:
 * $matrix[$module_key][$scope][$action_key] = bool
 */
function enforce_profile_dependencies(array $matrix): array
{
    $hasAny = function (string $mod) use (&$matrix): bool {
        foreach ($matrix[$mod] ?? [] as $acts) {
            foreach ($acts as $ok) {
                if ($ok) {
                    return true;
                }
            }
        }
        return false;
    };

    $isAllowed = function (string $mod, string $act) use (&$matrix): bool {
        foreach (['all', 'own', 'none'] as $sc) {
            if (!empty($matrix[$mod][$sc][$act])) {
                return true;
            }
        }
        return false;
    };

    $setOff = function (string $mod, string $act) use (&$matrix): void {
        foreach (['all', 'own', 'none'] as $sc) {
            if (isset($matrix[$mod][$sc][$act])) {
                $matrix[$mod][$sc][$act] = false;
            }
        }
    };

    $disableModule = function (string $mod) use (&$matrix): void {
        foreach ($matrix[$mod] ?? [] as $sc => $acts) {
            foreach ($acts as $ak => $_) {
                $matrix[$mod][$sc][$ak] = false;
            }
        }
    };

    // 1. View cannot be disabled for core modules
    $viewLockedModules = [
        'contacts', 'companies', 'work_orders', 'service_appointments',
        'service_reports', 'trips', 'time_sheets', 'services_and_parts',
        'crew', 'territories', 'skills', 'notes',
    ];
    foreach ($viewLockedModules as $mod) {
        if ($mod === 'notes') {
            $matrix['notes']['own']['view'] = true;
            if ($hasAny('notes')) {
                $matrix['notes']['all']['view'] = $matrix['notes']['all']['view'] ?? false;
            }
        } else {
            $hasAll = false;
            foreach ($matrix[$mod]['all'] ?? [] as $v) {
                if ($v) {
                    $hasAll = true;
                }
            }
            $sc = ($hasAll || empty($matrix[$mod]['own'])) ? 'all' : 'own';
            if (isset($matrix[$mod][$sc]['view'])) {
                $matrix[$mod][$sc]['view'] = true;
            }
        }
    }

    // 2. Estimates Create off -> Requests Convert to Estimate off
    if (!$isAllowed('estimates', 'create')) {
        $setOff('requests', 'convert_to_estimate');
    }

    // 3. Work Orders Create off -> Convert to Work Order (Requests, Estimates) & Dispatch Console off
    if (!$isAllowed('work_orders', 'create')) {
        $setOff('requests', 'convert_to_work_order');
        $setOff('estimates', 'convert_to_work_order');
        $disableModule('dispatch_console');
    }

    // 4. Service Appointments Create or Edit off -> Dispatch Console off
    if (!$isAllowed('service_appointments', 'create') || !$isAllowed('service_appointments', 'edit')) {
        $disableModule('dispatch_console');
    }

    // 5. Show Pricing off -> cascading restrictions
    if (!$isAllowed('show_pricing', 'access')) {
        $setOff('requests', 'create');
        $setOff('estimates', 'create');
        $setOff('services_and_parts', 'create');
        $setOff('estimates', 'send_estimate');
        $disableModule('invoices');
        $disableModule('reports');
        $disableModule('scheduled_maintenances');
        $disableModule('data_export');
        $disableModule('webforms');
    }

    // 6. User Management off -> Crew Create and Edit off
    if (!$hasAny('user_management')) {
        $setOff('crew', 'create');
        $setOff('crew', 'edit');
    }

    // 7. Work Orders Edit Line Items off -> Service Appointments Edit off
    if (!$isAllowed('work_orders', 'edit_line_items')) {
        $setOff('service_appointments', 'edit');
        $disableModule('dispatch_console');
    }

    // 8. Time Sheets Create <-> Service Appointments Start Work mutual dependency
    if (!$isAllowed('time_sheets', 'create') || !$isAllowed('service_appointments', 'start_work')) {
        $setOff('time_sheets', 'create');
        $setOff('service_appointments', 'start_work');
    }

    // 9. Time Sheets Edit <-> Service Appointments Complete Work mutual dependency
    if (!$isAllowed('time_sheets', 'edit') || !$isAllowed('service_appointments', 'complete_work')) {
        $setOff('time_sheets', 'edit');
        $setOff('service_appointments', 'complete_work');
    }

    return $matrix;
}

function profiles_handle_clone(): never
{
    require_post_csrf();
    require_perm_ajax('manage_profiles', 'create');

    $orgId    = active_org_id();
    $sourceId = (int) ($_POST['source_profile_id'] ?? 0);
    $name     = trim((string) ($_POST['name'] ?? ''));
    $desc     = trim((string) ($_POST['description'] ?? ''));

    if ($sourceId <= 0 || $name === '') {
        json_response(false, 'Profile to clone and Profile Name are required.', [], 422);
    }

    $src = org_query('SELECT * FROM profiles WHERE profile_id = :sid AND org_id = :org_id LIMIT 1', [':sid' => $sourceId])->fetch();
    if (!$src) {
        json_response(false, 'Source profile not found.', [], 404);
    }

    $dup = org_query('SELECT profile_id FROM profiles WHERE org_id = :org_id AND name = :name LIMIT 1', [':name' => $name])->fetch();
    if ($dup) {
        json_response(false, 'A profile with this name already exists.', [], 422);
    }

    $actorId = (int) current_user()['user_id'];
    ensure_field_permissions_for_org($orgId, $sourceId);

    $pdo = db();
    $pdo->beginTransaction();
    try {
        $ins = $pdo->prepare(
            'INSERT INTO profiles (org_id, name, description, is_system, territory_based, created_by, created_at)
             VALUES (?, ?, ?, 0, ?, ?, NOW())'
        );
        $ins->execute([$orgId, $name, $desc, (int) $src['territory_based'], $actorId]);
        $newId = (int) $pdo->lastInsertId();

        $copyPerm = $pdo->prepare(
            'INSERT INTO profile_permissions (org_id, profile_id, permission_id, allowed, created_by, created_at)
             SELECT org_id, ?, permission_id, allowed, ?, NOW()
             FROM profile_permissions
             WHERE profile_id = ? AND org_id = ?'
        );
        $copyPerm->execute([$newId, $actorId, $sourceId, $orgId]);

        $copyField = $pdo->prepare(
            'INSERT INTO field_permissions (org_id, profile_id, module, sub_tab, field, field_label, is_pii, is_required, access, created_by, created_at)
             SELECT org_id, ?, module, sub_tab, field, field_label, is_pii, is_required, access, ?, NOW()
             FROM field_permissions
             WHERE profile_id = ? AND org_id = ?'
        );
        $copyField->execute([$newId, $actorId, $sourceId, $orgId]);

        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_response(false, 'Failed to clone profile: ' . $e->getMessage(), [], 500);
    }

    json_response(true, 'Profile cloned successfully.', ['id' => $newId]);
}

function profiles_handle_save(): never
{
    require_post_csrf();
    require_perm_ajax('manage_profiles', 'edit');

    $orgId          = active_org_id();
    $profileId      = (int) ($_POST['profile_id'] ?? 0);
    $name           = trim((string) ($_POST['name'] ?? ''));
    $desc           = trim((string) ($_POST['description'] ?? ''));
    $territoryBased = !empty($_POST['territory_based']) ? 1 : 0;
    $permsJson      = (string) ($_POST['permissions_json'] ?? '{}');

    if ($profileId <= 0 || $name === '') {
        json_response(false, 'Profile ID and Profile Name are required.', [], 422);
    }

    $profile = org_query('SELECT * FROM profiles WHERE profile_id = :pid AND org_id = :org_id LIMIT 1', [':pid' => $profileId])->fetch();
    if (!$profile) {
        json_response(false, 'Profile not found.', [], 404);
    }
    if ((int) $profile['is_system'] === 1) {
        json_response(false, 'Built-in system profiles are read-only and cannot be modified.', [], 403);
    }

    $dup = org_query('SELECT profile_id FROM profiles WHERE org_id = :org_id AND name = :name AND profile_id != :pid LIMIT 1', [':name' => $name, ':pid' => $profileId])->fetch();
    if ($dup) {
        json_response(false, 'Another profile with this name already exists.', [], 422);
    }

    $submitted = json_decode($permsJson, true);
    if (!is_array($submitted)) {
        json_response(false, 'Invalid permission payload.', [], 422);
    }

    $defs = org_query('SELECT permission_id, module_key, action_key, scope FROM permission_definitions WHERE org_id = :org_id')->fetchAll();

    $matrix = [];
    $idLookup = [];
    foreach ($defs as $d) {
        $mk = $d['module_key'];
        $sc = $d['scope'];
        $ak = $d['action_key'];
        $idLookup[$mk][$sc][$ak] = (int) $d['permission_id'];
        $matrix[$mk][$sc][$ak] = !empty($submitted[$mk][$sc][$ak]);
    }

    $matrix = enforce_profile_dependencies($matrix);

    $actorId = (int) current_user()['user_id'];
    ensure_field_permissions_for_org($orgId, $profileId);

    $pdo = db();
    $pdo->beginTransaction();
    try {
        org_query(
            'UPDATE profiles SET name = :name, description = :descr, territory_based = :tb, modified_by = :mb, modified_at = NOW() WHERE profile_id = :pid AND org_id = :org_id',
            [':name' => $name, ':descr' => $desc, ':tb' => $territoryBased, ':mb' => $actorId, ':pid' => $profileId]
        );

        $upsert = $pdo->prepare(
            'INSERT INTO profile_permissions (org_id, profile_id, permission_id, allowed, created_by, created_at)
             VALUES (?, ?, ?, ?, ?, NOW())
             ON DUPLICATE KEY UPDATE allowed = VALUES(allowed)'
        );

        foreach ($matrix as $mk => $scopes) {
            foreach ($scopes as $sc => $actions) {
                foreach ($actions as $ak => $allowed) {
                    $permId = $idLookup[$mk][$sc][$ak] ?? 0;
                    if ($permId > 0) {
                        $upsert->execute([$orgId, $profileId, $permId, $allowed ? 1 : 0, $actorId]);
                    }
                }
            }
        }

        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_response(false, 'Failed to save profile: ' . $e->getMessage(), [], 500);
    }

    json_response(true, 'Profile permissions saved successfully.');
}

function profiles_handle_save_field_permissions(): never
{
    require_post_csrf();
    require_perm_ajax('manage_profiles', 'edit');

    $profileId   = (int) ($_POST['profile_id'] ?? 0);
    $updatesJson = (string) ($_POST['updates_json'] ?? '{}');
    $updates     = json_decode($updatesJson, true);

    $prof = org_query('SELECT is_system FROM profiles WHERE profile_id = :pid AND org_id = :org_id LIMIT 1', [':pid' => $profileId])->fetch();
    if (!$prof) {
        json_response(false, 'Profile not found.', [], 404);
    }
    if ((int) $prof['is_system'] === 1) {
        json_response(false, 'System-defined profiles cannot be modified.', [], 403);
    }
    if (!is_array($updates)) {
        json_response(false, 'Invalid payload.', [], 422);
    }

    $allowed = ['read_write', 'read_only', 'dont_show'];
    foreach ($updates as $fid => $acc) {
        if (in_array($acc, $allowed, true)) {
            if ($acc === 'dont_show') {
                $isReq = (int) org_query('SELECT is_required FROM field_permissions WHERE id = :fid AND profile_id = :pid AND org_id = :org_id LIMIT 1', [':fid' => (int) $fid, ':pid' => $profileId])->fetchColumn();
                if ($isReq === 1) {
                    json_response(false, 'Mandatory fields cannot be hidden.', [], 422);
                }
            }
            org_query(
                "UPDATE field_permissions SET access = :acc1 WHERE id = :fid AND profile_id = :pid AND org_id = :org_id AND NOT (is_required = 1 AND :acc2 = 'dont_show')",
                [':acc1' => $acc, ':fid' => (int) $fid, ':pid' => $profileId, ':acc2' => $acc]
            );
        }
    }

    json_response(true, 'Field-level permissions saved.');
}

function profiles_handle_switch_dev_org(): never
{
    require_post_csrf();

    $orgId = (int) ($_POST['org_id'] ?? 0);
    if ($orgId <= 0) {
        json_response(false, 'Invalid organization selected.', [], 422);
    }

    if (!FSM_STANDALONE && !empty($_SESSION['org_id']) && $orgId !== (int) $_SESSION['org_id']) {
        json_response(false, 'You can only work in your own organization.', [], 403);
    }

    $stmt = db()->prepare('SELECT org_id, name FROM organizations WHERE org_id = ? LIMIT 1');
    $stmt->execute([$orgId]);
    $org = $stmt->fetch();

    if (!$org) {
        json_response(false, 'Organization not found.', [], 404);
    }

    $_SESSION['dev_view_org_id'] = (int) $org['org_id'];
    unset($_SESSION['dev_view_profile_id']);

    json_response(true, 'Switched organization to ' . $org['name'], ['org' => $org]);
}

function profiles_handle_switch_dev_profile(): never
{
    require_post_csrf();

    $profileId = (int) ($_POST['profile_id'] ?? 0);
    if ($profileId <= 0) {
        json_response(false, 'Invalid profile selected.', [], 422);
    }

    $profile = org_query('SELECT profile_id, name FROM profiles WHERE profile_id = :pid AND org_id = :org_id LIMIT 1', [':pid' => $profileId])->fetch();
    if (!$profile) {
        json_response(false, 'Profile not found in current organization.', [], 404);
    }

    $_SESSION['dev_view_profile_id'] = (int) $profile['profile_id'];
    json_response(true, 'Switched preview profile to ' . $profile['name'], ['profile' => $profile]);
}

$action = trim((string) ($_REQUEST['action'] ?? ''));
if ($action !== '') {
    switch ($action) {
        case 'clone':
            profiles_handle_clone();
        case 'save':
            profiles_handle_save();
        case 'save_field_permissions':
            profiles_handle_save_field_permissions();
        case 'switch_dev_org':
            profiles_handle_switch_dev_org();
        case 'switch_dev_profile':
            profiles_handle_switch_dev_profile();
        default:
            json_response(false, 'Unknown action.', [], 400);
    }
}

render_app_start([
    'title'         => 'Profiles - Security Control | Zoho FSM',
    'is_setup'      => true,
    'setup_active'  => 'profiles',
    'parent_crumb'  => 'Security Control',
    'current_crumb' => 'Profiles',
    'extra_styles'  => [module_asset_url('setup/profiles/profiles.css')],
]);

if (!can_manage_profiles()) {
    render_access_denied_page('Only the Administrator profile can manage Profiles.');
}

$profiles = org_query('SELECT * FROM profiles WHERE org_id = :org_id ORDER BY is_system DESC, profile_id ASC')->fetchAll();

require __DIR__ . '/profiles.html';

render_app_end([module_asset_url('setup/profiles/profiles.js')]);

