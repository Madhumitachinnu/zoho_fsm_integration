<?php
// backend of Customers > Assets
session_start();
header("X-Content-Type-Options: nosniff");

function respond($data) {
  header("Content-Type: application/json");
  echo json_encode($data);
  exit;
}
function fail($message, $errors = null) {
  $out = ["success" => false, "message" => $message];
  if ($errors) $out["errors"] = $errors;
  respond($out);
}

if (empty($_SESSION["user_id"]) || empty($_SESSION["org_id"])) {
  respond(["success" => false, "signed_in" => false, "message" => "Session expired, please sign in again"]);
}
$uid = (int) ($_SESSION["org_id"] ?? 0);      // the organization (tenant): every row is filtered by it
$sid = (int) $_SESSION["user_id"];              // the signed-in account (signup)
$me = (int) ($_SESSION["fsm_user_id"] ?? 0);    // the workforce user acting inside the org (users.user_id)
session_write_close();

require "../../../DB/db.php";
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

// text fields: name => max length
$TEXTS = ["name" => 120, "asset_number" => 255, "giai" => 255, "description" => 2000];
$DATES = ["ordered_date", "installation_date", "purchased_date", "warranty_expiration"];

// run a prepared statement, every value is bound
function q($sql, $params = []) {
  global $conn;
  $st = $conn->prepare($sql);
  if ($params) $st->bind_param(str_repeat("s", count($params)), ...$params);
  $st->execute();
  $res = $st->get_result();
  return $res === false ? [] : $res->fetch_all(MYSQLI_ASSOC);
}
// uploaded files are saved inside ERP/Settings/Attachments, every file starts with this line so opening it by its URL shows nothing
$FILES_DIR = dirname(__DIR__, 2) . "/Settings/Attachments";
const FILE_GUARD = '<?php exit; __halt_compiler();';
$UNITS = ["", "Box", "Carton", "Dozen", "Each", "Hours", "Impressions", "Lb", "M", "Pack", "Pages", "Pieces", "Quantity", "Reams", "Sheet", "Spiral Binder", "Sq Ft"];
$SALUTATIONS = ["Mr.", "Mrs.", "Ms.", "Dr.", "Prof."];
function new_id() { global $conn; return (int) $conn->insert_id; }
function text($v) { return trim((string) ($v ?? "")); }
function blank_null($v) { return $v === "" ? null : $v; }

// "2026-12-19" -> same string when it is a real date, otherwise false
function valid_date($s) {
  if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $s, $m)) return false;
  return checkdate((int) $m[2], (int) $m[3], (int) $m[1]) ? $s : false;
}

// the columns every list / lookup row needs, names of the linked records included
$ROW_SQL = "SELECT a.asset_id, a.name, a.asset_number, a.item_id, a.parent_asset_id, a.contact_id, a.address_id, a.company_id, (SELECT name FROM companies WHERE company_id = a.company_id) AS company_name,
    a.giai, a.description, a.ordered_date, a.installation_date, a.purchased_date, a.warranty_expiration, a.created_at, a.modified_at,
    i.name AS item_name, TRIM(CONCAT_WS(' ', c.first_name, c.last_name)) AS contact_name, c.full_name AS contact_full_name, p.name AS parent_name,
    ad.address_name, ad.street_1, ad.street_2, ad.city, ad.state, ad.zip_code, ad.country
  FROM assets a
  LEFT JOIN catalog_items i ON i.item_id = a.item_id AND i.org_id = a.org_id
  LEFT JOIN contacts c ON c.contact_id = a.contact_id AND c.org_id = a.org_id AND c.deleted_at IS NULL
  LEFT JOIN assets p ON p.asset_id = a.parent_asset_id AND p.org_id = a.org_id AND p.deleted_at IS NULL
  LEFT JOIN addresses ad ON ad.address_id = a.address_id AND ad.org_id = a.org_id AND ad.deleted_at IS NULL";

function own_asset($id) {
  global $uid;
  $rows = q("SELECT * FROM assets WHERE asset_id = ? AND org_id = ? AND deleted_at IS NULL", [(int) $id, $uid]);
  if (!$rows) fail("Asset not found");
  return $rows[0];
}
function own_contact_exists($id) {
  global $uid;
  return (bool) q("SELECT 1 FROM contacts WHERE contact_id = ? AND org_id = ? AND deleted_at IS NULL", [(int) $id, $uid]);
}

// checks one asset (from the form or an import row); returns [clean values, errors]
function check_asset($in, $id = 0) {
  global $uid, $TEXTS, $DATES;
  $e = [];
  $v = [];
  foreach ($TEXTS as $f => $max) {
    $v[$f] = text($in[$f] ?? "");
    if (mb_strlen($v[$f]) > $max) $e[$f] = "Maximum $max are allowed";
  }
  if ($v["name"] === "") $e["name"] = "Asset Name is mandatory";

  foreach ($DATES as $f) {
    $v[$f] = text($in[$f] ?? "");
    if ($v[$f] !== "" && !valid_date($v[$f])) $e[$f] = "Enter a valid date";
  }

  $v["item_id"] = (int) ($in["item_id"] ?? 0);
  if (!$v["item_id"]) $e["item_id"] = "Service And Part is mandatory";
  elseif (!q("SELECT 1 FROM catalog_items WHERE item_id = ? AND org_id = ? AND type = 'Goods'", [$v["item_id"], $uid])) $e["item_id"] = "Choose a part from the list";

  $v["contact_id"] = (int) ($in["contact_id"] ?? 0);
  if (!$v["contact_id"]) $e["contact_id"] = "Contact is mandatory";
  elseif (!own_contact_exists($v["contact_id"])) $e["contact_id"] = "Choose a contact from the list";

  // the address has to be one of the chosen contact's addresses
  $v["address_id"] = (int) ($in["address_id"] ?? 0) ?: null;
  if ($v["address_id"] && empty($e["contact_id"]) &&
      !q("SELECT 1 FROM addresses WHERE address_id = ? AND contact_id = ? AND org_id = ? AND deleted_at IS NULL", [$v["address_id"], $v["contact_id"], $uid])) {
    $e["address_id"] = "Choose an address of the selected contact";
  }

  // a parent has to be another asset of this account, and not one of this asset's own children
  $v["parent_asset_id"] = (int) ($in["parent_asset_id"] ?? 0) ?: null;
  if ($v["parent_asset_id"]) {
    if ($id && $v["parent_asset_id"] === (int) $id) $e["parent_asset_id"] = "An asset cannot be its own parent";
    elseif (!q("SELECT 1 FROM assets WHERE asset_id = ? AND org_id = ? AND deleted_at IS NULL", [$v["parent_asset_id"], $uid])) $e["parent_asset_id"] = "Choose a parent asset from the list";
    elseif ($id) {
      // walk up from the chosen parent; meeting this asset means it would become its own ancestor
      $seen = [];
      $at = $v["parent_asset_id"];
      while ($at && !isset($seen[$at])) {
        if ($at === (int) $id) { $e["parent_asset_id"] = "A child asset cannot be chosen as the parent"; break; }
        $seen[$at] = true;
        $up = q("SELECT parent_asset_id FROM assets WHERE asset_id = ? AND org_id = ?", [$at, $uid]);
        $at = $up ? (int) $up[0]["parent_asset_id"] : 0;
      }
    }
  }
  return [$v, $e];
}

// tables from other SQL files (contact_activity.sql); until they are run the page works without them
function has_table($name) {
  static $known = [];
  if (!isset($known[$name])) $known[$name] = (bool) q("SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?", [$name]);
  return $known[$name];
}
// one line on the asset's Timeline tab
function log_event($asset_id, $message, $detail = null) {
  global $uid;
  q("INSERT INTO asset_timeline (org_id, asset_id, message, detail) VALUES (?, ?, ?, ?)", [$uid, $asset_id, mb_substr($message, 0, 1000), $detail]);
}
// one line on a contact's Timeline tab ("Asset Lobby AC added")
function log_contact($contact_id, $message) {
  global $uid;
  if (!$contact_id || !has_table("contact_timeline")) return;
  // the Contacts table has no org_id; its columns are contact_id, title and detail
  q("INSERT INTO contact_timeline (contact_id, title) VALUES (?, ?)", [$contact_id, mb_substr($message, 0, 255)]);
}
function shown($v) { return ($v === null || $v === "") ? "blank value" : $v; }
// "2026-12-19" -> "Dec 19, 2026"
function day_text($d) { return $d ? date("M d, Y", strtotime($d)) : ""; }
// an asset with the names of what it points to, used to describe what changed
function labelled($id) {
  global $uid, $ROW_SQL;
  $r = q("$ROW_SQL WHERE a.asset_id = ? AND a.org_id = ?", [(int) $id, $uid]);
  $a = q("SELECT * FROM assets WHERE asset_id = ? AND org_id = ?", [(int) $id, $uid]);
  return $a[0] + $r[0];
}
// files sent with a note or from the Attachments tab; returns how many were stored
function store_uploads($asset_id, $note_id) {
  global $uid, $FILES_DIR;
  if (empty($_FILES["files"])) return 0;
  if (!is_dir($FILES_DIR)) mkdir($FILES_DIR, 0775, true);
  $f = $_FILES["files"];
  $count = 0;
  foreach ($f["name"] as $i => $name) {
    if ($f["error"][$i] !== UPLOAD_ERR_OK) fail("Could not upload " . $name);
    if ($f["size"][$i] > 20 * 1024 * 1024) fail("File size should not exceed 20 MB");
    $stored = bin2hex(random_bytes(16));
    if (!is_uploaded_file($f["tmp_name"][$i]) || file_put_contents($FILES_DIR . "/" . $stored . ".php", FILE_GUARD . file_get_contents($f["tmp_name"][$i])) === false) fail("Could not upload " . $name);
    q("INSERT INTO asset_attachments (org_id, asset_id, note_id, file_name, stored_name, size) VALUES (?, ?, ?, ?, ?, ?)",
      [$uid, $asset_id, $note_id, mb_substr(basename($name), 0, 255), $stored, $f["size"][$i]]);
    $count++;
  }
  return $count;
}
function remove_files($rows) {
  global $FILES_DIR;
  foreach ($rows as $r) {
    $path = $FILES_DIR . "/" . $r["stored_name"] . ".php";
    if (is_file($path)) unlink($path);
  }
}
function describe($a) {
  return ["Asset Name" => $a["name"], "Description" => $a["description"], "Asset Number" => $a["asset_number"],
    "Service And Part" => $a["item_name"], "Parent Asset" => $a["parent_name"], "GIAI" => $a["giai"],
    "Ordered Date" => day_text($a["ordered_date"]), "Installation Date" => day_text($a["installation_date"]),
    "Purchased Date" => day_text($a["purchased_date"]), "Warranty Expiration" => day_text($a["warranty_expiration"]),
    "Contact" => $a["contact_name"], "Address" => $a["address_name"]];
}

function write_values($v) {
  return [$v["name"], blank_null($v["description"]), blank_null($v["asset_number"]), $v["item_id"], $v["parent_asset_id"],
    blank_null($v["giai"]), blank_null($v["ordered_date"]), blank_null($v["installation_date"]), blank_null($v["purchased_date"]),
    blank_null($v["warranty_expiration"]), $v["contact_id"], $v["address_id"]];
}

$action = $_GET["action"] ?? "";
require_once __DIR__ . "/../../includes/permission_gate.php";
perm_gate($uid, $me, "assets", $action);

// file download is the only GET that returns something other than json
if ($action === "download") {
  $rows = q("SELECT * FROM asset_attachments WHERE attachment_id = ? AND org_id = ?", [(int) ($_GET["id"] ?? 0), $uid]);
  $path = $rows ? $FILES_DIR . "/" . $rows[0]["stored_name"] . ".php" : "";
  if (!$rows || !is_file($path)) { http_response_code(404); exit("File not found"); }
  $data = substr(file_get_contents($path), strlen(FILE_GUARD));
  header("Content-Type: application/octet-stream");
  header("Content-Disposition: attachment; filename*=UTF-8''" . rawurlencode($rows[0]["file_name"]));
  header("Content-Length: " . strlen($data));
  echo $data;
  exit;
}

$writes = ["save", "delete", "import", "note_save", "note_delete", "contact_save", "part_save", "address_save",
  "mass_update", "owner_change", "file_upload", "file_delete", "view_save", "view_delete"];
if (in_array($action, $writes, true)) {
  // a custom header cannot be sent cross-site without a preflight, which blocks forged requests
  if ($_SERVER["REQUEST_METHOD"] !== "POST" || ($_SERVER["HTTP_X_REQUESTED_WITH"] ?? "") !== "XMLHttpRequest") fail("Invalid request");
}
$in = json_decode($_POST["data"] ?? "{}", true);
if (!is_array($in)) $in = [];

// a database made before this module existed: say what to run instead of a vague error
if ($action !== "me" && !(has_table("assets") && has_table("asset_notes") && has_table("asset_timeline") && has_table("asset_attachments") && has_table("asset_views"))) {
  fail("Assets are not set up yet, run ERP/customers/assets/assets.sql once");
}

try {
  switch ($action) {

  case "me":
    $u = q("SELECT s.full_name, s.email, (SELECT name FROM organizations WHERE org_id = s.org_id) AS business_name FROM signup s LEFT JOIN business b ON b.org_id = s.org_id WHERE s.signup_id = ?", [$sid]);
    if (!$u) fail("Account not found");
    respond(["success" => true, "user" => $u[0] + ["id" => $me]]);

  case "list":
    // every asset at once (capped), the page filters, sorts and pages them itself
    respond(["success" => true, "rows" => q("$ROW_SQL WHERE a.org_id = ? AND a.deleted_at IS NULL ORDER BY a.asset_id DESC LIMIT 5000", [$uid]), "views" => q("SELECT view_id, name, criteria, columns_json FROM asset_views WHERE org_id = ? ORDER BY name", [$uid])]);

  case "get":
    $a = own_asset($_GET["id"] ?? 0);
    $row = q("$ROW_SQL WHERE a.asset_id = ? AND a.org_id = ?", [$a["asset_id"], $uid])[0];
    $contact = q("SELECT full_name, email, mobile, phone FROM contacts WHERE contact_id = ? AND org_id = ? AND deleted_at IS NULL", [$a["contact_id"], $uid]);
    respond(["success" => true, "asset" => $a + $row, "contact" => $contact ? $contact[0] : null,
      "children" => q("$ROW_SQL WHERE a.parent_asset_id = ? AND a.org_id = ? AND a.deleted_at IS NULL ORDER BY a.asset_id DESC", [$a["asset_id"], $uid]),
      "notes" => q("SELECT note_id, title, body, created_at, modified_at FROM asset_notes WHERE asset_id = ? AND org_id = ? ORDER BY note_id DESC", [$a["asset_id"], $uid]),
      "files" => q("SELECT attachment_id, note_id, file_name, size, created_at FROM asset_attachments WHERE asset_id = ? AND org_id = ? ORDER BY attachment_id DESC", [$a["asset_id"], $uid]),
      "addresses" => q("SELECT * FROM addresses WHERE contact_id = ? AND org_id = ? AND deleted_at IS NULL ORDER BY address_id", [$a["contact_id"], $uid]),
      "timeline" => q("SELECT message, detail, created_at FROM asset_timeline WHERE asset_id = ? AND org_id = ? ORDER BY event_id DESC", [$a["asset_id"], $uid])]);

  case "parts":
    respond(["success" => true, "rows" => q("SELECT item_id, name, type, unit, unit_price, sku FROM catalog_items WHERE org_id = ? AND type = 'Goods' ORDER BY name LIMIT 5000", [$uid])]);   // Zoho lists parts only, not services

  case "contacts":
    respond(["success" => true, "rows" => q("SELECT contact_id, full_name, TRIM(CONCAT_WS(' ', first_name, last_name)) AS short_name, company_id, (SELECT name FROM companies WHERE company_id = contacts.company_id) AS company_name, email, mobile, phone FROM contacts WHERE org_id = ? AND deleted_at IS NULL ORDER BY full_name LIMIT 5000", [$uid])]);

  case "territories":
    respond(["success" => true, "rows" => q("SELECT territory_id, name FROM territories WHERE org_id = ? AND is_active = 1 ORDER BY name", [$uid])]);

  case "addresses":
    if (!own_contact_exists($_GET["contact_id"] ?? 0)) fail("Contact not found");
    respond(["success" => true, "rows" => q("SELECT address_id, address_name, street_1, street_2, city, state, zip_code, country, territory, latitude, longitude FROM addresses WHERE contact_id = ? AND org_id = ? AND deleted_at IS NULL ORDER BY address_id", [(int) $_GET["contact_id"], $uid])]);

  // "Create New" under the Contact box. Same rules as the Contacts page.
  case "contact_save":
    $v = [];
    foreach (["salutation", "first_name", "last_name", "email", "phone", "mobile"] as $f) $v[$f] = text($in[$f] ?? "");
    $e = [];
    if ($v["salutation"] !== "" && !in_array($v["salutation"], $SALUTATIONS, true)) $e["salutation"] = "Choose a valid salutation";
    if (mb_strlen($v["first_name"]) > 40) $e["first_name"] = "First Name can have at most 40 characters";
    if ($v["last_name"] === "") $e["last_name"] = "Last Name is mandatory";
    elseif (mb_strlen($v["last_name"]) > 80) $e["last_name"] = "Last Name can have at most 80 characters";
    if ($v["email"] !== "" && (mb_strlen($v["email"]) > 150 || !filter_var($v["email"], FILTER_VALIDATE_EMAIL))) $e["email"] = "Please enter a valid Email.";
    if (mb_strlen($v["phone"]) > 30) $e["phone"] = "Use at most 30 characters";
    if ($v["mobile"] !== "" && !preg_match('/^[0-9]{10}$/', $v["mobile"])) $e["mobile"] = "Mobile number must be 10 digits";
    if ($e) fail("Please correct the highlighted fields", $e);
    q("INSERT INTO contacts (salutation, first_name, last_name, email, phone, mobile, org_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [blank_null($v["salutation"]), blank_null($v["first_name"]), $v["last_name"], blank_null($v["email"]), blank_null($v["phone"]), blank_null($v["mobile"]), $uid]);
    $cid = new_id();
    log_contact($cid, "Contact created");
    respond(["success" => true, "row" => q("SELECT contact_id, full_name, TRIM(CONCAT_WS(' ', first_name, last_name)) AS short_name, company_id, (SELECT name FROM companies WHERE company_id = contacts.company_id) AS company_name, email, mobile, phone FROM contacts WHERE contact_id = ?", [$cid])[0]]);

  // "Create New" under the Service And Part box, always a part
  case "part_save":
    $name = text($in["name"] ?? "");
    $unit = text($in["unit"] ?? "");
    $price = text($in["unit_price"] ?? "");
    $sku = text($in["sku"] ?? "");
    $e = [];
    if ($name === "") $e["name"] = "Name is mandatory";
    elseif (mb_strlen($name) > 255) $e["name"] = "Maximum 255 are allowed";
    if (!in_array($unit, $UNITS, true)) $e["unit"] = "Please select a valid unit";
    if ($price === "") $e["unit_price"] = "Unit Price is mandatory";
    elseif (!is_numeric($price) || $price < 0 || $price > 9999999999999) $e["unit_price"] = "Please enter a valid amount";
    if (mb_strlen($sku) > 100) $e["sku"] = "Maximum 100 are allowed";
    if ($e) fail("Please correct the highlighted fields", $e);
    q("INSERT INTO catalog_items (org_id, type, name, unit, unit_price, sku) VALUES (?, 'Goods', ?, ?, ?, ?)", [$uid, $name, $unit, round((float) $price, 2), $sku]);
    $iid = new_id();
    if (has_table("catalog_timeline")) q("INSERT INTO catalog_timeline (item_id, message) VALUES (?, ?)", [$iid, "Part created"]);
    respond(["success" => true, "row" => q("SELECT item_id, name, type, unit, unit_price, sku FROM catalog_items WHERE item_id = ?", [$iid])[0]]);

  // add or edit an address of the chosen contact
  case "address_save":
    $cid = (int) ($in["contact_id"] ?? 0);
    if (!own_contact_exists($cid)) fail("Contact not found");
    $v = [];
    $e = [];
    foreach (["address_name" => 100, "street_1" => 150, "street_2" => 150, "city" => 100, "state" => 100, "zip_code" => 20, "country" => 100, "territory" => 100] as $f => $max) {
      $v[$f] = text($in[$f] ?? "");
      if (mb_strlen($v[$f]) > $max) $e[$f] = "Maximum $max are allowed";
    }
    // the territory has to be one of the organization's territories (Workforce > Territories)
    $v["territory_id"] = null;
    if (empty($e["territory"]) && $v["territory"] !== "") {
      $t = q("SELECT territory_id, name FROM territories WHERE org_id = ? AND name = ? AND is_active = 1 LIMIT 1", [$uid, $v["territory"]]);
      if ($t) { $v["territory_id"] = (int) $t[0]["territory_id"]; $v["territory"] = $t[0]["name"]; }
      else $e["territory"] = "Select one of the territories from the list";
    }
    foreach (["latitude" => 90, "longitude" => 180] as $f => $max) {
      $raw = text($in[$f] ?? "");
      $v[$f] = null;
      if ($raw === "") continue;
      if (!is_numeric($raw) || abs((float) $raw) > $max) $e[$f] = "Enter a valid $f";
      else $v[$f] = (float) $raw;
    }
    if (!$e && ($v["latitude"] === null) !== ($v["longitude"] === null)) $e["latitude"] = "Please enter value for both latitude and longitude";
    $any = $v["latitude"] !== null;
    foreach (["address_name", "street_1", "street_2", "city", "state", "zip_code", "country"] as $f) if ($v[$f] !== "") $any = true;
    if (!$e && !$any) fail("Unable to locate address");
    if ($e) fail("Please correct the highlighted fields", $e);
    $vals = [blank_null($v["address_name"]), blank_null($v["street_1"]), blank_null($v["street_2"]), blank_null($v["city"]), blank_null($v["state"]),
      blank_null($v["zip_code"]), blank_null($v["country"]), blank_null($v["territory"]), $v["territory_id"], $v["latitude"], $v["longitude"]];
    $aid = (int) ($in["address_id"] ?? 0);
    if ($aid) {
      if (!q("SELECT 1 FROM addresses WHERE address_id = ? AND contact_id = ? AND org_id = ? AND deleted_at IS NULL", [$aid, $cid, $uid])) fail("Address not found");
      q("UPDATE addresses SET address_name = ?, street_1 = ?, street_2 = ?, city = ?, state = ?, zip_code = ?, country = ?, territory = ?, territory_id = ?, latitude = ?, longitude = ? WHERE address_id = ? AND org_id = ?",
        array_merge($vals, [$aid, $uid]));
    } else {
      q("INSERT INTO addresses (address_name, street_1, street_2, city, state, zip_code, country, territory, territory_id, latitude, longitude, org_id, contact_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        array_merge($vals, [$uid, $cid]));
      $aid = new_id();
    }
    respond(["success" => true, "row" => q("SELECT address_id, address_name, street_1, street_2, city, state, zip_code, country, territory, latitude, longitude FROM addresses WHERE address_id = ?", [$aid])[0]]);

  // one field, the same value, on every ticked asset
  case "mass_update":
    $labels = ["name" => "Asset Name", "description" => "Description", "giai" => "GIAI", "asset_number" => "Asset Number", "ordered_date" => "Ordered Date",
      "purchased_date" => "Purchased Date", "installation_date" => "Installation Date", "warranty_expiration" => "Warranty Expiration"];
    $field = text($in["field"] ?? "");
    if (!isset($labels[$field])) fail("Choose a field to update");
    $val = text($in["value"] ?? "");
    if ($val === "" || (in_array($field, $DATES, true) && !valid_date($val))) fail("Please enter vaild value", ["value" => "Please enter vaild value"]);
    if (isset($TEXTS[$field]) && mb_strlen($val) > $TEXTS[$field]) fail("Too long", ["value" => "Maximum " . $TEXTS[$field] . " are allowed"]);
    $rows = [];
    foreach ((array) ($in["ids"] ?? []) as $one) $rows[] = own_asset($one);
    if (!$rows) fail("Select at least one record");
    $conn->begin_transaction();
    foreach ($rows as $a) {
      if ((string) $a[$field] === $val) continue;
      // $field is one of the keys above, so it is safe to put in the query
      q("UPDATE assets SET $field = ? WHERE asset_id = ? AND org_id = ?", [$val, $a["asset_id"], $uid]);
      $old = in_array($field, $DATES, true) ? day_text($a[$field]) : $a[$field];
      $new = in_array($field, $DATES, true) ? day_text($val) : $val;
      log_event($a["asset_id"], $labels[$field] . " was updated from " . shown($old) . " to " . $new);
    }
    $conn->commit();
    respond(["success" => true, "count" => count($rows)]);

  case "owner_change":
    // the account has one user, so the owner can only be that user
    own_asset($in["id"] ?? 0);
    respond(["success" => true]);

  case "file_upload":
    $a = own_asset($in["asset_id"] ?? 0);
    if (!store_uploads($a["asset_id"], null)) fail("Choose a file to upload");
    log_event($a["asset_id"], "Attachment added");
    respond(["success" => true]);

  case "file_delete":
    $rows = q("SELECT * FROM asset_attachments WHERE attachment_id = ? AND org_id = ?", [(int) ($in["attachment_id"] ?? 0), $uid]);
    if (!$rows) fail("File not found");
    q("DELETE FROM asset_attachments WHERE attachment_id = ?", [$rows[0]["attachment_id"]]);
    remove_files($rows);
    log_event($rows[0]["asset_id"], "Attachment deleted");
    respond(["success" => true]);

  case "view_save":
    $name = text($in["name"] ?? "");
    if ($name === "" || mb_strlen($name) > 150) fail("Name is mandatory");
    q("INSERT INTO asset_views (org_id, name, criteria, columns_json) VALUES (?, ?, ?, ?)",
      [$uid, $name, json_encode(array_values((array) ($in["criteria"] ?? []))), json_encode(array_values((array) ($in["columns"] ?? [])))]);
    respond(["success" => true, "view_id" => new_id()]);

  case "view_delete":
    q("DELETE FROM asset_views WHERE view_id = ? AND org_id = ?", [(int) ($in["view_id"] ?? 0), $uid]);
    respond(["success" => true]);

  case "save":
    $id = (int) ($in["id"] ?? 0);
    if ($id) own_asset($id);
    list($v, $e) = check_asset($in, $id);
    if ($e) fail("Please correct the highlighted fields", $e);
    $cols = "name = ?, description = ?, asset_number = ?, item_id = ?, parent_asset_id = ?, giai = ?, ordered_date = ?, installation_date = ?, purchased_date = ?, warranty_expiration = ?, contact_id = ?, address_id = ?";
    $conn->begin_transaction();
    if ($id) {
      $before = labelled($id);
      q("UPDATE assets SET $cols WHERE asset_id = ? AND org_id = ?", array_merge(write_values($v), [$id, $uid]));
      // Timeline: one line per changed field ("Asset created" itself comes from created_at)
      $after = describe(labelled($id));
      foreach (describe($before) as $label => $old) {
        if ((string) $old !== (string) $after[$label]) log_event($id, "$label was updated from " . shown($old) . " to " . shown($after[$label]));
      }
      if ((int) $before["contact_id"] !== $v["contact_id"]) {
        log_contact((int) $before["contact_id"], "Asset " . $v["name"] . " removed");
        log_contact($v["contact_id"], "Asset " . $v["name"] . " added");
      }
    } else {
      q("INSERT INTO assets SET $cols, org_id = ?", array_merge(write_values($v), [$uid]));
      $id = new_id();
      log_contact($v["contact_id"], "Asset " . $v["name"] . " added");
    }
    $conn->commit();
    respond(["success" => true, "id" => $id]);

  case "delete":
    // one id or a list of ids, every one has to be this account's
    $ids = isset($in["ids"]) ? (array) $in["ids"] : [$in["id"] ?? 0];
    $owned = [];
    $gone = [];
    foreach ($ids as $one) $gone[] = own_asset($one);
    $owned = array_map(function ($a) { return (int) $a["asset_id"]; }, $gone);
    $conn->begin_transaction();
    foreach ($gone as $a) log_contact((int) $a["contact_id"], "Asset " . $a["name"] . " deleted");
    foreach ($owned as $aid) {
      q("UPDATE assets SET deleted_at = NOW() WHERE asset_id = ? AND org_id = ?", [$aid, $uid]);
      // children stay, they just lose their parent
      q("UPDATE assets SET parent_asset_id = NULL WHERE parent_asset_id = ? AND org_id = ?", [$aid, $uid]);
    }
    $conn->commit();
    respond(["success" => true]);

  case "import":
    $rows = (array) ($in["rows"] ?? []);
    if (!$rows || count($rows) > 50000) fail("The file has no records to import");
    // services and parts are matched by name, contacts by email (case does not matter)
    $items = [];
    foreach (q("SELECT item_id, name FROM catalog_items WHERE org_id = ?", [$uid]) as $r) $items[mb_strtolower(trim($r["name"]))] = (int) $r["item_id"];
    $people = [];
    foreach (q("SELECT contact_id, email FROM contacts WHERE org_id = ? AND deleted_at IS NULL ORDER BY contact_id", [$uid]) as $r) {
      $key = mb_strtolower(trim($r["email"]));
      if (!isset($people[$key])) $people[$key] = (int) $r["contact_id"];
    }
    $added = 0;
    $skipped = 0;
    $conn->begin_transaction();
    foreach ($rows as $r) {
      if (!is_array($r)) { $skipped++; continue; }
      $r["item_id"] = $items[mb_strtolower(text($r["service_and_part"] ?? ""))] ?? 0;
      $r["contact_id"] = $people[mb_strtolower(text($r["contact_email"] ?? ""))] ?? 0;
      foreach ($DATES as $f) {
        // dates may come as 2026-12-19 or anything strtotime understands ("Dec 19, 2026")
        $d = text($r[$f] ?? "");
        if ($d !== "" && !valid_date($d)) { $t = strtotime($d); $r[$f] = $t ? date("Y-m-d", $t) : "bad"; }
      }
      unset($r["parent_asset_id"], $r["address_id"]);
      list($v, $e) = check_asset($r);
      if ($e) { $skipped++; continue; }
      q("INSERT INTO assets SET name = ?, description = ?, asset_number = ?, item_id = ?, parent_asset_id = ?, giai = ?, ordered_date = ?, installation_date = ?, purchased_date = ?, warranty_expiration = ?, contact_id = ?, address_id = ?, org_id = ?",
        array_merge(write_values($v), [$uid]));
      log_contact($v["contact_id"], "Asset " . $v["name"] . " added");
      $added++;
    }
    $conn->commit();
    respond(["success" => true, "added" => $added, "skipped" => $skipped]);

  case "note_save":
    $a = own_asset($in["asset_id"] ?? 0);
    $title = text($in["title"] ?? "");
    $body = text($in["body"] ?? "");
    if ($body === "" && empty($_FILES["files"])) fail("Note cannot be empty", ["n_body" => "Note cannot be empty"]);
    if (mb_strlen($title) > 255) fail("Title can have at most 255 characters", ["n_title" => "Title can have at most 255 characters"]);
    if (mb_strlen($body) > 5000) fail("Note can have at most 5000 characters", ["n_body" => "Note can have at most 5000 characters"]);
    $nid = (int) ($in["note_id"] ?? 0);
    $conn->begin_transaction();
    if ($nid) {
      if (!q("SELECT 1 FROM asset_notes WHERE note_id = ? AND asset_id = ? AND org_id = ?", [$nid, $a["asset_id"], $uid])) fail("Note not found");
      q("UPDATE asset_notes SET title = ?, body = ? WHERE note_id = ? AND org_id = ?", [$title, $body, $nid, $uid]);
      log_event($a["asset_id"], "Note updated", $body);
    } else {
      q("INSERT INTO asset_notes (org_id, asset_id, title, body) VALUES (?, ?, ?, ?)", [$uid, $a["asset_id"], $title, $body]);
      $nid = new_id();
      log_event($a["asset_id"], "Note created", $body);
    }
    store_uploads($a["asset_id"], $nid);
    $conn->commit();
    respond(["success" => true, "id" => $nid]);

  case "note_delete":
    $n = q("SELECT n.note_id, n.asset_id, n.body FROM asset_notes n JOIN assets a ON a.asset_id = n.asset_id AND a.deleted_at IS NULL WHERE n.note_id = ? AND n.org_id = ?", [(int) ($in["note_id"] ?? 0), $uid]);
    if (!$n) fail("Note not found");
    $conn->begin_transaction();
    $files = q("SELECT stored_name FROM asset_attachments WHERE note_id = ? AND org_id = ?", [$n[0]["note_id"], $uid]);
    q("DELETE FROM asset_notes WHERE note_id = ? AND org_id = ?", [$n[0]["note_id"], $uid]);
    log_event($n[0]["asset_id"], "Note deleted", $n[0]["body"]);
    $conn->commit();
    remove_files($files);
    respond(["success" => true]);

  default:
    fail("Invalid request");
  }
} catch (mysqli_sql_exception $e) {
  error_log($e->getMessage());
  fail("Something went wrong, please try again");
}
