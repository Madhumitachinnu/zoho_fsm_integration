<?php
// Profile permissions for the JSON-API style pages (Contacts, Assets, Requests, Estimates, Service Appointments,
// Dispatch Console, Price Books, Services and Parts). The Workforce module owns the permission model
// (profiles -> permission_definitions / profile_permissions); this reads the same tables so a Field Agent or a
// Dispatcher is limited the same way in these pages as in the Workforce pages. It does not load helpers.php.

declare(strict_types=1);

require_once __DIR__ . '/../../DB/config.php';

/** allowed[module][action] = true, for one profile of one org */
function perm_gate_map(int $orgId, int $profileId): array
{
    $st = db()->prepare(
        'SELECT pd.module_key, pd.action_key, MAX(COALESCE(pp.allowed, 0)) AS allowed
           FROM permission_definitions pd
           LEFT JOIN profile_permissions pp ON pp.permission_id = pd.permission_id AND pp.profile_id = ? AND pp.org_id = ?
          WHERE pd.org_id = ? AND (pd.scope <> \'none\' OR pd.ui_type = \'toggle\')
          GROUP BY pd.module_key, pd.action_key'
    );
    $st->execute([$profileId, $orgId, $orgId]);
    $map = [];
    foreach ($st->fetchAll() as $r) {
        $map[$r['module_key']][$r['action_key']] = (int) $r['allowed'] === 1;
    }
    return $map;
}

/** which permission(s) an API action of $module needs: [module, [any of these actions]] */
function perm_gate_need(string $module, string $action): ?array
{
    if ($action === 'me') {
        return null; // identity of the signed-in user, every page needs it to draw itself
    }
    $reads = ['list', 'get', 'books', 'book', 'items', 'item', 'request', 'price_books', 'contacts', 'assets', 'addresses',
        'parts', 'lookups', 'contact_data', 'resources', 'work_orders', 'work_order', 'appointments', 'import_history',
        'merge_search', 'territories', 'companies', 'download', 'view_save', 'view_delete'];
    if (in_array($action, $reads, true)) {
        return $module === 'dispatch_console' ? [$module, ['access']] : [$module, ['view']];
    }
    if ($module === 'dispatch_console') {
        return $action === 'dispatch' ? ['service_appointments', ['dispatch']] : [$module, ['access']];
    }
    if ($action === 'work_order_save') {
        return ['work_orders', ['create']];
    }
    if ($action === 'owner_change') {
        return [$module, ['change_owner']];
    }
    if ($action === 'convert') {
        return [$module, ['convert_to_work_order']];
    }
    if ($action === 'reschedule') {
        return [$module, ['reschedule', 'edit']];
    }
    if ($action === 'status') {
        return [$module, $module === 'service_appointments'
            ? ['edit', 'start_work', 'complete_work', 'cancel', 'terminate', 'dispatch'] : ['edit', 'cancel', 'terminate']];
    }
    if ($action === 'delete' || ($action !== 'note_delete' && $action !== 'file_delete' && substr($action, -7) === '_delete')) {
        return [$module, ['delete']];
    }
    return [$module, ['create', 'edit']]; // save, *_save, mass_update, merge, import*, notes, files, ...
}

/** stops with a 403 JSON answer when the acting user's profile may not do $action in $module */
function perm_gate(int $orgId, int $userId, string $module, string $action): void
{
    $need = perm_gate_need($module, $action);
    if ($need === null || $orgId <= 0) {
        return;
    }
    try {
        $profileId = (int) ($_SESSION['dev_view_profile_id'] ?? 0); // dev "view as profile" switcher
        if ($profileId <= 0) {
            $st = db()->prepare('SELECT profile_id FROM users WHERE org_id = ? AND user_id = ? LIMIT 1');
            $st->execute([$orgId, $userId]);
            $profileId = (int) ($st->fetchColumn() ?: 0);
        }
        if ($profileId <= 0) {
            return; // no workforce profile to judge by
        }
        $map = perm_gate_map($orgId, $profileId);
        if (!$map || !array_filter(array_map('array_filter', $map))) {
            return; // profile with no permission rows at all: same as the workforce pages, nothing to restrict by
        }
        foreach ($need[1] as $a) {
            if (!empty($map[$need[0]][$a])) {
                return;
            }
        }
    } catch (Throwable $e) {
        return; // permission tables unreadable: do not lock the page out
    }
    http_response_code(403);
    header('Content-Type: application/json');
    echo json_encode(['success' => false, 'message' => 'You do not have permission to perform this action.']);
    exit;
}
