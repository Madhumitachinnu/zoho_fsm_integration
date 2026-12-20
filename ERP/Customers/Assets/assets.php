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

if (empty($_SESSION["user_id"])) {
  respond(["success" => false, "signed_in" => false, "message" => "Session expired, please sign in again"]);
}
$uid = (int) $_SESSION["user_id"];
session_write_close();

require "../../../DB/db.php";
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

// text fields: name => max length
$TEXTS = ["name" => 255, "asset_number" => 100, "giai" => 100, "description" => 2000];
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
function new_id() { global $conn; return (int) $conn->insert_id; }
function text($v) { return trim((string) ($v ?? "")); }
function blank_null($v) { return $v === "" ? null : $v; }

// "2026-12-19" -> same string when it is a real date, otherwise false
function valid_date($s) {
  if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $s, $m)) return false;
  return checkdate((int) $m[2], (int) $m[3], (int) $m[1]) ? $s : false;
}

// the columns every list / lookup row needs, names of the linked records included
$ROW_SQL = "SELECT a.asset_id, a.name, a.asset_number, a.item_id, a.parent_asset_id, a.contact_id, a.address_id, a.company_id,
    a.created_at, i.name AS item_name, c.full_name AS contact_name, p.name AS parent_name,
    ad.address_name, ad.street_1, ad.street_2, ad.city, ad.state, ad.zip_code, ad.country
  FROM assets a
  LEFT JOIN catalog_items i ON i.item_id = a.item_id AND i.signup_id = a.signup_id
  LEFT JOIN contacts c ON c.contact_id = a.contact_id AND c.signup_id = a.signup_id AND c.deleted_at IS NULL
  LEFT JOIN assets p ON p.asset_id = a.parent_asset_id AND p.signup_id = a.signup_id AND p.deleted_at IS NULL
  LEFT JOIN addresses ad ON ad.address_id = a.address_id AND ad.signup_id = a.signup_id AND ad.deleted_at IS NULL";

function own_asset($id) {
  global $uid;
  $rows = q("SELECT * FROM assets WHERE asset_id = ? AND signup_id = ? AND deleted_at IS NULL", [(int) $id, $uid]);
  if (!$rows) fail("Asset not found");
  return $rows[0];
}
function own_contact_exists($id) {
  global $uid;
  return (bool) q("SELECT 1 FROM contacts WHERE contact_id = ? AND signup_id = ? AND deleted_at IS NULL", [(int) $id, $uid]);
}

// checks one asset (from the form or an import row); returns [clean values, errors]
function check_asset($in, $id = 0) {
  global $uid, $TEXTS, $DATES;
  $e = [];
  $v = [];
  foreach ($TEXTS as $f => $max) {
    $v[$f] = text($in[$f] ?? "");
    if (mb_strlen($v[$f]) > $max) $e[$f] = "Use at most $max characters";
  }
  if ($v["name"] === "") $e["name"] = "Asset Name is mandatory";

  foreach ($DATES as $f) {
    $v[$f] = text($in[$f] ?? "");
    if ($v[$f] !== "" && !valid_date($v[$f])) $e[$f] = "Enter a valid date";
  }

  $v["item_id"] = (int) ($in["item_id"] ?? 0);
  if (!$v["item_id"]) $e["item_id"] = "Service And Part is mandatory";
  elseif (!q("SELECT 1 FROM catalog_items WHERE item_id = ? AND signup_id = ?", [$v["item_id"], $uid])) $e["item_id"] = "Choose a service or part from the list";

  $v["contact_id"] = (int) ($in["contact_id"] ?? 0);
  if (!$v["contact_id"]) $e["contact_id"] = "Contact is mandatory";
  elseif (!own_contact_exists($v["contact_id"])) $e["contact_id"] = "Choose a contact from the list";

  // the address has to be one of the chosen contact's addresses
  $v["address_id"] = (int) ($in["address_id"] ?? 0) ?: null;
  if ($v["address_id"] && empty($e["contact_id"]) &&
      !q("SELECT 1 FROM addresses WHERE address_id = ? AND contact_id = ? AND signup_id = ? AND deleted_at IS NULL", [$v["address_id"], $v["contact_id"], $uid])) {
    $e["address_id"] = "Choose an address of the selected contact";
  }

  // a parent has to be another asset of this account, and not one of this asset's own children
  $v["parent_asset_id"] = (int) ($in["parent_asset_id"] ?? 0) ?: null;
  if ($v["parent_asset_id"]) {
    if ($id && $v["parent_asset_id"] === (int) $id) $e["parent_asset_id"] = "An asset cannot be its own parent";
    elseif (!q("SELECT 1 FROM assets WHERE asset_id = ? AND signup_id = ? AND deleted_at IS NULL", [$v["parent_asset_id"], $uid])) $e["parent_asset_id"] = "Choose a parent asset from the list";
    elseif ($id) {
      // walk up from the chosen parent; meeting this asset means it would become its own ancestor
      $seen = [];
      $at = $v["parent_asset_id"];
      while ($at && !isset($seen[$at])) {
        if ($at === (int) $id) { $e["parent_asset_id"] = "A child asset cannot be chosen as the parent"; break; }
        $seen[$at] = true;
        $up = q("SELECT parent_asset_id FROM assets WHERE asset_id = ? AND signup_id = ?", [$at, $uid]);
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
  q("INSERT INTO asset_timeline (signup_id, asset_id, message, detail) VALUES (?, ?, ?, ?)", [$uid, $asset_id, mb_substr($message, 0, 1000), $detail]);
}
// one line on a contact's Timeline tab ("Asset Lobby AC added")
function log_contact($contact_id, $message) {
  global $uid;
  if (!$contact_id || !has_table("contact_timeline")) return;
  q("INSERT INTO contact_timeline (signup_id, contact_id, message) VALUES (?, ?, ?)", [$uid, $contact_id, mb_substr($message, 0, 1000)]);
}
function shown($v) { return ($v === null || $v === "") ? "blank value" : $v; }
// "2026-12-19" -> "Dec 19, 2026"
function day_text($d) { return $d ? date("M d, Y", strtotime($d)) : ""; }
// an asset with the names of what it points to, used to describe what changed
function labelled($id) {
  global $uid, $ROW_SQL;
  $r = q("$ROW_SQL WHERE a.asset_id = ? AND a.signup_id = ?", [(int) $id, $uid]);
  $a = q("SELECT * FROM assets WHERE asset_id = ? AND signup_id = ?", [(int) $id, $uid]);
  return $a[0] + $r[0];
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

$writes = ["save", "delete", "import", "note_save", "note_delete"];
if (in_array($action, $writes, true)) {
  // a custom header cannot be sent cross-site without a preflight, which blocks forged requests
  if ($_SERVER["REQUEST_METHOD"] !== "POST" || ($_SERVER["HTTP_X_REQUESTED_WITH"] ?? "") !== "XMLHttpRequest") fail("Invalid request");
}
$in = json_decode($_POST["data"] ?? "{}", true);
if (!is_array($in)) $in = [];

// a database made before this module existed: say what to run instead of a vague error
if ($action !== "me" && !(has_table("assets") && has_table("asset_notes") && has_table("asset_timeline"))) {
  fail("Assets are not set up yet, run ERP/Customers/Assets/assets.sql once");
}

try {
  switch ($action) {

  case "me":
    $u = q("SELECT s.full_name, s.email, b.business_name FROM signup s LEFT JOIN business b ON b.signup_id = s.signup_id WHERE s.signup_id = ?", [$uid]);
    if (!$u) fail("Account not found");
    respond(["success" => true, "user" => $u[0] + ["id" => $uid]]);

  case "list":
    // every asset at once (capped), the page filters, sorts and pages them itself
    respond(["success" => true, "rows" => q("$ROW_SQL WHERE a.signup_id = ? AND a.deleted_at IS NULL ORDER BY a.asset_id DESC LIMIT 5000", [$uid])]);

  case "get":
    $a = own_asset($_GET["id"] ?? 0);
    $row = q("$ROW_SQL WHERE a.asset_id = ? AND a.signup_id = ?", [$a["asset_id"], $uid])[0];
    $contact = q("SELECT email, mobile, phone FROM contacts WHERE contact_id = ? AND signup_id = ? AND deleted_at IS NULL", [$a["contact_id"], $uid]);
    respond(["success" => true, "asset" => $a + $row, "contact" => $contact ? $contact[0] : null,
      "children" => q("$ROW_SQL WHERE a.parent_asset_id = ? AND a.signup_id = ? AND a.deleted_at IS NULL ORDER BY a.asset_id DESC", [$a["asset_id"], $uid]),
      "notes" => q("SELECT note_id, title, body, created_at, modified_at FROM asset_notes WHERE asset_id = ? AND signup_id = ? ORDER BY note_id DESC", [$a["asset_id"], $uid]),
      "timeline" => q("SELECT message, detail, created_at FROM asset_timeline WHERE asset_id = ? AND signup_id = ? ORDER BY event_id DESC", [$a["asset_id"], $uid])]);

  case "parts":
    respond(["success" => true, "rows" => q("SELECT item_id, name, type, unit, unit_price, sku FROM catalog_items WHERE signup_id = ? ORDER BY name LIMIT 5000", [$uid])]);

  case "contacts":
    respond(["success" => true, "rows" => q("SELECT contact_id, full_name, company_id, email, mobile, phone FROM contacts WHERE signup_id = ? AND deleted_at IS NULL ORDER BY full_name LIMIT 5000", [$uid])]);

  case "addresses":
    if (!own_contact_exists($_GET["contact_id"] ?? 0)) fail("Contact not found");
    respond(["success" => true, "rows" => q("SELECT address_id, address_name, street_1, street_2, city, state, zip_code, country FROM addresses WHERE contact_id = ? AND signup_id = ? AND deleted_at IS NULL ORDER BY address_id", [(int) $_GET["contact_id"], $uid])]);

  case "save":
    $id = (int) ($in["id"] ?? 0);
    if ($id) own_asset($id);
    list($v, $e) = check_asset($in, $id);
    if ($e) fail("Please correct the highlighted fields", $e);
    $cols = "name = ?, description = ?, asset_number = ?, item_id = ?, parent_asset_id = ?, giai = ?, ordered_date = ?, installation_date = ?, purchased_date = ?, warranty_expiration = ?, contact_id = ?, address_id = ?";
    $conn->begin_transaction();
    if ($id) {
      $before = labelled($id);
      q("UPDATE assets SET $cols WHERE asset_id = ? AND signup_id = ?", array_merge(write_values($v), [$id, $uid]));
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
      q("INSERT INTO assets SET $cols, signup_id = ?", array_merge(write_values($v), [$uid]));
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
      q("UPDATE assets SET deleted_at = NOW() WHERE asset_id = ? AND signup_id = ?", [$aid, $uid]);
      // children stay, they just lose their parent
      q("UPDATE assets SET parent_asset_id = NULL WHERE parent_asset_id = ? AND signup_id = ?", [$aid, $uid]);
    }
    $conn->commit();
    respond(["success" => true]);

  case "import":
    $rows = (array) ($in["rows"] ?? []);
    if (!$rows || count($rows) > 50000) fail("The file has no records to import");
    // services and parts are matched by name, contacts by email (case does not matter)
    $items = [];
    foreach (q("SELECT item_id, name FROM catalog_items WHERE signup_id = ?", [$uid]) as $r) $items[mb_strtolower(trim($r["name"]))] = (int) $r["item_id"];
    $people = [];
    foreach (q("SELECT contact_id, email FROM contacts WHERE signup_id = ? AND deleted_at IS NULL ORDER BY contact_id", [$uid]) as $r) {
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
      q("INSERT INTO assets SET name = ?, description = ?, asset_number = ?, item_id = ?, parent_asset_id = ?, giai = ?, ordered_date = ?, installation_date = ?, purchased_date = ?, warranty_expiration = ?, contact_id = ?, address_id = ?, signup_id = ?",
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
    if ($body === "") fail("Note cannot be empty", ["n_body" => "Note cannot be empty"]);
    if (mb_strlen($title) > 255) fail("Title can have at most 255 characters", ["n_title" => "Title can have at most 255 characters"]);
    if (mb_strlen($body) > 5000) fail("Note can have at most 5000 characters", ["n_body" => "Note can have at most 5000 characters"]);
    $nid = (int) ($in["note_id"] ?? 0);
    $conn->begin_transaction();
    if ($nid) {
      if (!q("SELECT 1 FROM asset_notes WHERE note_id = ? AND asset_id = ? AND signup_id = ?", [$nid, $a["asset_id"], $uid])) fail("Note not found");
      q("UPDATE asset_notes SET title = ?, body = ? WHERE note_id = ? AND signup_id = ?", [$title, $body, $nid, $uid]);
      log_event($a["asset_id"], "Note updated", $body);
    } else {
      q("INSERT INTO asset_notes (signup_id, asset_id, title, body) VALUES (?, ?, ?, ?)", [$uid, $a["asset_id"], $title, $body]);
      $nid = new_id();
      log_event($a["asset_id"], "Note created", $body);
    }
    $conn->commit();
    respond(["success" => true, "id" => $nid]);

  case "note_delete":
    $n = q("SELECT n.note_id, n.asset_id, n.body FROM asset_notes n JOIN assets a ON a.asset_id = n.asset_id AND a.deleted_at IS NULL WHERE n.note_id = ? AND n.signup_id = ?", [(int) ($in["note_id"] ?? 0), $uid]);
    if (!$n) fail("Note not found");
    $conn->begin_transaction();
    q("DELETE FROM asset_notes WHERE note_id = ? AND signup_id = ?", [$n[0]["note_id"], $uid]);
    log_event($n[0]["asset_id"], "Note deleted", $n[0]["body"]);
    $conn->commit();
    respond(["success" => true]);

  default:
    fail("Invalid request");
  }
} catch (mysqli_sql_exception $e) {
  error_log($e->getMessage());
  fail("Something went wrong, please try again");
}
