<?php
// Server-side Zoho FSM permission dependency enforcement rules.

declare(strict_types=1);

/**
 * Enforces all Zoho FSM permission dependency rules on a matrix:
 * $matrix[$module_key][$scope][$action_key] = bool
 */
function enforce_profile_dependencies(array $matrix): array
{
    $hasAny = function (string $mod) use (&$matrix): bool {
        foreach ($matrix[$mod] ?? [] as $acts) {
            foreach ($acts as $ok) {
                if ($ok) return true;
            }
        }
        return false;
    };

    $isAllowed = function (string $mod, string $act) use (&$matrix): bool {
        foreach (['all', 'own', 'none'] as $sc) {
            if (!empty($matrix[$mod][$sc][$act])) return true;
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
            // Ensure at least one scope has view = true
            $hasAll = false;
            foreach ($matrix[$mod]['all'] ?? [] as $v) { if ($v) $hasAll = true; }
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
