<?php
// backend of Work Order Management > Requests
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
require_once __DIR__ . "/../../includes/legacy_bridge.php";
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

$PRIORITIES = ["Low", "Medium", "High", "Critical"];
$TIMES = ["Any time", "Morning", "Afternoon", "Evening"];
$STATUSES = ["Draft", "New", "Estimate Created", "Estimate Rejected", "Work In Progress", "Completed", "Closed", "Cannot Complete", "Cancelled", "Terminated"];
// the status a button in the Convert / Cancel / Terminate menu may be used from
$CAN_CONVERT = ["Draft", "New", "Estimate Created", "Estimate Rejected"];
$CAN_CANCEL = ["Draft", "New", "Estimate Created", "Estimate Rejected"];
$CAN_TERMINATE = ["Draft", "New", "Estimate Created", "Estimate Rejected", "Work In Progress"];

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

// "2026-12-20" -> same, null when empty, false when it is not a date
function read_day($v) {
  $v = text($v);
  if ($v === "") return null;
  $d = DateTime::createFromFormat("Y-m-d", $v);
  return $d && $d->format("Y-m-d") === $v ? $v : false;
}

function own_request($id) {
  global $uid;
  $rows = q("SELECT * FROM requests WHERE request_id = ? AND org_id = ? AND deleted_at IS NULL", [(int) $id, $uid]);
  if (!$rows) fail("Request not found");
  return $rows[0];
}
function own_contact($id) {
  global $uid;
  $rows = q("SELECT * FROM contacts WHERE contact_id = ? AND org_id = ? AND deleted_at IS NULL", [(int) $id, $uid]);
  if (!$rows) fail("Contact not found");
  return $rows[0];
}
// an address that belongs to the contact
function own_address($id, $contact_id) {
  global $uid;
  $rows = q("SELECT * FROM addresses WHERE address_id = ? AND contact_id = ? AND org_id = ? AND deleted_at IS NULL", [(int) $id, (int) $contact_id, $uid]);
  return $rows ? $rows[0] : null;
}
function log_event($request_id, $title, $detail = null) {
  global $me;
  q("INSERT INTO request_timeline (request_id, title, detail, created_by) VALUES (?, ?, ?, ?)",
    [$request_id, mb_substr($title, 0, 255), $detail === null ? null : mb_substr($detail, 0, 1000), $me]);
}
function remove_files($rows) {
  global $FILES_DIR;
  foreach ($rows as $r) {
    $path = $FILES_DIR . "/" . $r["stored_name"] . ".php";
    if (is_file($path)) unlink($path);
  }
}
function store_uploads($request_id, $note_id) {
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
    q("INSERT INTO request_attachments (request_id, note_id, file_name, stored_name, size) VALUES (?, ?, ?, ?, ?)",
      [$request_id, $note_id, mb_substr(basename($name), 0, 255), $stored, $f["size"][$i]]);
    $count++;
  }
  return $count;
}

// the Related list tab; the table only exists once estimates.sql has been run
function related_estimates($request_id) {
  try {
    return q("SELECT estimate_id, estimate_number, summary, status FROM estimates WHERE request_id = ? AND deleted_at IS NULL ORDER BY estimate_id DESC", [$request_id]);
  } catch (Throwable $ex) {
    return [];
  }
}

// the columns every list row and the detail page need
$SELECT = "SELECT r.*, (SELECT name FROM companies WHERE company_id = r.company_id) AS company_name, c.full_name AS contact_name, o.full_name AS owner_name, o.email AS owner_email, (SELECT COALESCE(t.name, ad.territory) FROM addresses ad LEFT JOIN territories t ON t.territory_id = ad.territory_id WHERE ad.address_id = r.service_address_id) AS territory,
    a.name AS asset_name, w.work_order_no AS work_order_number,
    sa.address_name AS service_name, sa.street_1 AS service_street_1, sa.street_2 AS service_street_2, sa.city AS service_city,
    sa.state AS service_state, sa.zip_code AS service_zip, sa.country AS service_country,
    ba.address_name AS billing_name, ba.street_1 AS billing_street_1, ba.street_2 AS billing_street_2, ba.city AS billing_city,
    ba.state AS billing_state, ba.zip_code AS billing_zip, ba.country AS billing_country
  FROM requests r
  JOIN contacts c ON c.contact_id = r.contact_id
  JOIN user_names o ON o.user_id = r.owner_id
  LEFT JOIN business b ON b.org_id = r.org_id
  LEFT JOIN assets a ON a.asset_id = r.asset_id
  LEFT JOIN work_orders w ON w.work_order_id = r.work_order_id
  LEFT JOIN addresses sa ON sa.address_id = r.service_address_id
  LEFT JOIN addresses ba ON ba.address_id = r.billing_address_id";

$action = $_GET["action"] ?? "";
require_once __DIR__ . "/../../includes/permission_gate.php";
perm_gate($uid, $me, "requests", $action);

// file download is the only GET that returns something other than json
if ($action === "download") {
  $rows = q("SELECT a.* FROM request_attachments a JOIN requests r ON r.request_id = a.request_id WHERE a.attachment_id = ? AND r.org_id = ?", [(int) ($_GET["id"] ?? 0), $uid]);
  if (!$rows || !is_file($FILES_DIR . "/" . $rows[0]["stored_name"] . ".php")) { http_response_code(404); exit("File not found"); }
  header("Content-Type: application/octet-stream");
  header("Content-Disposition: attachment; filename*=UTF-8''" . rawurlencode($rows[0]["file_name"]));
  $data = read_saved($FILES_DIR . "/" . $rows[0]["stored_name"] . ".php");
  header("Content-Length: " . strlen($data));
  echo $data;
  exit;
}

$writes = ["save", "mass_update", "delete", "status", "convert", "owner_change", "note_save", "note_delete", "file_upload", "file_delete"];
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
    // every request comes at once, the page filters, sorts and pages them itself
    respond(["success" => true, "rows" => q($SELECT . " WHERE r.org_id = ? AND r.deleted_at IS NULL ORDER BY r.request_id DESC LIMIT 5000", [$uid])]);

  case "get":
    $r = own_request($_GET["id"] ?? 0);
    $rows = q($SELECT . " WHERE r.request_id = ?", [$r["request_id"]]);
    respond(["success" => true, "request" => $rows[0],
      "timeline" => q("SELECT t.title, t.detail, t.created_at, s.full_name AS by_name FROM request_timeline t LEFT JOIN user_names s ON s.user_id = t.created_by WHERE t.request_id = ? ORDER BY t.event_id DESC", [$r["request_id"]]),
      "notes" => q("SELECT note_id, title, body, created_at FROM request_notes WHERE request_id = ? ORDER BY note_id DESC", [$r["request_id"]]),
      "files" => q("SELECT attachment_id, note_id, file_name, size, created_at FROM request_attachments WHERE request_id = ? ORDER BY attachment_id DESC", [$r["request_id"]]),
      "estimates" => related_estimates($r["request_id"])]);

  case "contacts":
    $s = "%" . text($_GET["search"] ?? "") . "%";
    respond(["success" => true, "rows" => q("SELECT contact_id, full_name, email, phone, mobile, company_id, (SELECT name FROM companies WHERE company_id = contacts.company_id) AS company_name, service_address_id, billing_address_id FROM contacts
      WHERE org_id = ? AND deleted_at IS NULL AND (full_name LIKE ? OR email LIKE ?) ORDER BY full_name LIMIT 100", [$uid, $s, $s])]);

  case "assets":
    $s = "%" . text($_GET["search"] ?? "") . "%";
    $sql = "SELECT a.asset_id, a.name, a.asset_number, a.created_at, i.name AS service_name, c.full_name AS contact_name, ad.address_name
      FROM assets a JOIN contacts c ON c.contact_id = a.contact_id
      LEFT JOIN catalog_items i ON i.item_id = a.item_id LEFT JOIN addresses ad ON ad.address_id = a.address_id
      WHERE a.org_id = ? AND a.deleted_at IS NULL AND (a.name LIKE ? OR a.asset_number LIKE ?)";
    $p = [$uid, $s, $s];
    if (!empty($_GET["contact_id"])) { $sql .= " AND a.contact_id = ?"; $p[] = (int) $_GET["contact_id"]; }
    respond(["success" => true, "rows" => q($sql . " ORDER BY a.name LIMIT 100", $p)]);

  case "addresses":
    $c = own_contact($_GET["contact_id"] ?? 0);
    respond(["success" => true, "rows" => q("SELECT address_id, address_name, street_1, street_2, city, state, zip_code, country, territory, latitude, longitude FROM addresses
      WHERE contact_id = ? AND org_id = ? AND deleted_at IS NULL ORDER BY address_id", [$c["contact_id"], $uid])]);

  case "save":
    $id = (int) ($in["request_id"] ?? 0);
    $old = $id ? own_request($id) : null;
    $e = [];
    $summary = text($in["summary"] ?? "");
    if ($summary === "") $e["summary"] = "Summary is mandatory";
    elseif (mb_strlen($summary) > 2000) $e["summary"] = "Use at most 2000 characters";
    $priority = text($in["priority"] ?? "");
    if ($priority !== "" && !in_array($priority, $PRIORITIES, true)) $e["priority"] = "Choose a valid priority";
    $due = read_day($in["due_date"] ?? "");
    $p1 = read_day($in["preferred_date_1"] ?? "");
    $p2 = read_day($in["preferred_date_2"] ?? "");
    foreach (["due_date" => $due, "preferred_date_1" => $p1, "preferred_date_2" => $p2] as $f => $v) if ($v === false) $e[$f] = "Enter a valid date";
    $time = text($in["preferred_time"] ?? "");
    if ($time !== "" && !in_array($time, $TIMES, true)) $e["preferred_time"] = "Choose a valid time";
    $note = text($in["preference_note"] ?? "");
    if (mb_strlen($note) > 2000) $e["preference_note"] = "Use at most 2000 characters";
    $email = text($in["email"] ?? "");
    if ($email !== "" && (mb_strlen($email) > 150 || !filter_var($email, FILTER_VALIDATE_EMAIL))) $e["email"] = "Please enter a valid Email.";
    $phone = text($in["phone"] ?? "");
    $mobile = text($in["mobile"] ?? "");
    if (mb_strlen($phone) > 30) $e["phone"] = "Maximum 30 are allowed";
    if (mb_strlen($mobile) > 30) $e["mobile"] = "Maximum 30 are allowed";

    $c = null;
    if (empty($in["contact_id"])) $e["contact_id"] = "Contact is mandatory";
    else $c = own_contact($in["contact_id"]);
    $service = $billing = null;
    if ($c) {
      if (empty($in["service_address_id"])) $e["service_address_id"] = "Service Address is mandatory";
      elseif (!($service = own_address($in["service_address_id"], $c["contact_id"]))) $e["service_address_id"] = "Address not found";
      if (empty($in["billing_address_id"])) $e["billing_address_id"] = "Billing Address is mandatory";
      elseif (!($billing = own_address($in["billing_address_id"], $c["contact_id"]))) $e["billing_address_id"] = "Address not found";
    }
    $asset_id = null;
    if (!empty($in["asset_id"])) {
      $a = q("SELECT asset_id FROM assets WHERE asset_id = ? AND org_id = ? AND deleted_at IS NULL", [(int) $in["asset_id"], $uid]);
      if (!$a) $e["asset_id"] = "Asset not found"; else $asset_id = (int) $a[0]["asset_id"];
    }
    if ($e) fail("Please fix the highlighted fields", $e);

    $vals = [$summary, blank_null($priority), $due, $c["contact_id"], $c["company_id"], $asset_id, blank_null($email), blank_null($phone), blank_null($mobile),
      $service["address_id"], $billing["address_id"], $p1, $p2, blank_null($time), blank_null($note)];
    if ($old) {
      q("UPDATE requests SET summary = ?, priority = ?, due_date = ?, contact_id = ?, company_id = ?, asset_id = ?, email = ?, phone = ?, mobile = ?,
         service_address_id = ?, billing_address_id = ?, preferred_date_1 = ?, preferred_date_2 = ?, preferred_time = ?, preference_note = ?
         WHERE request_id = ? AND org_id = ?", array_merge($vals, [$id, $uid]));
      log_event($id, "Request updated");
      respond(["success" => true, "id" => $id, "message" => "Updated Successfully"]);
    }
    q("INSERT INTO requests (summary, priority, due_date, contact_id, company_id, asset_id, email, phone, mobile, service_address_id, billing_address_id,
       preferred_date_1, preferred_date_2, preferred_time, preference_note, org_id, owner_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      array_merge($vals, [$uid, $me]));
    $id = new_id();
    q("UPDATE requests SET request_number = ? WHERE request_id = ?", ["REQ" . $id, $id]);
    log_event($id, "Request created");
    // files and notes added in the create form
    if (!empty($_FILES["files"])) { store_uploads($id, null); log_event($id, "Attachment created", implode(", ", $_FILES["files"]["name"])); }
    foreach (is_array($in["notes"] ?? null) ? $in["notes"] : [] as $n) {
      $body = text($n["body"] ?? "");
      if ($body === "") continue;
      $title = mb_substr(text($n["title"] ?? ""), 0, 255);
      q("INSERT INTO request_notes (request_id, title, body) VALUES (?, ?, ?)", [$id, $title, $body]);
      log_event($id, "Note created", trim($title . "\n" . $body));
    }
    respond(["success" => true, "id" => $id, "message" => "Saved Successfully"]);

  case "mass_update":
    $ids = $in["ids"] ?? [];
    if (!is_array($ids) || !$ids) fail("Nothing selected");
    $field = text($in["field"] ?? "");
    $value = text($in["value"] ?? "");
    // field => longest text allowed (0 = not free text)
    $fields = ["summary" => 2000, "email" => 150, "priority" => 0, "due_date" => 0, "phone" => 30, "mobile" => 30,
      "preferred_date_1" => 0, "preferred_date_2" => 0, "preferred_time" => 0, "preference_note" => 2000];
    if (!isset($fields[$field])) fail("Choose a field");
    $error = null;
    if ($field === "summary" && $value === "") $error = "Summary is mandatory";
    elseif ($fields[$field] && mb_strlen($value) > $fields[$field]) $error = "Maximum " . $fields[$field] . " are allowed";
    elseif ($field === "email" && $value !== "" && !filter_var($value, FILTER_VALIDATE_EMAIL)) $error = "Please enter a valid Email.";
    elseif ($field === "priority" && $value !== "" && !in_array($value, $PRIORITIES, true)) $error = "Choose a valid priority";
    elseif ($field === "preferred_time" && $value !== "" && !in_array($value, $TIMES, true)) $error = "Choose a valid time";
    elseif (strpos($field, "date") !== false && read_day($value) === false) $error = "Enter a valid date";
    if ($error) fail($error, [$field => $error]);
    foreach ($ids as $id) {
      $r = own_request($id);
      // the column name comes from the fixed list above
      q("UPDATE requests SET $field = ? WHERE request_id = ? AND org_id = ?", [blank_null($value), $r["request_id"], $uid]);
      log_event($r["request_id"], "Request updated");
    }
    respond(["success" => true, "message" => "Updated Successfully"]);

  case "status":
    $r = own_request($in["request_id"] ?? 0);
    $to = text($in["status"] ?? "");
    $rules = ["Cancelled" => $CAN_CANCEL, "Terminated" => $CAN_TERMINATE];
    if (!isset($rules[$to])) fail("Invalid status");
    if (!in_array($r["status"], $rules[$to], true)) fail("A request that is " . $r["status"] . " cannot be changed to " . $to);
    q("UPDATE requests SET status = ? WHERE request_id = ? AND org_id = ?", [$to, $r["request_id"], $uid]);
    log_event($r["request_id"], "Status changed", $r["status"] . " to " . $to);
    respond(["success" => true, "message" => "Updated Successfully"]);

  case "convert":
    // Convert to Work Order: the Work Order is created by the Work Orders module (ERP/includes/work_order_api.php)
    $r = own_request($in["request_id"] ?? 0);
    if (!in_array($r["status"], $CAN_CONVERT, true)) fail("A request that is " . $r["status"] . " cannot be converted to a work order");
    $svc = $r["service_address_id"] ? own_address($r["service_address_id"], $r["contact_id"]) : null;
    $bill = $r["billing_address_id"] ? own_address($r["billing_address_id"], $r["contact_id"]) : null;
    $wid = bridge_create_work_order($uid, $me, "request", (int) $r["request_id"], $r, $svc, $bill);
    q("UPDATE requests SET work_order_id = ?, status = 'Work In Progress' WHERE request_id = ? AND org_id = ?", [$wid, $r["request_id"], $uid]);
    $wo = q("SELECT work_order_no FROM work_orders WHERE work_order_id = ? AND org_id = ?", [$wid, $uid]);
    log_event($r["request_id"], "Converted to work order", $wo ? $wo[0]["work_order_no"] : "WO-" . $wid);
    respond(["success" => true, "message" => "Converted to Work Order Successfully"]);

  case "owner_change":
    $r = own_request($in["request_id"] ?? 0);
    $owner = q("SELECT user_id FROM users WHERE user_id = ? AND org_id = ? AND status = 'Active'", [(int) ($in["owner_id"] ?? 0), $uid]);
    if (!$owner) fail("User not found");
    q("UPDATE requests SET owner_id = ? WHERE request_id = ? AND org_id = ?", [$owner[0]["user_id"], $r["request_id"], $uid]);
    log_event($r["request_id"], "Owner changed");
    respond(["success" => true, "message" => "Updated Successfully"]);

  case "delete":
    $ids = $in["ids"] ?? [];
    if (!is_array($ids) || !$ids) fail("Nothing selected");
    foreach ($ids as $id) {
      $r = own_request($id);
      q("UPDATE requests SET deleted_at = NOW() WHERE request_id = ? AND org_id = ?", [$r["request_id"], $uid]);
    }
    respond(["success" => true, "message" => "Deleted Successfully"]);

  case "note_save":
    $r = own_request($in["id"] ?? 0);
    $body = text($in["body"] ?? "");
    $title = mb_substr(text($in["title"] ?? ""), 0, 255);
    if ($body === "" && empty($_FILES["files"])) fail("Note cannot be empty");
    $nid = (int) ($in["note_id"] ?? 0);
    if ($nid) {
      if (!q("SELECT 1 FROM request_notes WHERE note_id = ? AND request_id = ?", [$nid, $r["request_id"]])) fail("Note not found");
      q("UPDATE request_notes SET title = ?, body = ? WHERE note_id = ?", [$title, $body, $nid]);
      log_event($r["request_id"], "Note updated", $body);
    } else {
      q("INSERT INTO request_notes (request_id, title, body) VALUES (?, ?, ?)", [$r["request_id"], $title, $body]);
      $nid = new_id();
      log_event($r["request_id"], "Note created", trim($title . "\n" . $body));
    }
    store_uploads($r["request_id"], $nid);
    respond(["success" => true]);

  case "note_delete":
    $rows = q("SELECT n.* FROM request_notes n JOIN requests r ON r.request_id = n.request_id WHERE n.note_id = ? AND r.org_id = ?", [(int) ($in["note_id"] ?? 0), $uid]);
    if (!$rows) fail("Note not found");
    $files = q("SELECT stored_name FROM request_attachments WHERE note_id = ?", [$rows[0]["note_id"]]);
    q("DELETE FROM request_notes WHERE note_id = ?", [$rows[0]["note_id"]]);
    remove_files($files);
    log_event($rows[0]["request_id"], "Note deleted");
    respond(["success" => true]);

  case "file_upload":
    $r = own_request($in["id"] ?? 0);
    if (!store_uploads($r["request_id"], null)) fail("Choose a file to upload");
    log_event($r["request_id"], "Attachment created", implode(", ", $_FILES["files"]["name"]));
    respond(["success" => true]);

  case "file_delete":
    $rows = q("SELECT a.* FROM request_attachments a JOIN requests r ON r.request_id = a.request_id WHERE a.attachment_id = ? AND r.org_id = ?", [(int) ($in["attachment_id"] ?? 0), $uid]);
    if (!$rows) fail("File not found");
    q("DELETE FROM request_attachments WHERE attachment_id = ?", [$rows[0]["attachment_id"]]);
    remove_files($rows);
    log_event($rows[0]["request_id"], "Attachment deleted");
    respond(["success" => true]);

  default:
    fail("Unknown request");
  }
} catch (Throwable $ex) {
  try { $conn->rollback(); } catch (Throwable $x) {}
  fail("Something went wrong, please try again");
}
