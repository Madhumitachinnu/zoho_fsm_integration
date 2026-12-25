<?php
// backend of Work Order Management > Dispatch Console
// It works on the tables made by ../../work_order_management/service_appointments/service_appointments.sql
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
  $rows = q("SELECT * FROM service_appointments WHERE appointment_id = ? AND org_id = ? AND deleted_at IS NULL", [(int) $id, $uid]);
  if (!$rows) fail("Service appointment not found");
  return $rows[0];
}
function log_event($appointment_id, $title, $detail = null) {
  q("INSERT INTO service_appointment_timeline (appointment_id, title, detail) VALUES (?, ?, ?)",
    [$appointment_id, mb_substr($title, 0, 255), $detail === null ? null : mb_substr($detail, 0, 1000)]);
}

// service lines with the tasks of each service
function services_of($sql, $id) {
  $rows = q($sql, [$id]);
  foreach ($rows as &$l) $l["tasks"] = q("SELECT task_id, name FROM catalog_service_tasks WHERE item_id = ? ORDER BY task_id", [$l["item_id"]]);
  return $rows;
}

$action = $_GET["action"] ?? "";
require_once __DIR__ . "/../../includes/permission_gate.php";
perm_gate($uid, $me, "dispatch_console", $action);

if (in_array($action, ["schedule", "dispatch", "unassign"], true)) {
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

  case "resources":
    // the service resources are the active workforce users of the organization, with what the Workforce module knows about them:
    // territories, skills, crew and approved time off (so a dispatcher sees who is away or who fits the job)
    $rows = q("SELECT user_id AS id, full_name, email FROM user_names WHERE org_id = ? AND status = 'Active' ORDER BY full_name", [$uid]);
    $group = function ($sql, $key = "name") use ($uid) {
      $out = [];
      foreach (q($sql, [$uid]) as $r) $out[(int) $r["user_id"]][] = $key === null ? $r : $r[$key];
      return $out;
    };
    $terr = $group("SELECT ut.user_id, t.name FROM user_territories ut JOIN territories t ON t.territory_id = ut.territory_id
      WHERE ut.org_id = ? AND (ut.start_dt IS NULL OR ut.start_dt <= NOW()) AND (ut.end_dt IS NULL OR ut.end_dt >= NOW()) ORDER BY t.name");
    $skills = $group("SELECT us.user_id, s.name FROM user_skills us JOIN skills s ON s.skill_id = us.skill_id WHERE us.org_id = ? ORDER BY s.name");
    $crews = $group("SELECT cm.user_id, c.name FROM crew_members cm JOIN crews c ON c.crew_id = cm.crew_id
      WHERE cm.org_id = ? AND c.is_active = 1 AND (cm.start_dt IS NULL OR cm.start_dt <= NOW()) AND (cm.end_dt IS NULL OR cm.end_dt >= NOW()) ORDER BY c.name");
    $off = $group("SELECT user_id, from_datetime, to_datetime FROM time_off WHERE org_id = ? AND to_datetime >= DATE_SUB(CURDATE(), INTERVAL 1 DAY) ORDER BY from_datetime", null);
    foreach ($rows as &$r) {
      $i = (int) $r["id"];
      $r["territories"] = $terr[$i] ?? [];
      $r["skills"] = $skills[$i] ?? [];
      $r["crews"] = $crews[$i] ?? [];
      $r["time_off"] = array_map(function ($o) { return [$o["from_datetime"], $o["to_datetime"]]; }, $off[$i] ?? []);
    }
    unset($r);
    respond(["success" => true, "rows" => $rows]);

  case "appointments":
    // every appointment of the account with its services and tasks, the page filters them
    $rows = q("SELECT a.appointment_id, a.appointment_number, a.status, a.assigned_to, a.scheduled_start, a.scheduled_end, a.schedule_type,
        a.duration_min, a.type, a.due_date, a.asset_id, a.actual_start, a.actual_end, a.created_at, a.work_order_id,
        COALESCE(a.summary, w.summary) AS summary, w.work_order_no AS work_order_number, w.preferred_date_1, w.preferred_date_2,
        c.full_name AS contact_name, ad.latitude, ad.longitude
      FROM service_appointments a
      JOIN work_orders w ON w.work_order_id = a.work_order_id
      JOIN contacts c ON c.contact_id = a.contact_id
      LEFT JOIN addresses ad ON ad.address_id = a.service_address_id
      WHERE a.org_id = ? AND a.deleted_at IS NULL ORDER BY a.scheduled_start LIMIT 2000", [$uid]);
    foreach ($rows as &$r) {
      $r["services"] = services_of("SELECT l.line_id, i.name, l.item_id FROM service_appointment_services s
        JOIN work_order_lines l ON l.line_id = s.line_id JOIN catalog_items i ON i.item_id = l.item_id
        WHERE s.appointment_id = ? ORDER BY l.line_id", $r["appointment_id"]);
    }
    respond(["success" => true, "rows" => $rows]);

  case "work_orders":
    $rows = q("SELECT w.work_order_id, w.work_order_no AS work_order_number, w.summary, w.status, w.type, w.priority, w.due_date, w.created_time AS created_at,
        w.preferred_date_1, w.preferred_date_2, w.preference_note, c.full_name AS contact_name, ad.latitude, ad.longitude
      FROM work_orders w
      JOIN contacts c ON c.contact_id = w.contact_id
      LEFT JOIN addresses ad ON ad.address_id = w.service_address_id
      WHERE w.org_id = ? ORDER BY w.work_order_id DESC LIMIT 2000", [$uid]);
    foreach ($rows as &$r) {
      $r["services"] = services_of("SELECT l.line_id, i.name, l.item_id FROM work_order_lines l
        JOIN catalog_items i ON i.item_id = l.item_id WHERE l.work_order_id = ? AND l.line_type = 'Service' ORDER BY l.line_id", $r["work_order_id"]);
    }
    respond(["success" => true, "rows" => $rows]);

  case "dispatch":
    $a = own_appointment($in["appointment_id"] ?? 0);
    if ($a["status"] !== "Scheduled") fail("Only a scheduled appointment can be dispatched");
    if (!$a["assigned_to"]) fail("Assign a service resource before dispatching");
    q("UPDATE service_appointments SET status = 'Dispatched' WHERE appointment_id = ? AND org_id = ?", [$a["appointment_id"], $uid]);
    log_event($a["appointment_id"], "Status changed", "Scheduled to Dispatched");
    respond(["success" => true, "message" => "Status changed to Dispatched"]);

  default:
    fail("Unknown request");
  }
} catch (Throwable $ex) {
  fail("Something went wrong, please try again");
}
