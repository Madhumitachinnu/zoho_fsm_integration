<?php
// AJAX endpoint to create or update a Territory scoped by active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();

$id = (int) ($_POST['id'] ?? 0);
require_perm_ajax('territories', $id > 0 ? 'edit' : 'create');

$name = trim((string) ($_POST['name'] ?? ''));
if ($name === '') {
    json_response(false, 'Territory Name is required.', [], 422);
}

$desc    = trim((string) ($_POST['description'] ?? ''));
$street  = trim((string) ($_POST['street'] ?? ''));
$city    = trim((string) ($_POST['city'] ?? ''));
$state   = trim((string) ($_POST['state'] ?? ''));
$zip     = trim((string) ($_POST['zip'] ?? ''));
$country = trim((string) ($_POST['country'] ?? ''));
$cities  = trim((string) ($_POST['auto_assign_cities'] ?? ''));
$actorId = (int) current_user()['user_id'];
$orgId   = active_org_id();

$chk = org_query('SELECT territory_id FROM territories WHERE org_id = :org_id AND name = :name AND territory_id != :tid LIMIT 1', [
    ':name' => $name, ':tid' => $id,
])->fetch();
if ($chk) {
    json_response(false, 'A territory with this name already exists.', [], 422);
}

if ($id > 0) {
    org_query(
        'UPDATE territories SET name=:name, description=:descr, street=:street, city=:city, state=:state, zip=:zip, country=:country, auto_assign_cities=:cities, modified_by=:mb, modified_at=NOW()
         WHERE territory_id=:tid AND org_id=:org_id',
        [':name' => $name, ':descr' => $desc, ':street' => $street, ':city' => $city, ':state' => $state, ':zip' => $zip, ':country' => $country, ':cities' => $cities, ':mb' => $actorId, ':tid' => $id]
    );
    json_response(true, 'Territory updated successfully.', ['id' => $id]);
} else {
    $stmt = db()->prepare(
        'INSERT INTO territories (org_id, name, description, street, city, state, zip, country, auto_assign_cities, is_active, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, NOW())'
    );
    $stmt->execute([$orgId, $name, $desc, $street, $city, $state, $zip, $country, $cities, $actorId]);
    json_response(true, 'Territory created successfully.', ['id' => (int) db()->lastInsertId()]);
}
