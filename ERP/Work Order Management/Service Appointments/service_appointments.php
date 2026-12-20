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

if (empty($_SESSION["user_id"])) {
  respond(["success" => false, "signed_in" => false, "message" => "Session expired, please sign in again"]);
}
$uid = (int) $_SESSION["user_id"];
session_write_close();

require "../../../DB/db.php";
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

$STATUSES = ["Scheduled", "Dispatched", "In Progress", "Completed", "Cannot Complete", "Cancelled"];
$PRIORITIES = ["Low", "Medium", "High"];
// which status a status button may move an appointment to
$NEXT = [
  "Scheduled" => ["Dispatched", "In Progress", "Cancelled"],
  "Dispatched" => ["In Progress", "Cannot Complete", "Cancelled"],
  "In Progress" => ["Completed", "Cannot Complete"],
  "Completed" => [],
  "Cannot Complete" => ["Scheduled"],
  "Cancelled" => ["Scheduled"]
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

// "2026-12-20T09:30" (from the browser) -> "2026-12-20 09:30:00", or null when empty, or false when not a date
function read_date($v) {
  $v = text($v);
  if ($v === "") return null;
  $d = DateTime::createFromFormat("Y-m-d\TH:i", substr(str_replace(" ", "T", $v), 0, 16));
  return $d ? $d->format("Y-m-d H:i:s") : false;
}

function own_appointment($id) {
  global $uid;
  $rows = q("SELECT * FROM service_appointments WHERE appointment_id = ? AND signup_id = ? AND deleted_at IS NULL", [(int) $id, $uid]);
  if (!$rows) fail("Service appointment not found");
  return $rows[0];
}
function own_work_order($id) {
  global $uid;
  $rows = q("SELECT * FROM work_orders WHERE work_order_id = ? AND signup_id = ? AND deleted_at IS NULL", [(int) $id, $uid]);
  if (!$rows) fail("Work order not found");
  return $rows[0];
}
function own_contact($id) {
  global $uid;
  $rows = q("SELECT * FROM contacts WHERE contact_id = ? AND signup_id = ? AND deleted_at IS NULL", [(int) $id, $uid]);
  if (!$rows) fail("Contact not found");
  return $rows[0];
}
function log_event($appointment_id, $title, $detail = null) {
  q("INSERT INTO service_appointment_timeline (appointment_id, title, detail) VALUES (?, ?, ?)",
    [$appointment_id, mb_substr($title, 0, 255), $detail === null ? null : mb_substr($detail, 0, 1000)]);
}

// the columns every list row and the detail page need
$SELECT = "SELECT a.*, w.work_order_number, w.summary AS work_order_summary, c.full_name AS contact_name, c.email AS contact_email,
    c.phone AS contact_phone, c.mobile AS contact_mobile, r.full_name AS resource_name,
    ad.address_name, ad.street_1, ad.street_2, ad.city, ad.state, ad.zip_code, ad.country
  FROM service_appointments a
  JOIN work_orders w ON w.work_order_id = a.work_order_id
  JOIN contacts c ON c.contact_id = a.contact_id
  LEFT JOIN signup r ON r.signup_id = a.assigned_to
  LEFT JOIN addresses ad ON ad.address_id = a.service_address_id";

$action = $_GET["action"] ?? "";

$writes = ["save", "delete", "status", "work_order_save"];
if (in_array($action, $writes, true)) {
  // a custom header cannot be sent cross-site without a preflight, which blocks forged requests
  if ($_SERVER["REQUEST_METHOD"] !== "POST" || ($_SERVER["HTTP_X_REQUESTED_WITH"] ?? "") !== "XMLHttpRequest") fail("Invalid request");
}
$in = json_decode($_POST["data"] ?? "{}", true);
if (!is_array($in)) $in = [];

try {
  switch ($action) {

  case "me":
    $u = q("SELECT s.full_name, s.email, b.business_name FROM signup s LEFT JOIN business b ON b.signup_id = s.signup_id WHERE s.signup_id = ?", [$uid]);
    if (!$u) fail("Account not found");
    respond(["success" => true, "user" => $u[0] + ["id" => $uid]]);

  case "list":
    // every appointment comes at once, the page filters, sorts and pages them itself
    $rows = q($SELECT . " WHERE a.signup_id = ? AND a.deleted_at IS NULL ORDER BY a.appointment_id DESC LIMIT 5000", [$uid]);
    respond(["success" => true, "rows" => $rows]);

  case "get":
    $a = own_appointment($_GET["id"] ?? 0);
    $rows = q($SELECT . " WHERE a.appointment_id = ?", [$a["appointment_id"]]);
    respond(["success" => true, "appointment" => $rows[0], "next" => $NEXT[$a["status"]],
      "timeline" => q("SELECT title, detail, created_at FROM service_appointment_timeline WHERE appointment_id = ? ORDER BY event_id DESC", [$a["appointment_id"]])]);

  case "work_orders":
    // the lookup lists only new work orders, like Zoho does ("Only new work orders will be listed here")
    $search = "%" . text($_GET["search"] ?? "") . "%";
    $rows = q("SELECT w.work_order_id, w.work_order_number, w.summary, w.priority, w.contact_id, w.service_address_id, c.full_name AS contact_name
      FROM work_orders w JOIN contacts c ON c.contact_id = w.contact_id
      WHERE w.signup_id = ? AND w.deleted_at IS NULL AND w.status = 'New' AND (w.summary LIKE ? OR w.work_order_number LIKE ?)
      ORDER BY w.work_order_id DESC LIMIT 50", [$uid, $search, $search]);
    respond(["success" => true, "rows" => $rows]);

  case "contacts":
    $rows = q("SELECT contact_id, full_name, email FROM contacts WHERE signup_id = ? AND deleted_at IS NULL ORDER BY full_name LIMIT 500", [$uid]);
    respond(["success" => true, "rows" => $rows]);

  case "addresses":
    $c = own_contact($_GET["contact_id"] ?? 0);
    $rows = q("SELECT address_id, address_name, street_1, street_2, city, state, zip_code, country FROM addresses
      WHERE contact_id = ? AND signup_id = ? AND deleted_at IS NULL ORDER BY address_id", [$c["contact_id"], $uid]);
    respond(["success" => true, "rows" => $rows, "service_address_id" => $c["service_address_id"]]);

  case "resources":
    // the account owner is the only service resource until the Users module exists
    respond(["success" => true, "rows" => q("SELECT signup_id AS id, full_name FROM signup WHERE signup_id = ?", [$uid])]);

  case "work_order_save":
    $e = [];
    $summary = text($in["summary"] ?? "");
    if ($summary === "") $e["summary"] = "Summary is mandatory";
    elseif (mb_strlen($summary) > 255) $e["summary"] = "Use at most 255 characters";
    $priority = text($in["priority"] ?? "");
    if ($priority !== "" && !in_array($priority, $PRIORITIES, true)) $e["priority"] = "Choose a valid priority";
    if (empty($in["contact_id"])) $e["contact_id"] = "Contact is mandatory";
    $address_id = null;
    if (!$e) {
      $c = own_contact($in["contact_id"]);
      if (!empty($in["service_address_id"])) {
        $ad = q("SELECT address_id FROM addresses WHERE address_id = ? AND contact_id = ? AND signup_id = ? AND deleted_at IS NULL", [(int) $in["service_address_id"], $c["contact_id"], $uid]);
        if (!$ad) $e["service_address_id"] = "Address not found";
        else $address_id = (int) $ad[0]["address_id"];
      } else {
        $address_id = $c["service_address_id"];
      }
    }
    if ($e) fail("Please fix the highlighted fields", $e);
    q("INSERT INTO work_orders (signup_id, summary, contact_id, service_address_id, priority) VALUES (?, ?, ?, ?, ?)",
      [$uid, $summary, (int) $in["contact_id"], $address_id, blank_null($priority)]);
    $id = new_id();
    q("UPDATE work_orders SET work_order_number = ? WHERE work_order_id = ?", ["WO-" . $id, $id]);
    respond(["success" => true, "id" => $id, "message" => "Work order created"]);

  case "save":
    $id = (int) ($in["appointment_id"] ?? 0);
    $old = $id ? own_appointment($id) : null;
    $e = [];

    // the work order is chosen once, when the appointment is created
    $wo = null;
    if ($old) $wo = own_work_order($old["work_order_id"]);
    elseif (empty($in["work_order_id"])) fail("Choose a work order first");
    else $wo = own_work_order($in["work_order_id"]);

    $start = read_date($in["scheduled_start"] ?? "");
    $end = read_date($in["scheduled_end"] ?? "");
    $earliest = read_date($in["earliest_start"] ?? "");
    $due = read_date($in["due_date"] ?? "");
    foreach (["scheduled_start" => $start, "scheduled_end" => $end, "earliest_start" => $earliest, "due_date" => $due] as $f => $v) {
      if ($v === false) $e[$f] = "Enter a valid date and time";
    }
    if ($start === null && !isset($e["scheduled_start"])) $e["scheduled_start"] = "Scheduled Start Time is mandatory";
    if ($end === null && !isset($e["scheduled_end"])) $e["scheduled_end"] = "Scheduled End Time is mandatory";
    if (!$e && strtotime($end) <= strtotime($start)) $e["scheduled_end"] = "Scheduled End Time should be after Scheduled Start Time";
    if (!$e && $earliest !== null && $due !== null && strtotime($due) < strtotime($earliest)) $e["due_date"] = "Due Date should not be before Earliest Start Time";

    $assigned = null;
    if (!empty($in["assigned_to"])) {
      if ((int) $in["assigned_to"] !== $uid) $e["assigned_to"] = "Service resource not found";
      else $assigned = $uid;
    }
    $address_id = null;
    if (!empty($in["service_address_id"])) {
      $ad = q("SELECT address_id FROM addresses WHERE address_id = ? AND contact_id = ? AND signup_id = ? AND deleted_at IS NULL", [(int) $in["service_address_id"], $wo["contact_id"], $uid]);
      if (!$ad) $e["service_address_id"] = "Address not found";
      else $address_id = (int) $ad[0]["address_id"];
    }
    $description = text($in["description"] ?? "");
    if (mb_strlen($description) > 5000) $e["description"] = "Use at most 5000 characters";
    if ($e) fail("Please fix the highlighted fields", $e);

    if ($old) {
      q("UPDATE service_appointments SET service_address_id = ?, assigned_to = ?, scheduled_start = ?, scheduled_end = ?, earliest_start = ?, due_date = ?, description = ?
         WHERE appointment_id = ? AND signup_id = ?", [$address_id, $assigned, $start, $end, $earliest, $due, blank_null($description), $id, $uid]);
      log_event($id, "Service appointment updated");
      respond(["success" => true, "id" => $id, "message" => "Service appointment updated"]);
    }
    q("INSERT INTO service_appointments (signup_id, work_order_id, contact_id, service_address_id, assigned_to, scheduled_start, scheduled_end, earliest_start, due_date, description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [$uid, $wo["work_order_id"], $wo["contact_id"], $address_id ?? $wo["service_address_id"], $assigned, $start, $end, $earliest, $due, blank_null($description)]);
    $id = new_id();
    q("UPDATE service_appointments SET appointment_number = ? WHERE appointment_id = ?", ["SA-" . $id, $id]);
    // the work order moves on once it has an appointment
    q("UPDATE work_orders SET status = 'In Progress' WHERE work_order_id = ?", [$wo["work_order_id"]]);
    log_event($id, "Service appointment created", "From work order " . $wo["work_order_number"]);
    respond(["success" => true, "id" => $id, "message" => "Service appointment created"]);

  case "status":
    $a = own_appointment($in["appointment_id"] ?? 0);
    $to = text($in["status"] ?? "");
    if (!in_array($to, $NEXT[$a["status"]], true)) fail("An appointment that is " . $a["status"] . " cannot be changed to " . $to);
    if ($to === "Dispatched" && !$a["assigned_to"]) fail("Assign a service resource before dispatching");
    $set = "status = ?";
    if ($to === "In Progress") $set .= ", actual_start = IFNULL(actual_start, NOW())";
    if ($to === "Completed" || $to === "Cannot Complete") $set .= ", actual_end = NOW()";
    q("UPDATE service_appointments SET $set WHERE appointment_id = ? AND signup_id = ?", [$to, $a["appointment_id"], $uid]);
    log_event($a["appointment_id"], "Status changed", $a["status"] . " to " . $to);
    if ($to === "Completed") q("UPDATE work_orders SET status = 'Completed' WHERE work_order_id = ? AND NOT EXISTS (SELECT 1 FROM service_appointments WHERE work_order_id = ? AND deleted_at IS NULL AND status IN ('Scheduled', 'Dispatched', 'In Progress'))", [$a["work_order_id"], $a["work_order_id"]]);
    respond(["success" => true, "message" => "Status changed to " . $to]);

  case "delete":
    $ids = $in["ids"] ?? [];
    if (!is_array($ids) || !$ids) fail("Nothing selected");
    $n = 0;
    foreach ($ids as $id) {
      $a = own_appointment($id);
      q("UPDATE service_appointments SET deleted_at = NOW() WHERE appointment_id = ? AND signup_id = ?", [$a["appointment_id"], $uid]);
      // a work order with no appointment left can get one again
      q("UPDATE work_orders SET status = 'New' WHERE work_order_id = ? AND status = 'In Progress' AND NOT EXISTS (SELECT 1 FROM service_appointments WHERE work_order_id = ? AND deleted_at IS NULL)", [$a["work_order_id"], $a["work_order_id"]]);
      $n++;
    }
    respond(["success" => true, "message" => $n === 1 ? "Service appointment deleted" : $n . " service appointments deleted"]);

  default:
    fail("Unknown request");
  }
} catch (Throwable $ex) {
  fail("Something went wrong, please try again");
}
