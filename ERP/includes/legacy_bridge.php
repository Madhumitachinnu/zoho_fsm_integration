<?php
// Glue for the JSON-API style pages (Requests, Estimates, Service Appointments, Dispatch Console), which talk to MySQL
// through mysqli, so that they create and update Work Orders through the Work Orders module (PDO) instead of keeping
// their own work_orders table. See Documents/contracts/work_orders_contract.md.

declare(strict_types=1);

require_once __DIR__ . '/work_order_api.php';

// those pages release the session lock early, so they tell the shared helpers who is acting
function bridge_set_actor(int $orgId, int $userId): void
{
    $GLOBALS['FSM_ACTOR'] = ['org_id' => $orgId, 'user_id' => $userId];
}

// "street 1, street 2, city, state zip, country" of an `addresses` row, null when there is none
function bridge_address_text(?array $a): ?string
{
    if (!$a) {
        return null;
    }
    $parts = [];
    foreach (['street_1', 'street_2', 'city'] as $k) {
        if (trim((string) ($a[$k] ?? '')) !== '') {
            $parts[] = trim((string) $a[$k]);
        }
    }
    $stateZip = trim(trim((string) ($a['state'] ?? '')) . ' ' . trim((string) ($a['zip_code'] ?? '')));
    if ($stateZip !== '') {
        $parts[] = $stateZip;
    }
    if (trim((string) ($a['country'] ?? '')) !== '') {
        $parts[] = trim((string) $a['country']);
    }
    return $parts ? implode(', ', $parts) : null;
}

/**
 * Creates the Work Order for a converted Request or Estimate.
 * $src is the request / estimate row, $svc and $bill the service and billing `addresses` rows (or null),
 * $lines the Work Order Lines (see wo_compute_pricing), $extra overrides or adds fields of the contract.
 */
function bridge_create_work_order(int $orgId, int $userId, string $sourceType, int $sourceId, array $src, ?array $svc, ?array $bill, array $lines = [], array $extra = []): int
{
    bridge_set_actor($orgId, $userId);
    $data = [
        'summary'          => mb_substr((string) $src['summary'], 0, 500),
        'type'             => 'Service',
        'priority'         => $src['priority'] ?? null,
        'due_date'         => $src['due_date'] ?? null,
        'company_id'       => $src['company_id'] ?? null,
        'contact_id'       => $src['contact_id'] ?? null,
        'email'            => $src['email'] ?? null,
        'phone'            => $src['phone'] ?? null,
        'mobile'           => $src['mobile'] ?? null,
        'asset_id'         => $src['asset_id'] ?? null,
        'service_address'    => bridge_address_text($svc),
        'billing_address'    => bridge_address_text($bill),
        'service_address_id' => $src['service_address_id'] ?? null,
        'billing_address_id' => $src['billing_address_id'] ?? null,
        'territory_id'     => $svc['territory_id'] ?? null, // the territory of the service address (Workforce > Territories)
        'preferred_date_1' => $src['preferred_date_1'] ?? null,
        'preferred_date_2' => $src['preferred_date_2'] ?? null,
        'preferred_time'   => $src['preferred_time'] ?? null,
        'preference_note'  => $src['preference_note'] ?? null,
        'price_book_id'    => $src['price_book_id'] ?? null,
        'lines'            => $lines,
    ];
    return create_work_order_from($orgId, $sourceType, $sourceId, array_merge($data, $extra));
}

// moves a Work Order to a new status (with its timeline entry) through the Work Orders module
function bridge_wo_status(int $orgId, int $workOrderId, string $status, string $reason = ''): void
{
    mark_work_order_status($orgId, $workOrderId, $status, $reason);
}
