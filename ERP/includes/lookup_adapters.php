<?php
// Lookup adapters for teammate-owned modules, falling back to temporary DB/stubs tables when real tables are absent.

declare(strict_types=1);

function adapter_table_exists(string $tableName): bool
{
    static $cache = [];
    if (isset($cache[$tableName])) {
        return $cache[$tableName];
    }
    try {
        $stmt = db()->prepare(
            'SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ? LIMIT 1'
        );
        $stmt->execute([$tableName]);
        $cache[$tableName] = (bool) $stmt->fetchColumn();
    } catch (Throwable $e) {
        $cache[$tableName] = false;
    }
    return $cache[$tableName];
}

function lookup_contacts(int $orgId, array $filters = []): array
{
    $table = adapter_table_exists('contacts') ? 'contacts' : (adapter_table_exists('stub_contacts') ? 'stub_contacts' : '');
    if ($table === '') {
        return [];
    }
    $sql = "SELECT contact_id, company_id, full_name, email, phone, mobile FROM {$table} WHERE org_id = :org_id" . ($table === 'contacts' ? ' AND deleted_at IS NULL' : '');
    $params = [':org_id' => $orgId];
    if (!empty($filters['company_id'])) {
        $sql .= ' AND company_id = :cid';
        $params[':cid'] = (int) $filters['company_id'];
    }
    if (!empty($filters['search'])) {
        $sql .= ' AND (full_name LIKE :s1 OR email LIKE :s2)';
        $like = '%' . $filters['search'] . '%';
        $params[':s1'] = $like;
        $params[':s2'] = $like;
    }
    $sql .= ' ORDER BY full_name ASC LIMIT 200';
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st->fetchAll();
}

function lookup_assets(int $orgId, array $filters = []): array
{
    $table = adapter_table_exists('assets') ? 'assets' : (adapter_table_exists('stub_assets') ? 'stub_assets' : '');
    if ($table === '') {
        return [];
    }
    $sql = "SELECT asset_id, company_id, contact_id, name, asset_number FROM {$table} WHERE org_id = :org_id" . ($table === 'assets' ? ' AND deleted_at IS NULL' : '');
    $params = [':org_id' => $orgId];
    if (!empty($filters['company_id'])) {
        $sql .= ' AND company_id = :cid';
        $params[':cid'] = (int) $filters['company_id'];
    }
    if (!empty($filters['contact_id'])) {
        $sql .= ' AND contact_id = :ctid';
        $params[':ctid'] = (int) $filters['contact_id'];
    }
    $sql .= ' ORDER BY name ASC LIMIT 200';
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st->fetchAll();
}

function lookup_services_parts(int $orgId, string $type = ''): array
{
    $table = adapter_table_exists('catalog_items') ? 'catalog_items' : (adapter_table_exists('stub_catalog_items') ? 'stub_catalog_items' : '');
    if ($table === '') {
        return [];
    }
    // the Services and Parts module calls parts 'Goods'; the Work Order contract calls them 'Parts'
    $sql = "SELECT item_id, CASE WHEN type = 'Goods' THEN 'Parts' ELSE type END AS type, name, description, unit, unit_price, sku FROM {$table} WHERE org_id = :org_id";
    $params = [':org_id' => $orgId];
    if ($type !== '') {
        $sql .= ' AND type = :tp';
        $params[':tp'] = ($type === 'Parts' && $table === 'catalog_items') ? 'Goods' : $type;
    }
    $sql .= ' ORDER BY name ASC LIMIT 300';
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st->fetchAll();
}

function lookup_price_books(int $orgId): array
{
    $table = adapter_table_exists('price_books') ? 'price_books' : (adapter_table_exists('stub_price_books') ? 'stub_price_books' : '');
    if ($table === '') {
        return [];
    }
    $st = db()->prepare("SELECT price_book_id, name, is_active FROM {$table} WHERE org_id = ? AND is_active = 1 ORDER BY name ASC");
    $st->execute([$orgId]);
    return $st->fetchAll();
}

function lookup_price_book_item_price(int $orgId, int $priceBookId, int $itemId): ?float
{
    if ($priceBookId <= 0 || $itemId <= 0) {
        return null;
    }
    if (adapter_table_exists('price_book_items') && adapter_table_exists('price_books')) {
        $st = db()->prepare(
            'SELECT pbi.custom_rate FROM price_book_items pbi
             INNER JOIN price_books pb ON pb.price_book_id = pbi.price_book_id
             WHERE pb.org_id = ? AND pbi.price_book_id = ? AND pbi.item_id = ? LIMIT 1'
        );
        $st->execute([$orgId, $priceBookId, $itemId]);
        $val = $st->fetchColumn();
        return $val !== false ? (float) $val : null;
    }
    if (adapter_table_exists('stub_price_book_items')) {
        $st = db()->prepare('SELECT custom_rate FROM stub_price_book_items WHERE org_id = ? AND price_book_id = ? AND item_id = ? LIMIT 1');
        $st->execute([$orgId, $priceBookId, $itemId]);
        $val = $st->fetchColumn();
        return $val !== false ? (float) $val : null;
    }
    return null;
}

function lookup_tax_rates(int $orgId): array
{
    $table = adapter_table_exists('tax_rate') ? 'tax_rate' : (adapter_table_exists('stub_tax_rates') ? 'stub_tax_rates' : '');
    if ($table === '') {
        return [];
    }
    $st = db()->prepare("SELECT tax_rate_id, tax_name, tax_percentage FROM {$table} WHERE org_id = ? ORDER BY tax_name ASC");
    $st->execute([$orgId]);
    return $st->fetchAll();
}

function lookup_appointments(int $orgId, array $filters = []): array
{
    $table = adapter_table_exists('service_appointments') ? 'service_appointments' : (adapter_table_exists('stub_service_appointments') ? 'stub_service_appointments' : '');
    if ($table === '') {
        return [];
    }
    $noCol = $table === 'service_appointments' ? 'appointment_number AS appointment_no' : 'appointment_no';
    $sql = "SELECT appointment_id, work_order_id, company_id, contact_id, assigned_to, {$noCol}, summary, status, scheduled_start, scheduled_end
            FROM {$table} WHERE org_id = :org_id" . ($table === 'service_appointments' ? ' AND deleted_at IS NULL' : '');
    $params = [':org_id' => $orgId];
    if (!empty($filters['work_order_id'])) {
        $sql .= ' AND work_order_id = :woid';
        $params[':woid'] = (int) $filters['work_order_id'];
    }
    if (!empty($filters['company_id'])) {
        $sql .= ' AND company_id = :cid';
        $params[':cid'] = (int) $filters['company_id'];
    }
    if (!empty($filters['assigned_to'])) {
        $sql .= ' AND assigned_to = :uid';
        $params[':uid'] = (int) $filters['assigned_to'];
    }
    $sql .= ' ORDER BY appointment_id DESC LIMIT 200';
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st->fetchAll();
}

function lookup_requests(int $orgId, array $filters = []): array
{
    $table = adapter_table_exists('requests') ? 'requests' : (adapter_table_exists('stub_requests') ? 'stub_requests' : '');
    if ($table === '') {
        return [];
    }
    $noCol = $table === 'requests' ? 'request_number AS request_no' : 'request_no';
    $sql = "SELECT request_id, company_id, contact_id, {$noCol}, summary, status, created_at FROM {$table} WHERE org_id = :org_id" . ($table === 'requests' ? ' AND deleted_at IS NULL' : '');
    $params = [':org_id' => $orgId];
    if (!empty($filters['company_id'])) {
        $sql .= ' AND company_id = :cid';
        $params[':cid'] = (int) $filters['company_id'];
    }
    $sql .= ' ORDER BY request_id DESC LIMIT 100';
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st->fetchAll();
}

function lookup_estimates(int $orgId, array $filters = []): array
{
    $table = adapter_table_exists('estimates') ? 'estimates' : (adapter_table_exists('stub_estimates') ? 'stub_estimates' : '');
    if ($table === '') {
        return [];
    }
    $noCol = $table === 'estimates' ? 'estimate_number AS estimate_no' : 'estimate_no';
    $sql = "SELECT estimate_id, company_id, contact_id, {$noCol}, summary, status, grand_total, created_at FROM {$table} WHERE org_id = :org_id" . ($table === 'estimates' ? ' AND deleted_at IS NULL' : '');
    $params = [':org_id' => $orgId];
    if (!empty($filters['company_id'])) {
        $sql .= ' AND company_id = :cid';
        $params[':cid'] = (int) $filters['company_id'];
    }
    $sql .= ' ORDER BY estimate_id DESC LIMIT 100';
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st->fetchAll();
}

function lookup_invoices(int $orgId, array $filters = []): array
{
    $table = adapter_table_exists('invoices') ? 'invoices' : (adapter_table_exists('stub_invoices') ? 'stub_invoices' : '');
    if ($table === '') {
        return [];
    }
    $sql = "SELECT invoice_id, work_order_id, company_id, invoice_no, status, grand_total, created_at FROM {$table} WHERE org_id = :org_id";
    $params = [':org_id' => $orgId];
    if (!empty($filters['company_id'])) {
        $sql .= ' AND company_id = :cid';
        $params[':cid'] = (int) $filters['company_id'];
    }
    if (!empty($filters['work_order_id'])) {
        $sql .= ' AND work_order_id = :woid';
        $params[':woid'] = (int) $filters['work_order_id'];
    }
    $sql .= ' ORDER BY invoice_id DESC LIMIT 100';
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st->fetchAll();
}

function lookup_related_counts(int $orgId, string $entityType, int $entityId): array
{
    $counts = [
        'contacts' => 0,
        'assets' => 0,
        'requests' => 0,
        'estimates' => 0,
        'work_orders' => 0,
        'service_appointments' => 0,
        'invoices' => 0,
        'service_reports' => 0,
    ];
    if ($entityType === 'company') {
        $counts['contacts'] = count(lookup_contacts($orgId, ['company_id' => $entityId]));
        $counts['assets'] = count(lookup_assets($orgId, ['company_id' => $entityId]));
        $counts['requests'] = count(lookup_requests($orgId, ['company_id' => $entityId]));
        $counts['estimates'] = count(lookup_estimates($orgId, ['company_id' => $entityId]));
        $counts['service_appointments'] = count(lookup_appointments($orgId, ['company_id' => $entityId]));
        $counts['invoices'] = count(lookup_invoices($orgId, ['company_id' => $entityId]));
        if (adapter_table_exists('work_orders')) {
            $st = db()->prepare('SELECT COUNT(*) FROM work_orders WHERE org_id = ? AND company_id = ?');
            $st->execute([$orgId, $entityId]);
            $counts['work_orders'] = (int) $st->fetchColumn();
        }
    } elseif ($entityType === 'work_order') {
        $counts['service_appointments'] = count(lookup_appointments($orgId, ['work_order_id' => $entityId]));
        $counts['invoices'] = count(lookup_invoices($orgId, ['work_order_id' => $entityId]));
        if (adapter_table_exists('service_reports')) {
            $st = db()->prepare('SELECT COUNT(*) FROM service_reports WHERE org_id = ? AND work_order_id = ?');
            $st->execute([$orgId, $entityId]);
            $counts['service_reports'] = (int) $st->fetchColumn();
        }
    }
    return $counts;
}
