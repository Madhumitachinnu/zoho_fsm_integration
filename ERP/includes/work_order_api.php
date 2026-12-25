<?php
// Public Work Order integration API for teammate modules (Requests, Estimates, Service Appointments, Scheduled Maintenances).

declare(strict_types=1);

require_once __DIR__ . '/../../DB/config.php';
require_once __DIR__ . '/lookup_adapters.php';

function wo_compute_pricing(
    int $orgId,
    ?int $priceBookId,
    array $lines,
    string $discountType,
    float $discountValue,
    ?int $taxRateId,
    float $adjustment
): array {
    $catalog = [];
    foreach (lookup_services_parts($orgId) as $it) {
        $catalog[(int) $it['item_id']] = $it;
    }

    $taxPct = 0.0;
    if ($taxRateId) {
        foreach (lookup_tax_rates($orgId) as $tr) {
            if ((int) $tr['tax_rate_id'] === $taxRateId) {
                $taxPct = (float) $tr['tax_percentage'];
                break;
            }
        }
    }

    $normalizedLines = [];
    $subTotal = 0.0;
    foreach ($lines as $ln) {
        $itemId = !empty($ln['item_id']) ? (int) $ln['item_id'] : null;
        $lineType = (($ln['line_type'] ?? 'Service') === 'Parts') ? 'Parts' : 'Service';
        $qty = max(0.01, (float) ($ln['qty'] ?? 1));
        $unitPrice = (float) ($ln['unit_price'] ?? 0);
        $name = trim((string) ($ln['item_name'] ?? ''));
        $unit = trim((string) ($ln['unit'] ?? 'Unit')) ?: 'Unit';
        $desc = trim((string) ($ln['description'] ?? ''));

        if ($itemId && isset($catalog[$itemId])) {
            if ($name === '') {
                $name = $catalog[$itemId]['name'];
            }
            $lineType = $catalog[$itemId]['type'] === 'Parts' ? 'Parts' : 'Service';
            $unit = $catalog[$itemId]['unit'] ?: $unit;
            if (empty($ln['keep_price'])) { // a converted estimate keeps the price that was quoted
                $pbPrice = $priceBookId ? lookup_price_book_item_price($orgId, $priceBookId, $itemId) : null;
                $unitPrice = $pbPrice !== null ? $pbPrice : (float) $catalog[$itemId]['unit_price'];
            }
        }
        if ($name === '') {
            continue;
        }
        $lineTotal = round($qty * $unitPrice, 2);
        $subTotal += $lineTotal;
        $normalizedLines[] = [
            'line_type' => $lineType,
            'item_id' => $itemId,
            'item_name' => $name,
            'description' => $desc,
            'unit' => $unit,
            'qty' => $qty,
            'unit_price' => round($unitPrice, 2),
            'line_total' => $lineTotal,
        ];
    }

    $subTotal = round($subTotal, 2);
    $discountType = ($discountType === 'flat') ? 'flat' : 'percent';
    $discountVal = max(0.0, $discountValue);
    $discountAmt = $discountType === 'percent'
        ? round($subTotal * min(100.0, $discountVal) / 100.0, 2)
        : round(min($subTotal, $discountVal), 2);
    $taxable = max(0.0, $subTotal - $discountAmt);
    $taxTotal = round($taxable * $taxPct / 100.0, 2);
    $grandTotal = round($taxable + $taxTotal + $adjustment, 2);

    return [
        'lines' => $normalizedLines,
        'sub_total' => $subTotal,
        'discount_amount' => $discountAmt,
        'tax_total' => $taxTotal,
        'grand_total' => $grandTotal,
    ];
}

/**
 * Creates a Work Order from a Request, Estimate, or Scheduled Maintenance template.
 */
function create_work_order_from(int $orgId, string $sourceType, int $sourceId, array $data): int
{
    $pdo = db();
    $ownTx = !$pdo->inTransaction();
    if ($ownTx) {
        $pdo->beginTransaction();
    }

    try {
        $actor = current_user();
        $actorId = (int) ($actor['user_id'] ?? 1);
        $actorName = (string) ($actor['full_name'] ?? 'System');

        $seq = (int) $pdo->prepare('SELECT COALESCE(MAX(wo_seq), 0) + 1 FROM work_orders WHERE org_id = ?')
            ->execute([$orgId]) ? 0 : 0;
        $seqStmt = $pdo->prepare('SELECT COALESCE(MAX(wo_seq), 0) + 1 FROM work_orders WHERE org_id = ? FOR UPDATE');
        $seqStmt->execute([$orgId]);
        $seq = (int) $seqStmt->fetchColumn();
        $woNo = 'WO-' . $seq;

        $priceBookId = !empty($data['price_book_id']) ? (int) $data['price_book_id'] : null;
        $taxRateId   = !empty($data['tax_rate_id']) ? (int) $data['tax_rate_id'] : null;
        $pricing = wo_compute_pricing(
            $orgId,
            $priceBookId,
            is_array($data['lines'] ?? null) ? $data['lines'] : [],
            (string) ($data['discount_type'] ?? 'percent'),
            (float) ($data['discount_value'] ?? 0),
            $taxRateId,
            (float) ($data['adjustment'] ?? 0)
        );

        $srcReqId = ($sourceType === 'request' && $sourceId > 0) ? $sourceId : null;
        $srcEstId = ($sourceType === 'estimate' && $sourceId > 0) ? $sourceId : null;

        $ins = $pdo->prepare(
            'INSERT INTO work_orders
             (org_id, wo_seq, work_order_no, summary, type, priority, status, due_date, company_id, contact_id,
              email, phone, mobile, asset_id, service_address, billing_address, service_address_id, billing_address_id, territory_id,
              preferred_date_1, preferred_date_2, preferred_time, preference_note, description,
              price_book_id, tax_rate_id, discount_type, discount_value, adjustment,
              sub_total, tax_total, grand_total, source_request_id, source_estimate_id, owner_id, created_by, created_time)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())'
        );
        $ins->execute([
            $orgId,
            $seq,
            $woNo,
            trim((string) ($data['summary'] ?? 'Work Order')) ?: 'Work Order',
            (string) ($data['type'] ?? 'Service'),
            !empty($data['priority']) ? (string) $data['priority'] : null,
            'New',
            !empty($data['due_date']) ? $data['due_date'] : null,
            !empty($data['company_id']) ? (int) $data['company_id'] : null,
            !empty($data['contact_id']) ? (int) $data['contact_id'] : null,
            $data['email'] ?? null,
            $data['phone'] ?? null,
            $data['mobile'] ?? null,
            !empty($data['asset_id']) ? (int) $data['asset_id'] : null,
            $data['service_address'] ?? null,
            $data['billing_address'] ?? null,
            !empty($data['service_address_id']) ? (int) $data['service_address_id'] : null,
            !empty($data['billing_address_id']) ? (int) $data['billing_address_id'] : null,
            !empty($data['territory_id']) ? (int) $data['territory_id'] : null,
            !empty($data['preferred_date_1']) ? $data['preferred_date_1'] : null,
            !empty($data['preferred_date_2']) ? $data['preferred_date_2'] : null,
            $data['preferred_time'] ?? null,
            $data['preference_note'] ?? null,
            $data['description'] ?? null,
            $priceBookId,
            $taxRateId,
            (string) ($data['discount_type'] ?? 'percent'),
            (float) ($data['discount_value'] ?? 0),
            (float) ($data['adjustment'] ?? 0),
            $pricing['sub_total'],
            $pricing['tax_total'],
            $pricing['grand_total'],
            $srcReqId,
            $srcEstId,
            !empty($data['owner_id']) ? (int) $data['owner_id'] : $actorId,
            $actorId,
        ]);
        $woId = (int) $pdo->lastInsertId();

        $insLine = $pdo->prepare(
            'INSERT INTO work_order_lines (org_id, work_order_id, line_type, item_id, item_name, description, unit, qty, unit_price, line_total)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        foreach ($pricing['lines'] as $l) {
            $insLine->execute([$orgId, $woId, $l['line_type'], $l['item_id'], $l['item_name'], $l['description'], $l['unit'], $l['qty'], $l['unit_price'], $l['line_total']]);
        }

        $srcLabel = $sourceType !== '' ? " (from {$sourceType} #{$sourceId})" : '';
        $pdo->prepare(
            'INSERT INTO work_order_timeline (org_id, work_order_id, event_type, description, actor_id, actor_name, created_by, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, NOW())'
        )->execute([$orgId, $woId, 'created', "Work Order {$woNo} created{$srcLabel}", $actorId, $actorName, $actorId]);

        if ($ownTx) {
            $pdo->commit();
        }
        return $woId;
    } catch (Throwable $e) {
        if ($ownTx && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

/**
 * Updates a Work Order's status and appends an audit timeline entry.
 */
function mark_work_order_status(int $orgId, int $workOrderId, string $status, string $reason = ''): bool
{
    $allowed = ['New', 'Scheduled Appointment', 'In Progress', 'Completed', 'Closed', 'Cannot Complete', 'Cancelled', 'Terminated'];
    if (!in_array($status, $allowed, true)) {
        throw new InvalidArgumentException('Invalid Work Order status: ' . $status);
    }

    $pdo = db();
    $st = $pdo->prepare('SELECT status FROM work_orders WHERE org_id = ? AND work_order_id = ? LIMIT 1');
    $st->execute([$orgId, $workOrderId]);
    $prev = $st->fetchColumn();
    if ($prev === false) {
        return false;
    }

    $upd = $pdo->prepare('UPDATE work_orders SET status = ?, termination_reason = ?, modified_time = NOW() WHERE org_id = ? AND work_order_id = ?');
    $upd->execute([$status, $reason !== '' ? $reason : null, $orgId, $workOrderId]);

    $actor = current_user();
    $desc = "Status changed from {$prev} to {$status}" . ($reason !== '' ? " (Reason: {$reason})" : '');
    $pdo->prepare(
        'INSERT INTO work_order_timeline (org_id, work_order_id, event_type, description, actor_id, actor_name, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NOW())'
    )->execute([$orgId, $workOrderId, 'status_changed', $desc, (int) $actor['user_id'], $actor['full_name'], (int) $actor['user_id']]);

    return true;
}
