<?php
// backend of Customers > Contacts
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

$SALUTATIONS = ["Mr.", "Mrs.", "Ms.", "Dr.", "Prof."];
$MASS_FIELDS = ["salutation", "first_name", "last_name", "email", "phone", "mobile"];

// uploaded files are saved inside ERP/Settings/Attachments, every file starts with this line so opening it by its URL shows nothing
$FILES_DIR = dirname(__DIR__, 2) . "/Settings/Attachments";
const FILE_GUARD = '<?php exit; __halt_compiler();';
function read_saved($path) { return substr(file_get_contents($path), strlen(FILE_GUARD)); }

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

function own_contact($id) {
  global $uid;
  $rows = q("SELECT * FROM contacts WHERE contact_id = ? AND org_id = ? AND deleted_at IS NULL", [(int) $id, $uid]);
  if (!$rows) fail("Contact not found");
  return $rows[0];
}
function own_address($id, $contact_id = null) {
  global $uid;
  $rows = q("SELECT * FROM addresses WHERE address_id = ? AND org_id = ? AND deleted_at IS NULL", [(int) $id, $uid]);
  if (!$rows || ($contact_id !== null && (int) $rows[0]["contact_id"] !== (int) $contact_id)) fail("Address not found");
  return $rows[0];
}
function own_price_book($id) {
  global $uid;
  return (bool) q("SELECT price_book_id FROM price_books WHERE price_book_id = ? AND org_id = ?", [(int) $id, $uid]);
}
function log_event($contact_id, $title, $detail = null) {
  q("INSERT INTO contact_timeline (contact_id, title, detail) VALUES (?, ?, ?)", [$contact_id, mb_substr($title, 0, 255), $detail === null ? null : mb_substr($detail, 0, 1000)]);
}
function remove_files($rows) {
  global $FILES_DIR;
  foreach ($rows as $r) {
    $path = $FILES_DIR . "/" . $r["stored_name"] . ".php";
    if (is_file($path)) unlink($path);
  }
}
function store_uploads($contact_id, $note_id) {
  global $FILES_DIR;
  $count = 0;
  if (empty($_FILES["files"])) return 0;
  if (!is_dir($FILES_DIR)) mkdir($FILES_DIR, 0775, true);
  $f = $_FILES["files"];
  foreach ($f["name"] as $i => $name) {
    if ($f["error"][$i] !== UPLOAD_ERR_OK) fail("Could not upload " . $name);
    if ($f["size"][$i] > 20 * 1024 * 1024) fail("File size should not exceed 20 MB");
    $stored = bin2hex(random_bytes(16));
    if (!is_uploaded_file($f["tmp_name"][$i]) || file_put_contents($FILES_DIR . "/" . $stored . ".php", FILE_GUARD . file_get_contents($f["tmp_name"][$i])) === false) fail("Could not upload " . $name);
    q("INSERT INTO contact_attachments (contact_id, note_id, file_name, stored_name, size) VALUES (?, ?, ?, ?, ?)",
      [$contact_id, $note_id, mb_substr(basename($name), 0, 255), $stored, $f["size"][$i]]);
    $count++;
  }
  return $count;
}

// returns [clean values, errors] for an address, Zoho only complains when nothing at all was typed
function check_address($in) {
  $e = [];
  $v = [];
  foreach (["address_name" => 100, "street_1" => 150, "street_2" => 150, "city" => 100, "state" => 100, "zip_code" => 20, "country" => 100, "territory" => 100] as $f => $max) {
    $v[$f] = text($in[$f] ?? "");
    if (mb_strlen($v[$f]) > $max) $e[$f] = "Use at most $max characters";
  }
  // the territory has to be one of the organization's territories (Workforce > Territories)
  $v["territory_id"] = null;
  if (empty($e["territory"]) && $v["territory"] !== "") {
    global $uid;
    $t = q("SELECT territory_id, name FROM territories WHERE org_id = ? AND name = ? AND is_active = 1 LIMIT 1", [$uid, $v["territory"]]);
    if ($t) { $v["territory_id"] = (int) $t[0]["territory_id"]; $v["territory"] = $t[0]["name"]; }
    else $e["territory"] = "Select one of the territories from the list";
  }
  foreach (["latitude" => 90, "longitude" => 180] as $f => $max) {
    $raw = text($in[$f] ?? "");
    if ($raw === "") { $v[$f] = null; continue; }
    if (!is_numeric($raw) || abs((float) $raw) > $max) $e[$f] = "Enter a valid $f";
    else $v[$f] = (float) $raw;
  }
  $any = false;
  foreach (["address_name", "street_1", "street_2", "city", "state", "zip_code", "country"] as $f) if ($v[$f] !== "") $any = true;
  if (!$any && $v["latitude"] === null && !$e) fail("Unable to locate address");
  return [$v, $e];
}
function address_params($v) {
  return [blank_null($v["address_name"]), blank_null($v["street_1"]), blank_null($v["street_2"]), blank_null($v["city"]), blank_null($v["state"]),
    blank_null($v["zip_code"]), blank_null($v["country"]), blank_null($v["territory"]), $v["territory_id"], $v["latitude"], $v["longitude"]];
}
function insert_address($contact_id, $v) {
  global $uid;
  q("INSERT INTO addresses (address_name, street_1, street_2, city, state, zip_code, country, territory, territory_id, latitude, longitude, org_id, contact_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    array_merge(address_params($v), [$uid, $contact_id]));
  return new_id();
}

// every contact field that can be typed, checked in one place for the form, mass update and merge
function check_contact($in, $only = null) {
  global $SALUTATIONS;
  $e = [];
  $v = [];
  $v["salutation"] = text($in["salutation"] ?? "");
  if ($v["salutation"] !== "" && !in_array($v["salutation"], $SALUTATIONS, true)) $e["salutation"] = "Choose a valid salutation";
  $v["first_name"] = text($in["first_name"] ?? "");
  if (mb_strlen($v["first_name"]) > 40) $e["first_name"] = "First Name can have at most 40 characters";
  $v["last_name"] = text($in["last_name"] ?? "");
  if ($v["last_name"] === "") $e["last_name"] = "Last Name is mandatory";
  elseif (mb_strlen($v["last_name"]) > 80) $e["last_name"] = "Last Name can have at most 80 characters";
  $v["email"] = text($in["email"] ?? "");
  if ($v["email"] !== "" && (mb_strlen($v["email"]) > 150 || !filter_var($v["email"], FILTER_VALIDATE_EMAIL))) $e["email"] = "Please enter a valid Email.";
  foreach (["phone", "mobile"] as $f) {
    $v[$f] = text($in[$f] ?? "");
    if (mb_strlen($v[$f]) > 30) $e[$f] = "Use at most 30 characters";
  }
  // a mobile number is exactly 10 digits (a phone number can hold spaces, +, - and so on)
  if ($v["mobile"] !== "" && !preg_match('/^[0-9]{10}$/', $v["mobile"])) $e["mobile"] = "Mobile number must be 10 digits";
  if ($only !== null) $e = array_intersect_key($e, [$only => 1]);
  return [$v, $e];
}

$action = $_GET["action"] ?? "";
require_once __DIR__ . "/../../includes/permission_gate.php";
perm_gate($uid, $me, "contacts", $action);

// file download is the only GET that returns something other than json
if ($action === "download") {
  $rows = q("SELECT a.* FROM contact_attachments a JOIN contacts c ON c.contact_id = a.contact_id WHERE a.attachment_id = ? AND c.org_id = ?", [(int) ($_GET["id"] ?? 0), $uid]);
  if (!$rows || !is_file($FILES_DIR . "/" . $rows[0]["stored_name"] . ".php")) { http_response_code(404); exit("File not found"); }
  header("Content-Type: application/octet-stream");
  header("Content-Disposition: attachment; filename*=UTF-8''" . rawurlencode($rows[0]["file_name"]));
  $data = read_saved($FILES_DIR . "/" . $rows[0]["stored_name"] . ".php");
  header("Content-Length: " . strlen($data));
  echo $data;
  exit;
}

$writes = ["save", "delete", "mass_update", "merge", "owner_change", "address_save", "address_delete", "note_save", "note_delete",
  "file_upload", "file_delete", "view_save", "view_delete", "import_run"];
if (in_array($action, $writes, true)) {
  // a custom header cannot be sent cross-site without a preflight, which blocks forged requests
  if ($_SERVER["REQUEST_METHOD"] !== "POST" || ($_SERVER["HTTP_X_REQUESTED_WITH"] ?? "") !== "XMLHttpRequest") fail("Invalid request");
}
$in = json_decode($_POST["data"] ?? "{}", true);
if (!is_array($in)) $in = [];

try {
  switch ($action) {

  case "me":
    $u = q("SELECT s.full_name, s.email, (SELECT name FROM organizations WHERE org_id = s.org_id) AS business_name FROM signup s LEFT JOIN business b ON b.org_id = s.org_id WHERE s.signup_id = ?", [$sid]);
    if (!$u) fail("Account not found");
    respond(["success" => true, "user" => $u[0] + ["id" => $me]]);

  case "list":
    // every contact comes at once, the page filters, sorts and pages them itself
    $rows = q("SELECT c.contact_id, c.salutation, c.first_name, c.last_name, c.full_name, c.company_id, (SELECT name FROM companies WHERE company_id = c.company_id) AS company_name, c.email, c.mobile, c.phone, c.created_at, c.modified_at,
        p.name AS price_book_name, sa.address_name AS service_address, ba.address_name AS billing_address
      FROM contacts c
      LEFT JOIN price_books p ON p.price_book_id = c.price_book_id
      LEFT JOIN addresses sa ON sa.address_id = c.service_address_id
      LEFT JOIN addresses ba ON ba.address_id = c.billing_address_id
      WHERE c.org_id = ? AND c.deleted_at IS NULL ORDER BY c.contact_id DESC LIMIT 5000", [$uid]);
    respond(["success" => true, "rows" => $rows, "views" => q("SELECT * FROM contact_views WHERE org_id = ? ORDER BY name", [$uid])]);

  case "get":
    $c = own_contact($_GET["id"] ?? 0);
    $cid = $c["contact_id"];
    $book = $c["price_book_id"] ? q("SELECT name FROM price_books WHERE price_book_id = ? AND org_id = ?", [$c["price_book_id"], $uid]) : [];
    $c["price_book_name"] = $book ? $book[0]["name"] : null;
    $co = $c["company_id"] ? q("SELECT name FROM companies WHERE company_id = ? AND org_id = ?", [$c["company_id"], $uid]) : [];
    $c["company_name"] = $co ? $co[0]["name"] : null;
    respond(["success" => true, "contact" => $c,
      "addresses" => q("SELECT * FROM addresses WHERE contact_id = ? AND org_id = ? AND deleted_at IS NULL ORDER BY address_id", [$cid, $uid]),
      "notes" => q("SELECT * FROM contact_notes WHERE contact_id = ? ORDER BY note_id DESC", [$cid]),
      "files" => q("SELECT attachment_id, note_id, file_name, size, created_at FROM contact_attachments WHERE contact_id = ? ORDER BY attachment_id DESC", [$cid]),
      "timeline" => q("SELECT title, detail, created_at FROM contact_timeline WHERE contact_id = ? ORDER BY event_id DESC", [$cid])]);

  case "price_books":
    // active books, plus the one the contact already uses even if it was switched off since
    respond(["success" => true, "books" => q("SELECT price_book_id, name FROM price_books WHERE org_id = ? AND (is_active = 1 OR price_book_id = ?) ORDER BY name", [$uid, (int) ($_GET["include"] ?? 0)])]);

  case "save":
    $id = (int) ($in["id"] ?? 0);
    $old = $id ? own_contact($id) : null;
    list($v, $e) = check_contact($in);
    $book = null;
    if (text($in["price_book_id"] ?? "") !== "") {
      $book = (int) $in["price_book_id"];
      if (!own_price_book($book)) $e["price_book_id"] = "Choose a price book from the list";
    }
    // the company is one of the organization's companies (Customers > Companies); not sent = unchanged, empty = none
    $company = $old && $old["company_id"] ? (int) $old["company_id"] : null;
    if (array_key_exists("company_name", $in)) {
      $cn = text($in["company_name"]);
      $company = null;
      if ($cn !== "") {
        $cr = q("SELECT company_id FROM companies WHERE org_id = ? AND name = ? LIMIT 1", [$uid, $cn]);
        if ($cr) $company = (int) $cr[0]["company_id"];
        else $e["company_name"] = "Choose a company from the list";
      }
    }
    $svc = text($in["service_address_id"] ?? "");
    $bil = text($in["billing_address_id"] ?? "");
    // addresses typed inside the form (keys like "n1"), they are created together with the contact
    $draftIn = json_decode((string) ($in["new_addresses"] ?? ""), true);
    if (!is_array($draftIn)) $draftIn = [];
    $drafts = [];
    foreach (["service_address_id" => $svc, "billing_address_id" => $bil] as $field => $pick) {
      if ($pick === "") continue;
      if (isset($draftIn[$pick]) && is_array($draftIn[$pick])) {
        if (!isset($drafts[$pick])) {
          list($av, $ae) = check_address($draftIn[$pick]);
          if ($ae) $e[$field] = reset($ae); else $drafts[$pick] = $av;
        }
        continue;
      }
      // a picked address has to belong to this contact
      if (!$old || !is_numeric($pick) || !q("SELECT 1 FROM addresses WHERE address_id = ? AND contact_id = ? AND org_id = ? AND deleted_at IS NULL", [(int) $pick, $id, $uid])) $e[$field] = "Choose an address of this contact";
    }
    if ($e) fail("Please correct the highlighted fields", $e);

    $conn->begin_transaction();
    $vals = [blank_null($v["salutation"]), blank_null($v["first_name"]), $v["last_name"], blank_null($v["email"]), blank_null($v["phone"]), blank_null($v["mobile"]), $book, $company];
    if ($id) {
      q("UPDATE contacts SET salutation = ?, first_name = ?, last_name = ?, email = ?, phone = ?, mobile = ?, price_book_id = ?, company_id = ? WHERE contact_id = ? AND org_id = ?",
        array_merge($vals, [$id, $uid]));
    } else {
      q("INSERT INTO contacts (salutation, first_name, last_name, email, phone, mobile, price_book_id, company_id, org_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", array_merge($vals, [$uid]));
      $id = new_id();
      log_event($id, "Contact created");
    }
    // create the addresses typed in the form, then point the contact at the picked ones
    $made = [];
    foreach ($drafts as $key => $av) {
      $made[$key] = insert_address($id, $av);
      log_event($id, "Address created", $av["address_name"]);
    }
    $svcId = $svc === "" ? null : (isset($made[$svc]) ? $made[$svc] : (int) $svc);
    $bilId = $bil === "" ? null : (isset($made[$bil]) ? $made[$bil] : (int) $bil);
    q("UPDATE contacts SET service_address_id = ?, billing_address_id = ? WHERE contact_id = ? AND org_id = ?", [$svcId, $bilId, $id, $uid]);
    if ($old) {
      // the timeline names every field that changed
      $labels = ["salutation" => "Salutation", "first_name" => "First Name", "last_name" => "Last Name", "email" => "Email", "phone" => "Phone", "mobile" => "Mobile"];
      $changes = [];
      foreach ($labels as $f => $label) {
        if ((string) $old[$f] !== $v[$f]) $changes[] = $label . ": " . ($old[$f] === null || $old[$f] === "" ? "--" : $old[$f]) . " → " . ($v[$f] === "" ? "--" : $v[$f]);
      }
      if ((int) $old["price_book_id"] !== (int) $book) $changes[] = "Price Book updated";
      if ((int) $old["service_address_id"] !== (int) $svcId) $changes[] = "Service Address updated";
      if ((int) $old["billing_address_id"] !== (int) $bilId) $changes[] = "Billing Address updated";
      if ($changes) log_event($id, "Contact updated", implode("; ", $changes));
    }
    $conn->commit();
    respond(["success" => true, "id" => $id]);

  case "delete":
    // one id or a list of ids, every one has to be this account's
    $ids = isset($in["ids"]) ? (array) $in["ids"] : [$in["id"] ?? 0];
    $owned = [];
    foreach ($ids as $one) $owned[] = (int) own_contact($one)["contact_id"];
    $conn->begin_transaction();
    foreach ($owned as $cid) {
      q("UPDATE addresses SET deleted_at = NOW() WHERE contact_id = ? AND org_id = ? AND deleted_at IS NULL", [$cid, $uid]);
      q("UPDATE contacts SET deleted_at = NOW() WHERE contact_id = ? AND org_id = ?", [$cid, $uid]);
    }
    $conn->commit();
    respond(["success" => true]);

  case "mass_update":
    $field = text($in["field"] ?? "");
    if (!in_array($field, $MASS_FIELDS, true)) fail("Choose a field to update");
    $val = text($in["value"] ?? "");
    list($v, $e) = check_contact(["last_name" => "x", $field => $val], $field);
    if ($e) fail("Please correct the highlighted fields", ["value" => reset($e)]);
    $ids = (array) ($in["ids"] ?? []);
    if (!$ids) fail("Select at least one record");
    $owned = [];
    foreach ($ids as $one) $owned[] = (int) own_contact($one)["contact_id"];
    $labels = ["salutation" => "Salutation", "first_name" => "First Name", "last_name" => "Last Name", "email" => "Email", "phone" => "Phone", "mobile" => "Mobile"];
    $conn->begin_transaction();
    foreach ($owned as $cid) {
      q("UPDATE contacts SET $field = ? WHERE contact_id = ? AND org_id = ?", [blank_null($v[$field]), $cid, $uid]);
      log_event($cid, "Contact updated", $labels[$field] . " updated by mass update");
    }
    $conn->commit();
    respond(["success" => true, "count" => count($owned)]);

  case "owner_change":
    // the account has one user, so the owner can only be that user
    $c = own_contact($in["id"] ?? 0);
    log_event($c["contact_id"], "Owner changed");
    respond(["success" => true]);

  case "companies":
    respond(["success" => true, "rows" => q("SELECT company_id, name FROM companies WHERE org_id = ? ORDER BY name", [$uid])]);

  case "territories":
    respond(["success" => true, "rows" => q("SELECT territory_id, name FROM territories WHERE org_id = ? AND is_active = 1 ORDER BY name", [$uid])]);

  case "merge_search":
    $term = "%" . addcslashes(text($_GET["q"] ?? ""), "\\%_") . "%";
    respond(["success" => true, "rows" => q("SELECT contact_id, full_name, email, mobile, phone, company_id, (SELECT name FROM companies WHERE company_id = contacts.company_id) AS company_name, created_at FROM contacts
      WHERE org_id = ? AND deleted_at IS NULL AND contact_id <> ? AND (full_name LIKE ? OR email LIKE ?) ORDER BY contact_id DESC LIMIT 20",
      [$uid, (int) ($_GET["id"] ?? 0), $term, $term])]);

  case "merge":
    $master = own_contact($in["master_id"] ?? 0);
    $ids = array_values(array_unique(array_map("intval", (array) ($in["ids"] ?? []))));
    if (!$ids || count($ids) > 5) fail("Choose between one and five records to merge");
    $others = [];
    foreach ($ids as $one) {
      if ($one === (int) $master["contact_id"]) fail("The master record cannot be merged into itself");
      $others[$one] = own_contact($one);
    }
    // picks: {field: contact id whose value is kept}
    $picks = (array) ($in["picks"] ?? []);
    $mid = (int) $master["contact_id"];
    $conn->begin_transaction();
    foreach (["salutation", "first_name", "last_name", "email", "phone", "mobile", "price_book_id"] as $f) {
      $from = (int) ($picks[$f] ?? $mid);
      if ($from === $mid || !isset($others[$from])) continue;
      q("UPDATE contacts SET $f = ? WHERE contact_id = ? AND org_id = ?", [$others[$from][$f], $mid, $uid]);
    }
    foreach ($others as $oid => $row) {
      q("UPDATE addresses SET contact_id = ? WHERE contact_id = ? AND org_id = ?", [$mid, $oid, $uid]);
      q("UPDATE contact_notes SET contact_id = ? WHERE contact_id = ?", [$mid, $oid]);
      q("UPDATE contact_attachments SET contact_id = ? WHERE contact_id = ?", [$mid, $oid]);
      q("UPDATE contact_timeline SET contact_id = ? WHERE contact_id = ?", [$mid, $oid]);
      // a picked service / billing address that moved with the record
      foreach (["service_address_id", "billing_address_id"] as $f) {
        if ((int) ($picks[$f] ?? $mid) === $oid && $row[$f]) q("UPDATE contacts SET $f = ? WHERE contact_id = ? AND org_id = ?", [$row[$f], $mid, $uid]);
      }
      q("UPDATE contacts SET service_address_id = NULL, billing_address_id = NULL, deleted_at = NOW() WHERE contact_id = ? AND org_id = ?", [$oid, $uid]);
    }
    log_event($mid, "Contacts merged", count($others) . " record(s) merged into this contact");
    $conn->commit();
    respond(["success" => true, "id" => $mid]);

  case "address_save":
    $c = own_contact($in["contact_id"] ?? 0);
    list($v, $e) = check_address($in);
    if ($e) fail("Please correct the highlighted fields", $e);
    $id = (int) ($in["id"] ?? 0);
    if ($id) {
      own_address($id, $c["contact_id"]);
      q("UPDATE addresses SET address_name = ?, street_1 = ?, street_2 = ?, city = ?, state = ?, zip_code = ?, country = ?, territory = ?, territory_id = ?, latitude = ?, longitude = ? WHERE address_id = ? AND org_id = ?",
        array_merge(address_params($v), [$id, $uid]));
      log_event($c["contact_id"], "Address updated", $v["address_name"]);
    } else {
      $id = insert_address($c["contact_id"], $v);
      log_event($c["contact_id"], "Address created", $v["address_name"]);
    }
    respond(["success" => true, "id" => $id]);

  case "address_delete":
    $a = own_address($in["id"] ?? 0);
    $conn->begin_transaction();
    q("UPDATE addresses SET deleted_at = NOW() WHERE address_id = ? AND org_id = ?", [$a["address_id"], $uid]);
    q("UPDATE contacts SET service_address_id = NULL WHERE service_address_id = ? AND org_id = ?", [$a["address_id"], $uid]);
    q("UPDATE contacts SET billing_address_id = NULL WHERE billing_address_id = ? AND org_id = ?", [$a["address_id"], $uid]);
    log_event($a["contact_id"], "Address deleted", $a["address_name"]);
    $conn->commit();
    respond(["success" => true]);

  case "note_save":
    $c = own_contact($in["id"] ?? 0);
    $body = text($in["body"] ?? "");
    $title = mb_substr(text($in["title"] ?? ""), 0, 255);
    if ($body === "" && empty($_FILES["files"])) fail("Note cannot be empty");
    $nid = (int) ($in["note_id"] ?? 0);
    if ($nid) {
      if (!q("SELECT 1 FROM contact_notes WHERE note_id = ? AND contact_id = ?", [$nid, $c["contact_id"]])) fail("Note not found");
      q("UPDATE contact_notes SET title = ?, body = ? WHERE note_id = ?", [$title, $body, $nid]);
      log_event($c["contact_id"], "Note updated", $body);
    } else {
      q("INSERT INTO contact_notes (contact_id, title, body) VALUES (?, ?, ?)", [$c["contact_id"], $title, $body]);
      $nid = new_id();
      log_event($c["contact_id"], "Note created", $body);
    }
    store_uploads($c["contact_id"], $nid);
    respond(["success" => true]);

  case "note_delete":
    $rows = q("SELECT n.* FROM contact_notes n JOIN contacts c ON c.contact_id = n.contact_id WHERE n.note_id = ? AND c.org_id = ?", [(int) ($in["note_id"] ?? 0), $uid]);
    if (!$rows) fail("Note not found");
    $files = q("SELECT stored_name FROM contact_attachments WHERE note_id = ?", [$rows[0]["note_id"]]);
    q("DELETE FROM contact_notes WHERE note_id = ?", [$rows[0]["note_id"]]);
    remove_files($files);
    log_event($rows[0]["contact_id"], "Note deleted");
    respond(["success" => true]);

  case "file_upload":
    $c = own_contact($in["id"] ?? 0);
    if (!store_uploads($c["contact_id"], null)) fail("Choose a file to upload");
    log_event($c["contact_id"], "Attachment added");
    respond(["success" => true]);

  case "file_delete":
    $rows = q("SELECT a.* FROM contact_attachments a JOIN contacts c ON c.contact_id = a.contact_id WHERE a.attachment_id = ? AND c.org_id = ?", [(int) ($in["attachment_id"] ?? 0), $uid]);
    if (!$rows) fail("File not found");
    q("DELETE FROM contact_attachments WHERE attachment_id = ?", [$rows[0]["attachment_id"]]);
    remove_files($rows);
    log_event($rows[0]["contact_id"], "Attachment deleted");
    respond(["success" => true]);

  case "view_save":
    $name = text($in["name"] ?? "");
    if ($name === "" || mb_strlen($name) > 150) fail("Name is mandatory");
    q("INSERT INTO contact_views (org_id, name, criteria, columns_json) VALUES (?, ?, ?, ?)",
      [$uid, $name, json_encode(array_values((array) ($in["criteria"] ?? []))), json_encode(array_values((array) ($in["columns"] ?? [])))]);
    respond(["success" => true, "view_id" => new_id()]);

  case "view_delete":
    q("DELETE FROM contact_views WHERE view_id = ? AND org_id = ?", [(int) ($in["view_id"] ?? 0), $uid]);
    respond(["success" => true]);

  case "import_history":
    respond(["success" => true, "rows" => q("SELECT i.*, s.full_name AS imported_by FROM contact_imports i LEFT JOIN user_names s ON s.user_id = i.imported_by WHERE i.org_id = ? ORDER BY i.import_id DESC LIMIT 500", [$uid])]);

  case "import_run":
    $module = text($in["module"] ?? "");
    $rows = (array) ($in["rows"] ?? []);
    $file = mb_substr(text($in["file_name"] ?? "import.csv"), 0, 255);
    if (!in_array($module, ["Contacts", "Addresses", "Notes"], true)) fail("Invalid module");
    if (!$rows || count($rows) > 50000) fail("The file has no records to import");
    $mode = text($in["mode"] ?? "add");
    $by = text($in["by"] ?? "");
    $keep_empty = !empty($in["keep_empty"]);
    $added = 0; $updated = 0; $skipped = 0;
    $conn->begin_transaction();
    if ($module === "Contacts") {
      $books = [];
      foreach (q("SELECT price_book_id, name FROM price_books WHERE org_id = ?", [$uid]) as $b) $books[strtolower(trim($b["name"]))] = (int) $b["price_book_id"];
      $sals = [];
      foreach ($SALUTATIONS as $s1) { $sals[strtolower($s1)] = $s1; $sals[rtrim(strtolower($s1), ".")] = $s1; }
      foreach ($rows as $r) {
        if (!is_array($r)) { $skipped++; continue; }
        $r = array_map(function ($x) { return is_scalar($x) ? text($x) : ""; }, $r);
        $r["salutation"] = $sals[strtolower($r["salutation"] ?? "")] ?? "";
        list($v, $e) = check_contact(array_merge(["last_name" => ""], $r));
        // find an existing contact for update / skip
        $existing = null;
        if ($mode !== "add" || $by !== "") {
          $key = $mode === "add" ? $by : ($by === "email" ? "email" : "contact_id");
          if ($key === "contact_id" && ($r["contact_id"] ?? "") !== "" && ctype_digit($r["contact_id"])) {
            $f = q("SELECT * FROM contacts WHERE contact_id = ? AND org_id = ? AND deleted_at IS NULL", [(int) $r["contact_id"], $uid]);
            $existing = $f ? $f[0] : null;
          } elseif ($key === "email" && $v["email"] !== "") {
            $f = q("SELECT * FROM contacts WHERE email = ? AND org_id = ? AND deleted_at IS NULL ORDER BY contact_id LIMIT 1", [$v["email"], $uid]);
            $existing = $f ? $f[0] : null;
          }
        }
        $book = null;
        $bn = strtolower($r["price_book"] ?? "");
        if ($bn !== "" && isset($books[$bn])) $book = $books[$bn];
        if ($existing && $mode === "add") { $skipped++; continue; }
        if ($existing) {
          $sets = []; $vals = [];
          foreach (["salutation", "first_name", "last_name", "email", "phone", "mobile"] as $f) {
            if (isset($e[$f])) continue;
            if ($v[$f] === "" && ($keep_empty || $f === "last_name")) continue;
            $sets[] = "$f = ?"; $vals[] = blank_null($v[$f]);
          }
          if ($book !== null) { $sets[] = "price_book_id = ?"; $vals[] = $book; }
          if ($sets) { $vals[] = $existing["contact_id"]; $vals[] = $uid; q("UPDATE contacts SET " . implode(", ", $sets) . " WHERE contact_id = ? AND org_id = ?", $vals); log_event($existing["contact_id"], "Contact updated", "Updated by data import"); }
          $updated++;
          continue;
        }
        if ($mode === "update") { $skipped++; continue; }
        if ($e) { $skipped++; continue; }
        q("INSERT INTO contacts (salutation, first_name, last_name, email, phone, mobile, price_book_id, org_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
          [blank_null($v["salutation"]), blank_null($v["first_name"]), $v["last_name"], blank_null($v["email"]), blank_null($v["phone"]), blank_null($v["mobile"]), $book, $uid]);
        $cid = new_id();
        log_event($cid, "Contact created", "Created by data import");
        foreach (["service", "billing"] as $kind) {
          $a = [];
          foreach (["address_name", "street_1", "street_2", "city", "state", "zip_code", "country", "territory", "latitude", "longitude"] as $f) $a[$f] = $r[$kind . "_" . $f] ?? "";
          $any = false;
          foreach (["street_1", "street_2", "city", "state", "zip_code", "country", "address_name"] as $f) if ($a[$f] !== "") $any = true;
          if (!$any) continue;
          list($av, $ae) = check_address($a);
          if ($ae) continue;
          $aid = insert_address($cid, $av);
          q("UPDATE contacts SET " . $kind . "_address_id = ? WHERE contact_id = ? AND org_id = ?", [$aid, $cid, $uid]);
        }
        $added++;
      }
    } elseif ($module === "Addresses") {
      foreach ($rows as $r) {
        $r = is_array($r) ? array_map(function ($x) { return is_scalar($x) ? text($x) : ""; }, $r) : [];
        $cid = ctype_digit($r["contact_id"] ?? "") ? (int) $r["contact_id"] : 0;
        if (!$cid || !q("SELECT 1 FROM contacts WHERE contact_id = ? AND org_id = ? AND deleted_at IS NULL", [$cid, $uid])) { $skipped++; continue; }
        $a = [];
        foreach (["address_name", "street_1", "street_2", "city", "state", "zip_code", "country", "territory", "latitude", "longitude"] as $f) $a[$f] = $r[$f] ?? "";
        $any = false;
        foreach (["street_1", "street_2", "city", "state", "zip_code", "country", "address_name"] as $f) if ($a[$f] !== "") $any = true;
        if (!$any) { $skipped++; continue; }
        list($av, $ae) = check_address($a);
        if ($ae) { $skipped++; continue; }
        insert_address($cid, $av);
        log_event($cid, "Address created", $av["address_name"]);
        $added++;
      }
    } else {
      foreach ($rows as $r) {
        $r = is_array($r) ? array_map(function ($x) { return is_scalar($x) ? text($x) : ""; }, $r) : [];
        $cid = ctype_digit($r["parent_id"] ?? "") ? (int) $r["parent_id"] : 0;
        $body = $r["note_content"] ?? "";
        if (!$cid || $body === "" || !q("SELECT 1 FROM contacts WHERE contact_id = ? AND org_id = ? AND deleted_at IS NULL", [$cid, $uid])) { $skipped++; continue; }
        q("INSERT INTO contact_notes (contact_id, title, body) VALUES (?, ?, ?)", [$cid, mb_substr($r["note_title"] ?? "", 0, 255), $body]);
        log_event($cid, "Note created", $body);
        $added++;
      }
    }
    q("INSERT INTO contact_imports (imported_by, org_id, file_name, module, status, total, added, updated, skipped) VALUES (?, ?, ?, ?, 'Completed', ?, ?, ?, ?)",
      [$me, $uid, $file, $module, count($rows), $added, $updated, $skipped]);
    $conn->commit();
    respond(["success" => true, "added" => $added, "updated" => $updated, "skipped" => $skipped]);

  default:
    fail("Invalid request");
  }
} catch (mysqli_sql_exception $e) {
  error_log($e->getMessage());
  fail("Something went wrong, please try again");
}
