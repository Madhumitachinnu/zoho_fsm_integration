<?php
// backend of Work Order Management > Service Appointments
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
bridge_set_actor($uid, $me);
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

// uploaded files are saved inside ERP/Settings/Attachments, every file starts with this line so opening it by its URL shows nothing
$FILES_DIR = dirname(__DIR__, 2) . "/Settings/Attachments";
const FILE_GUARD = '<?php exit; __halt_compiler();';

$PRIORITIES = ["Low", "Medium", "Critical", "High"];
$TYPES = ["Service", "Inspection", "Installation", "Maintenance", "Emergency", "Scheduled Maintenance", "Standard"];
// which status a status button or menu may move an appointment to
$NEXT = [
  "Scheduled" => ["Dispatched", "Cancelled", "Terminated"],
  "Dispatched" => ["In Progress", "Cancelled", "Terminated"],
  "In Progress" => ["Completed", "Cancelled", "Terminated"],
  "Completed" => [],
  "Cannot Complete" => [],
  "Cancelled" => [],
  "Terminated" => []
];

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

// "2026-12-20 09:30" -> "2026-12-20 09:30:00", null when empty, false when not a date
function read_date($v, $format = "Y-m-d H:i") {
  $v = text($v);
  if ($v === "") return null;
  $d = DateTime::createFromFormat("!" . $format, $v);
  return $d && $d->format($format) === $v ? $d->format("Y-m-d H:i:s") : false;
}
function nice_time($v) { return date("M d, Y h:i A", strtotime($v)); }

function own_row($table, $key, $id, $what) {
  global $uid;
  $live = $table === "work_orders" ? "" : " AND deleted_at IS NULL";   // work orders are closed or cancelled, not deleted
  $rows = q("SELECT * FROM $table WHERE $key = ? AND org_id = ?" . $live, [(int) $id, $uid]);
  if (!$rows) fail($what . " not found");
  return $rows[0];
}
function own_appointment($id) { return own_row("service_appointments", "appointment_id", $id, "Service appointment"); }
function own_work_order($id) { return own_row("work_orders", "work_order_id", $id, "Work order"); }
function own_contact($id) { return own_row("contacts", "contact_id", $id, "Contact"); }

function log_event($appointment_id, $title, $detail = null) {
  q("INSERT INTO service_appointment_timeline (appointment_id, title, detail) VALUES (?, ?, ?)",
    [$appointment_id, mb_substr($title, 0, 255), $detail === null ? null : mb_substr($detail, 0, 1000)]);
}

// the service lines of a work order, each with its service tasks
function service_lines($work_order_id) {
  global $uid;
  $rows = q("SELECT l.line_id, l.qty AS quantity, i.item_id, i.name, i.description, i.unit, i.unit_price, i.duration_min
    FROM work_order_lines l JOIN catalog_items i ON i.item_id = l.item_id
    WHERE l.work_order_id = ? AND l.org_id = ? AND l.line_type = 'Service' ORDER BY l.line_id", [$work_order_id, $uid]);
  foreach ($rows as &$r) {
    $r["tasks"] = q("SELECT task_id, name, duration_min FROM catalog_service_tasks WHERE item_id = ? ORDER BY task_id", [$r["item_id"]]);
  }
  return $rows;
}
function contact_assets($contact_id) {
  global $uid;
  return q("SELECT asset_id, name FROM assets WHERE contact_id = ? AND org_id = ? AND deleted_at IS NULL ORDER BY name", [$contact_id, $uid]);
}

// stores the files posted under $key, returns their names
function store_uploads($key, $appointment_id, $note_id = null) {
  global $FILES_DIR;
  if (empty($_FILES[$key])) return [];
  if (!is_dir($FILES_DIR)) mkdir($FILES_DIR, 0775, true);
  $f = $_FILES[$key];
  $names = [];
  foreach ($f["name"] as $i => $name) {
    if ($f["error"][$i] !== UPLOAD_ERR_OK) fail("Could not upload " . $name);
    if ($f["size"][$i] > 20 * 1024 * 1024) fail("File size should not exceed 20 MB");
    $stored = bin2hex(random_bytes(16));
    if (!is_uploaded_file($f["tmp_name"][$i]) || file_put_contents($FILES_DIR . "/" . $stored . ".php", FILE_GUARD . file_get_contents($f["tmp_name"][$i])) === false) fail("Could not upload " . $name);
    q("INSERT INTO service_appointment_attachments (appointment_id, note_id, file_name, stored_name, size) VALUES (?, ?, ?, ?, ?)",
      [$appointment_id, $note_id, mb_substr(basename($name), 0, 255), $stored, $f["size"][$i]]);
    $names[] = basename($name);
  }
  return $names;
}
function add_note($appointment_id, $title, $body, $file_key) {
  $title = mb_substr(text($title), 0, 255);
  $body = mb_substr(text($body), 0, 5000);
  if ($body === "" && $title === "" && empty($_FILES[$file_key])) return;
  q("INSERT INTO service_appointment_notes (appointment_id, title, body) VALUES (?, ?, ?)", [$appointment_id, $title, $body]);
  store_uploads($file_key, $appointment_id, new_id());
  log_event($appointment_id, "Note created", $body !== "" ? $body : $title);
}

// the chosen service lines must belong to the work order; Service is mandatory when the work order has lines
function read_lines($in, $work_order_id, &$e) {
  global $uid;
  $all = array_map("intval", array_column(q("SELECT line_id FROM work_order_lines WHERE work_order_id = ? AND org_id = ? AND line_type = 'Service' AND item_id IS NOT NULL", [$work_order_id, $uid]), "line_id"));
  $ids = array_values(array_intersect($all, array_map("intval", (array) ($in["line_ids"] ?? []))));
  if ($all && !$ids) $e["service"] = "Service is mandatory";
  return $ids;
}
function save_lines($appointment_id, $ids) {
  q("DELETE FROM service_appointment_services WHERE appointment_id = ?", [$appointment_id]);
  foreach ($ids as $line) q("INSERT INTO service_appointment_services (appointment_id, line_id) VALUES (?, ?)", [$appointment_id, $line]);
}

// Summary, Type and Asset (create and edit)
function read_about($in, $contact_id, &$e) {
  global $TYPES;
  $summary = text($in["summary"] ?? "");
  if ($summary === "") $e["summary"] = "Summary is mandatory";
  elseif (mb_strlen($summary) > 255) $e["summary"] = "Maximum 255 are allowed";
  $type = text($in["type"] ?? "");
  if ($type !== "" && !in_array($type, $TYPES, true)) $e["type"] = "Choose a valid type";
  $asset = null;
  if (!empty($in["asset_id"])) {
    $asset = (int) $in["asset_id"];
    if (!in_array($asset, array_map("intval", array_column(contact_assets($contact_id), "asset_id")), true)) $e["asset"] = "Asset not found";
  }
  return [$summary, blank_null($type), $asset];
}

// the schedule fields (create and reschedule): returns [schedule_type, start, end, duration_min, assigned_to]
function read_schedule($in, &$e) {
  global $uid;
  $kind = ($in["schedule_type"] ?? "") === "All Day" ? "All Day" : "Time-bound";
  $start = $end = null;
  $duration = 0;
  if ($kind === "All Day") {
    $day = read_date($in["appointment_date"] ?? "", "Y-m-d");
    $duration = max(0, (int) ($in["duration_hr"] ?? 0)) * 60 + max(0, (int) ($in["duration_min"] ?? 0));
    if (!$day) $e["appointment_date"] = "Appointment Date is mandatory";
    if (!$duration) $e["duration"] = "Scheduled Duration is mandatory";
    elseif ($duration > 1440 || (int) ($in["duration_min"] ?? 0) > 59) $e["duration"] = "Enter valid time duration";
    if ($day) { $start = substr($day, 0, 10) . " 00:00:00"; $end = substr($day, 0, 10) . " 23:59:00"; }
  } else {
    $start = read_date($in["scheduled_start"] ?? "");
    $end = read_date($in["scheduled_end"] ?? "");
    if (!$start) $e["start"] = "Scheduled Start Time is mandatory";
    if (!$end) $e["end"] = "Scheduled End Time is mandatory";
    if ($start && $end) {
      if (strtotime($end) <= strtotime($start)) $e["end"] = "Scheduled End Time should be after Scheduled Start Time";
      $duration = (int) ((strtotime($end) - strtotime($start)) / 60);
    }
  }
  $assigned = null;
  if (!empty($in["assigned_to"])) {
    // the service resource is an active workforce user of the organization
    $found = q("SELECT user_id FROM users WHERE user_id = ? AND org_id = ? AND status = 'Active'", [(int) $in["assigned_to"], $uid]);
    if (!$found) $e["resource"] = "Service resource not found";
    else $assigned = (int) $found[0]["user_id"];
  }
  return [$kind, $start, $end, $duration, $assigned];
}

// the columns every list row and the detail page need
$SELECT = "SELECT a.*, COALESCE(a.summary, w.summary) AS summary, w.work_order_no AS work_order_number, c.full_name AS contact_name, c.email AS contact_email,
    c.phone AS contact_phone, c.mobile AS contact_mobile, r.full_name AS resource_name, r.email AS resource_email, s.name AS asset_name,
    TRIM(CONCAT(COALESCE(o.first_name, ''), ' ', COALESCE(o.last_name, ''))) AS owner_name, o.email AS owner_email,
    ad.address_name, ad.street_1, ad.street_2, ad.city, ad.state, ad.zip_code, ad.country
  FROM service_appointments a
  JOIN work_orders w ON w.work_order_id = a.work_order_id
  JOIN contacts c ON c.contact_id = a.contact_id
  JOIN users o ON o.org_id = a.org_id AND o.is_org_admin = 1
  LEFT JOIN user_names r ON r.user_id = a.assigned_to
  LEFT JOIN assets s ON s.asset_id = a.asset_id
  LEFT JOIN addresses ad ON ad.address_id = a.service_address_id";

$action = $_GET["action"] ?? "";
require_once __DIR__ . "/../../includes/permission_gate.php";
perm_gate($uid, $me, "service_appointments", $action);

// file download is the only GET that returns something other than json
if ($action === "download") {
  $rows = q("SELECT f.* FROM service_appointment_attachments f JOIN service_appointments a ON a.appointment_id = f.appointment_id
    WHERE f.attachment_id = ? AND a.org_id = ? AND a.deleted_at IS NULL", [(int) ($_GET["id"] ?? 0), $uid]);
  $path = $rows ? $FILES_DIR . "/" . $rows[0]["stored_name"] . ".php" : "";
  if (!$rows || !is_file($path)) { http_response_code(404); exit("File not found"); }
  $data = substr(file_get_contents($path), strlen(FILE_GUARD));
  header("Content-Type: application/octet-stream");
  header("Content-Disposition: attachment; filename*=UTF-8''" . rawurlencode($rows[0]["file_name"]));
  header("Content-Length: " . strlen($data));
  echo $data;
  exit;
}

$writes = ["save", "edit", "reschedule", "delete", "status", "work_order_save", "note_save", "file_upload", "file_delete"];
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
    // every appointment comes at once, the page filters, sorts and pages them itself
    $rows = q($SELECT . " WHERE a.org_id = ? AND a.deleted_at IS NULL ORDER BY a.appointment_id DESC LIMIT 5000", [$uid]);
    respond(["success" => true, "rows" => $rows]);

  case "get":
    $a = own_appointment($_GET["id"] ?? 0);
    $id = $a["appointment_id"];
    $rows = q($SELECT . " WHERE a.appointment_id = ?", [$id]);
    $mine = array_map("intval", array_column(q("SELECT line_id FROM service_appointment_services WHERE appointment_id = ?", [$id]), "line_id"));
    $lines = array_values(array_filter(service_lines($a["work_order_id"]), function ($l) use ($mine) { return in_array((int) $l["line_id"], $mine, true); }));
    respond(["success" => true, "appointment" => $rows[0], "services" => $lines, "next" => $NEXT[$a["status"]],
      "all_services" => service_lines($a["work_order_id"]), "assets" => contact_assets($a["contact_id"]),
      "notes" => q("SELECT note_id, title, body, created_at FROM service_appointment_notes WHERE appointment_id = ? ORDER BY note_id DESC", [$id]),
      "files" => q("SELECT attachment_id, note_id, file_name, size, created_at FROM service_appointment_attachments WHERE appointment_id = ? ORDER BY attachment_id DESC", [$id]),
      "timeline" => q("SELECT title, detail, created_at FROM service_appointment_timeline WHERE appointment_id = ? ORDER BY event_id DESC", [$id])]);

  case "work_orders":
    // the lookup lists only new work orders, like Zoho does ("Only new work orders will be listed here")
    $search = "%" . text($_GET["search"] ?? "") . "%";
    $by = $_GET["by"] ?? "Name";
    if ($by === "Company") $search_sql = "? = '%%'";       // Companies does not exist yet, so only an empty search matches
    elseif ($by === "Contact") $search_sql = "c.full_name LIKE ?";
    else $search_sql = "CONCAT(w.work_order_no, ' ', w.summary) LIKE ?";
    $rows = q("SELECT w.work_order_id, w.work_order_no AS work_order_number, w.summary, w.priority, w.type, c.full_name AS contact_name
      FROM work_orders w JOIN contacts c ON c.contact_id = w.contact_id
      WHERE w.org_id = ? AND w.status = 'New' AND $search_sql
      ORDER BY w.work_order_id DESC LIMIT 50", [$uid, $search]);
    respond(["success" => true, "rows" => $rows]);

  case "work_order":
    $w = own_work_order($_GET["id"] ?? 0);
    $w["work_order_number"] = $w["work_order_no"];   // the page's name for it
    respond(["success" => true, "work_order" => $w, "services" => service_lines($w["work_order_id"]), "assets" => contact_assets($w["contact_id"])]);

  case "lookups":
    // the choices of the Create Work Order form
    respond(["success" => true,
      "contacts" => q("SELECT contact_id, full_name, email, phone, mobile, service_address_id, billing_address_id FROM contacts WHERE org_id = ? AND deleted_at IS NULL ORDER BY full_name LIMIT 500", [$uid]),
      "services" => q("SELECT item_id, name, duration_min FROM catalog_items WHERE org_id = ? AND type = 'Service' ORDER BY name LIMIT 500", [$uid])]);

  case "contact_data":
    $c = own_contact($_GET["contact_id"] ?? 0);
    respond(["success" => true, "assets" => contact_assets($c["contact_id"]),
      "addresses" => q("SELECT address_id, address_name, street_1, street_2, city, state, zip_code, country FROM addresses
        WHERE contact_id = ? AND org_id = ? AND deleted_at IS NULL ORDER BY address_id", [$c["contact_id"], $uid])]);

  case "resources":
    respond(["success" => true, "rows" => q("SELECT user_id AS id, full_name FROM user_names WHERE org_id = ? AND status = 'Active' ORDER BY full_name", [$uid])]);

  case "work_order_save":
    $e = [];
    $summary = text($in["summary"] ?? "");
    if ($summary === "") $e["summary"] = "Summary is mandatory";
    elseif (mb_strlen($summary) > 255) $e["summary"] = "Maximum 255 are allowed";
    $priority = text($in["priority"] ?? "");
    if ($priority !== "" && !in_array($priority, $PRIORITIES, true)) $e["priority"] = "Choose a valid priority";
    $type = text($in["type"] ?? "");
    if (!in_array($type, $TYPES, true)) $e["type"] = "Type is mandatory";
    $dates = [];
    foreach (["due_date", "preferred_date_1", "preferred_date_2"] as $f) {
      $v = read_date($in[$f] ?? "", "Y-m-d");
      if ($v === false) $e[$f] = "Enter a valid date";
      $dates[$f] = $v ? substr($v, 0, 10) : null;
    }
    $note = text($in["preference_note"] ?? "");
    if (mb_strlen($note) > 2000) $e["preference_note"] = "Maximum 2000 are allowed";
    $c = empty($in["contact_id"]) ? null : own_contact($in["contact_id"]);
    if (!$c) $e["contact"] = "Contact is mandatory";
    $addresses = [];
    foreach (["service_address_id" => "Service Address", "billing_address_id" => "Billing Address"] as $f => $label) {
      $found = $c && !empty($in[$f]) ? q("SELECT address_id FROM addresses WHERE address_id = ? AND contact_id = ? AND org_id = ? AND deleted_at IS NULL", [(int) $in[$f], $c["contact_id"], $uid]) : [];
      if (!$found) $e[$f] = $label . " is mandatory";
      else $addresses[$f] = (int) $found[0]["address_id"];
    }
    $asset = null;
    if ($c && !empty($in["asset_id"])) {
      $asset = (int) $in["asset_id"];
      if (!in_array($asset, array_map("intval", array_column(contact_assets($c["contact_id"]), "asset_id")), true)) $e["asset"] = "Asset not found";
    }
    $lines = [];
    foreach ((array) ($in["services"] ?? []) as $line) {
      if (empty($line["item_id"])) continue;
      $item = q("SELECT item_id FROM catalog_items WHERE item_id = ? AND org_id = ? AND type = 'Service'", [(int) $line["item_id"], $uid]);
      $qty = (float) ($line["quantity"] ?? 0);
      if (!$item || $qty <= 0 || $qty > 99999) $e["services"] = "Enter a service and a quantity greater than 0";
      else $lines[] = [(int) $item[0]["item_id"], $qty];
    }
    if ($e) fail("Please fix the highlighted fields", $e);

    // the Work Order itself is created by the Work Orders module (ERP/includes/work_order_api.php)
    $svc = q("SELECT * FROM addresses WHERE address_id = ? AND org_id = ?", [$addresses["service_address_id"], $uid]);
    $bill = q("SELECT * FROM addresses WHERE address_id = ? AND org_id = ?", [$addresses["billing_address_id"], $uid]);
    $wo_lines = [];
    foreach ($lines as $l) $wo_lines[] = ["line_type" => "Service", "item_id" => $l[0], "qty" => $l[1]];
    $id = create_work_order_from($uid, "", 0, [
      "summary" => $summary, "type" => $type, "priority" => blank_null($priority), "due_date" => $dates["due_date"],
      "company_id" => $c["company_id"] ?? null, "contact_id" => $c["contact_id"], "email" => $c["email"] ?? null, "phone" => $c["phone"] ?? null, "mobile" => $c["mobile"] ?? null,
      "asset_id" => $asset, "service_address" => bridge_address_text($svc[0] ?? null), "billing_address" => bridge_address_text($bill[0] ?? null),
      "service_address_id" => $addresses["service_address_id"], "billing_address_id" => $addresses["billing_address_id"],
      "preferred_date_1" => $dates["preferred_date_1"], "preferred_date_2" => $dates["preferred_date_2"], "preference_note" => blank_null($note), "lines" => $wo_lines]);
    respond(["success" => true, "id" => $id, "message" => "Work Order created successfully"]);

  case "save":
    if (empty($in["work_order_id"])) fail("Choose a work order first");
    $wo = own_work_order($in["work_order_id"]);
    if ($wo["status"] !== "New") fail("Only new work orders can be used");
    $e = [];
    $lines = read_lines($in, $wo["work_order_id"], $e);
    list($summary, $type, $asset) = read_about($in, $wo["contact_id"], $e);
    list($kind, $start, $end, $duration, $assigned) = read_schedule($in, $e);
    $due = read_date($in["due_date"] ?? "", "Y-m-d");
    if ($due === false) $e["due_date"] = "Enter a valid date";
    $dispatch = !empty($in["dispatch"]);
    if ($dispatch && !$assigned) $e["resource"] = "Service Resource is mandatory";
    if ($e) fail("Please fix the highlighted fields", $e);
    if (!empty($in["check"])) respond(["success" => true]);   // the page asks to confirm before it saves

    $conn->begin_transaction();
    // numbers run AP-1, AP-2 ... inside one account
    $n = (int) q("SELECT COUNT(*) AS n FROM service_appointments WHERE org_id = ?", [$uid])[0]["n"] + 1;
    q("INSERT INTO service_appointments (org_id, appointment_number, work_order_id, contact_id, company_id, service_address_id, assigned_to, status, summary, type, asset_id,
         schedule_type, scheduled_start, scheduled_end, duration_min, due_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [$uid, "AP-" . $n, $wo["work_order_id"], $wo["contact_id"], $wo["company_id"], $wo["service_address_id"], $assigned, $dispatch ? "Dispatched" : "Scheduled",
       $summary, $type, $asset, $kind, $start, $end, $duration, $due]);
    $id = new_id();
    save_lines($id, $lines);
    log_event($id, "Service Appointment created");
    foreach (array_slice((array) ($in["notes"] ?? []), 0, 10) as $i => $note) add_note($id, $note["title"] ?? "", $note["body"] ?? "", "note_files_" . (int) $i);
    foreach (store_uploads("files", $id) as $name) log_event($id, "Attachment added", $name);
    if ($dispatch) log_event($id, "Status updated to Dispatched");
    $conn->commit();
    // after the commit: the Work Orders module uses its own connection, which would wait on the rows this transaction holds
    bridge_wo_status($uid, (int) $wo["work_order_id"], "Scheduled Appointment");
    respond(["success" => true, "id" => $id, "message" => $dispatch ? "Service Appointment scheduled and dispatched" : "Service Appointment scheduled"]);

  case "edit":
    $a = own_appointment($in["appointment_id"] ?? 0);
    $e = [];
    $lines = read_lines($in, $a["work_order_id"], $e);
    list($summary, $type, $asset) = read_about($in, $a["contact_id"], $e);
    if ($e) fail("Please fix the highlighted fields", $e);
    q("UPDATE service_appointments SET summary = ?, type = ?, asset_id = ? WHERE appointment_id = ? AND org_id = ?", [$summary, $type, $asset, $a["appointment_id"], $uid]);
    save_lines($a["appointment_id"], $lines);
    log_event($a["appointment_id"], "Service Appointment details updated");
    respond(["success" => true, "message" => "Service Appointment updated successfully"]);

  case "reschedule":
    $a = own_appointment($in["appointment_id"] ?? 0);
    if ($a["status"] === "Completed") fail("A completed appointment cannot be rescheduled");
    $e = [];
    list($kind, $start, $end, $duration, $assigned) = read_schedule($in, $e);
    $asset = null;
    if (!empty($in["asset_id"])) {
      $asset = (int) $in["asset_id"];
      if (!in_array($asset, array_map("intval", array_column(contact_assets($a["contact_id"]), "asset_id")), true)) $e["asset"] = "Asset not found";
    }
    if (!$assigned && !isset($e["resource"])) $e["resource"] = "Service Resource is mandatory";
    if ($e) fail("Please fix the highlighted fields", $e);
    q("UPDATE service_appointments SET status = 'Scheduled', schedule_type = ?, scheduled_start = ?, scheduled_end = ?, duration_min = ?, assigned_to = ?, asset_id = ?, actual_start = NULL, actual_end = NULL
       WHERE appointment_id = ? AND org_id = ?", [$kind, $start, $end, $duration, $assigned, $asset, $a["appointment_id"], $uid]);
    log_event($a["appointment_id"], "Service Appointment rescheduled", nice_time($start) . " to " . nice_time($end));
    respond(["success" => true, "message" => "Service Appointment rescheduled"]);

  case "status":
    $a = own_appointment($in["appointment_id"] ?? 0);
    $to = text($in["status"] ?? "");
    if (!in_array($to, $NEXT[$a["status"]], true)) fail("An appointment that is " . $a["status"] . " cannot be changed to " . $to);
    if ($to === "Dispatched" && !$a["assigned_to"]) fail("Assign a service resource before dispatching");
    $reason = text($in["reason"] ?? "");
    if (($to === "Cancelled" || $to === "Terminated") && $reason === "") fail("Please fix the highlighted fields", ["reason" => "Notes is mandatory"]);
    $set = "status = ?";
    if ($to === "In Progress") $set .= ", actual_start = IFNULL(actual_start, NOW())";
    if ($to === "Completed") $set .= ", actual_end = NOW()";
    q("UPDATE service_appointments SET $set WHERE appointment_id = ? AND org_id = ?", [$to, $a["appointment_id"], $uid]);
    log_event($a["appointment_id"], "Status updated to " . $to, $reason === "" ? null : $reason);
    if ($to === "In Progress") bridge_wo_status($uid, (int) $a["work_order_id"], "In Progress");
    if ($to === "Completed" && !empty($in["complete_work_order"])) bridge_wo_status($uid, (int) $a["work_order_id"], "Completed");
    respond(["success" => true, "message" => "Status updated to " . $to]);

  case "note_save":
    $a = own_appointment($in["appointment_id"] ?? 0);
    if (text($in["body"] ?? "") === "" && text($in["title"] ?? "") === "" && empty($_FILES["files"])) fail("Please fix the highlighted fields", ["body" => "Enter a note"]);
    add_note($a["appointment_id"], $in["title"] ?? "", $in["body"] ?? "", "files");
    respond(["success" => true, "message" => "Note added successfully"]);

  case "file_upload":
    $a = own_appointment($in["appointment_id"] ?? 0);
    $names = store_uploads("files", $a["appointment_id"]);
    if (!$names) fail("Choose a file");
    foreach ($names as $name) log_event($a["appointment_id"], "Attachment added", $name);
    respond(["success" => true, "message" => "Attachment added successfully"]);

  case "file_delete":
    $a = own_appointment($in["appointment_id"] ?? 0);
    $rows = q("SELECT * FROM service_appointment_attachments WHERE attachment_id = ? AND appointment_id = ?", [(int) ($in["attachment_id"] ?? 0), $a["appointment_id"]]);
    if (!$rows) fail("File not found");
    q("DELETE FROM service_appointment_attachments WHERE attachment_id = ?", [$rows[0]["attachment_id"]]);
    $path = $FILES_DIR . "/" . $rows[0]["stored_name"] . ".php";
    if (is_file($path)) unlink($path);
    respond(["success" => true, "message" => "Attachment deleted successfully"]);

  case "delete":
    $ids = $in["ids"] ?? [];
    if (!is_array($ids) || !$ids) fail("Nothing selected");
    $n = 0;
    foreach ($ids as $id) {
      $a = own_appointment($id);
      q("UPDATE service_appointments SET deleted_at = NOW() WHERE appointment_id = ? AND org_id = ?", [$a["appointment_id"], $uid]);
      // a work order with no appointment left can get one again
      $open = q("SELECT 1 FROM work_orders w WHERE w.work_order_id = ? AND w.org_id = ? AND w.status IN ('Scheduled Appointment', 'In Progress')
        AND NOT EXISTS (SELECT 1 FROM service_appointments WHERE work_order_id = w.work_order_id AND deleted_at IS NULL)", [$a["work_order_id"], $uid]);
      if ($open) bridge_wo_status($uid, (int) $a["work_order_id"], "New");
      $n++;
    }
    respond(["success" => true, "message" => $n === 1 ? "Record Deleted Successfully" : $n . " Records Deleted Successfully"]);

  default:
    fail("Unknown request");
  }
} catch (Throwable $ex) {
  error_log("service_appointments: " . $ex->getMessage());
  fail("Something went wrong, please try again");
}
