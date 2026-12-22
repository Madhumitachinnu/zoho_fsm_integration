<?php
// backend of Work Order Management > Dispatch Console
// It works on the tables made by ../../Work Order Management/Service Appointments/service_appointments.sql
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

// run a prepared statement, every value is bound
function q($sql, $params = []) {
  global $conn;
  $st = $conn->prepare($sql);
  if ($params) $st->bind_param(str_repeat("s", count($params)), ...$params);
  $st->execute();
  $res = $st->get_result();
  return $res === false ? [] : $res->fetch_all(MYSQLI_ASSOC);
}
function text($v) { return trim((string) ($v ?? "")); }

// "2026-12-20 09:30" or "2026-12-20T09:30" -> "2026-12-20 09:30:00", or false when it is not a date
function read_date($v) {
  $d = DateTime::createFromFormat("Y-m-d\TH:i", substr(str_replace(" ", "T", text($v)), 0, 16));
  return $d ? $d->format("Y-m-d H:i:s") : false;
}
function own_appointment($id) {
  global $uid;
  $rows = q("SELECT * FROM service_appointments WHERE appointment_id = ? AND signup_id = ? AND deleted_at IS NULL", [(int) $id, $uid]);
  if (!$rows) fail("Service appointment not found");
  return $rows[0];
}
function log_event($appointment_id, $title, $detail = null) {
  q("INSERT INTO service_appointment_timeline (appointment_id, title, detail) VALUES (?, ?, ?)",
    [$appointment_id, mb_substr($title, 0, 255), $detail === null ? null : mb_substr($detail, 0, 1000)]);
}

$action = $_GET["action"] ?? "";

if (in_array($action, ["schedule", "dispatch", "unassign"], true)) {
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

  case "resources":
    // the account owner is the only service resource until the Users module exists
    respond(["success" => true, "rows" => q("SELECT signup_id AS id, full_name, email FROM signup WHERE signup_id = ?", [$uid])]);

  case "appointments":
    // every appointment of the account, the page decides what to show for the chosen day
    $rows = q("SELECT a.appointment_id, a.appointment_number, a.status, a.assigned_to, a.scheduled_start, a.scheduled_end, a.description,
        w.work_order_number, w.summary AS work_order_summary, c.full_name AS contact_name, c.mobile AS contact_mobile, c.phone AS contact_phone,
        ad.address_name, ad.street_1, ad.street_2, ad.city, ad.state, ad.zip_code, ad.country, ad.latitude, ad.longitude
      FROM service_appointments a
      JOIN work_orders w ON w.work_order_id = a.work_order_id
      JOIN contacts c ON c.contact_id = a.contact_id
      LEFT JOIN addresses ad ON ad.address_id = a.service_address_id
      WHERE a.signup_id = ? AND a.deleted_at IS NULL ORDER BY a.scheduled_start LIMIT 5000", [$uid]);
    respond(["success" => true, "rows" => $rows]);

  case "schedule":
    // drag and drop: a new resource and / or a new time
    $a = own_appointment($in["appointment_id"] ?? 0);
    if (in_array($a["status"], ["Completed", "Cannot Complete", "Cancelled", "Terminated"], true)) fail("A " . strtolower($a["status"]) . " appointment cannot be rescheduled");
    $start = read_date($in["scheduled_start"] ?? "");
    $end = read_date($in["scheduled_end"] ?? "");
    if ($start === false || $end === false) fail("Enter a valid date and time");
    if (strtotime($end) <= strtotime($start)) fail("Scheduled End Time should be after Scheduled Start Time");
    $resource = (int) ($in["assigned_to"] ?? 0);
    if ($resource !== $uid) fail("Service resource not found");
    // one agent cannot be in two places at once
    $clash = q("SELECT appointment_number FROM service_appointments WHERE signup_id = ? AND assigned_to = ? AND appointment_id <> ? AND deleted_at IS NULL
      AND status NOT IN ('Completed', 'Cannot Complete', 'Cancelled', 'Terminated') AND scheduled_start < ? AND scheduled_end > ? LIMIT 1",
      [$uid, $resource, $a["appointment_id"], $end, $start]);
    if ($clash) fail("The service resource is already booked for " . $clash[0]["appointment_number"] . " at that time");
    q("UPDATE service_appointments SET assigned_to = ?, scheduled_start = ?, scheduled_end = ? WHERE appointment_id = ? AND signup_id = ?",
      [$resource, $start, $end, $a["appointment_id"], $uid]);
    log_event($a["appointment_id"], "Rescheduled from the Dispatch Console", "Now " . $start . " to " . $end);
    respond(["success" => true, "message" => "Service appointment scheduled"]);

  case "unassign":
    $a = own_appointment($in["appointment_id"] ?? 0);
    if ($a["status"] !== "Scheduled") fail("Only a scheduled appointment can be unassigned");
    q("UPDATE service_appointments SET assigned_to = NULL WHERE appointment_id = ? AND signup_id = ?", [$a["appointment_id"], $uid]);
    log_event($a["appointment_id"], "Service resource removed", "From the Dispatch Console");
    respond(["success" => true, "message" => "Service resource removed"]);

  case "dispatch":
    $a = own_appointment($in["appointment_id"] ?? 0);
    if ($a["status"] !== "Scheduled") fail("Only a scheduled appointment can be dispatched");
    if (!$a["assigned_to"]) fail("Assign a service resource before dispatching");
    q("UPDATE service_appointments SET status = 'Dispatched' WHERE appointment_id = ? AND signup_id = ?", [$a["appointment_id"], $uid]);
    log_event($a["appointment_id"], "Status changed", "Scheduled to Dispatched");
    respond(["success" => true, "message" => "Status changed to Dispatched"]);

  default:
    fail("Unknown request");
  }
} catch (Throwable $ex) {
  fail("Something went wrong, please try again");
}
