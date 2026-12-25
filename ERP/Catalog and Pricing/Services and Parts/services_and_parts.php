<?php
// backend of Catalog and Pricing > Services and Parts
session_start();
header("X-Content-Type-Options: nosniff");

function respond($data) {
  header("Content-Type: application/json");
  echo json_encode($data);
  exit;
}
function fail($message) { respond(["success" => false, "message" => $message]); }

if (empty($_SESSION["user_id"]) || empty($_SESSION["org_id"])) {
  respond(["success" => false, "signed_in" => false, "message" => "Session expired, please sign in again"]);
}
$uid = (int) ($_SESSION["org_id"] ?? 0);      // the organization (tenant): every row is filtered by it
$sid = (int) $_SESSION["user_id"];              // the signed-in account (signup)
$me = (int) ($_SESSION["fsm_user_id"] ?? 0);    // the workforce user acting inside the org (users.user_id)
session_write_close();

require "../../../DB/db.php";
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

$FILES_DIR = dirname(__DIR__, 3) . "/ERP/Settings/Attachments";
// saved files start with this line, so opening one directly by its URL shows nothing
const FILE_GUARD = '<?php exit; __halt_compiler();';
function read_saved($path) { return substr(file_get_contents($path), strlen(FILE_GUARD)); }
$UNITS = ["", "Box", "Carton", "Dozen", "Each", "Hours", "Impressions", "Lb", "M", "Pack", "Pages", "Pieces", "Quantity", "Reams", "Sheet", "Spiral Binder", "Sq Ft"];
$QTY_MODES = ["Manual", "Auto (Timesheet based)"];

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

function own_item($id) {
  global $uid;
  $rows = q("SELECT * FROM catalog_items WHERE item_id = ? AND org_id = ?", [(int) $id, $uid]);
  if (!$rows) fail("Record not found");
  return $rows[0];
}
function log_event($item_id, $message) {
  q("INSERT INTO catalog_timeline (item_id, message) VALUES (?, ?)", [$item_id, mb_substr($message, 0, 1000)]);
}
function remove_files($rows) {
  global $FILES_DIR;
  foreach ($rows as $r) {
    $path = $FILES_DIR . "/" . $r["stored_name"] . ".php";
    if (is_file($path)) unlink($path);
  }
}
function store_uploads($item_id, $note_id) {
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
    q("INSERT INTO catalog_attachments (item_id, note_id, file_name, stored_name, size) VALUES (?, ?, ?, ?, ?)",
      [$item_id, $note_id, mb_substr(basename($name), 0, 255), $stored, $f["size"][$i]]);
    $count++;
  }
  return $count;
}
function price_value($v) {
  if ($v === "" || $v === null) return 0;
  if (!is_numeric($v) || $v < 0 || $v > 9999999999999) fail("Please enter a valid amount");
  return round((float) $v, 2);
}

$action = $_GET["action"] ?? "";
require_once __DIR__ . "/../../includes/permission_gate.php";
perm_gate($uid, $me, "services_and_parts", $action);

// file download is the only GET that returns something other than json
if ($action === "download") {
  $rows = q("SELECT a.* FROM catalog_attachments a JOIN catalog_items i ON i.item_id = a.item_id WHERE a.attachment_id = ? AND i.org_id = ?", [(int) ($_GET["id"] ?? 0), $uid]);
  if (!$rows || !is_file($FILES_DIR . "/" . $rows[0]["stored_name"] . ".php")) { http_response_code(404); exit("File not found"); }
  header("Content-Type: application/octet-stream");
  header("Content-Disposition: attachment; filename*=UTF-8''" . rawurlencode($rows[0]["file_name"]));
  $data = read_saved($FILES_DIR . "/" . $rows[0]["stored_name"] . ".php");
  header("Content-Length: " . strlen($data));
  echo $data;
  exit;
}

$writes = ["item_save", "item_delete", "item_mass_update", "item_merge", "item_import", "note_save", "note_delete", "note_pin", "file_upload", "file_delete",
  "task_add", "jobsheet_create", "jobsheet_link", "jobsheet_unlink", "view_save", "view_delete"];
if (in_array($action, $writes, true)) {
  // a custom header cannot be sent cross-site without a preflight, which blocks forged requests
  if ($_SERVER["REQUEST_METHOD"] !== "POST" || ($_SERVER["HTTP_X_REQUESTED_WITH"] ?? "") !== "XMLHttpRequest") fail("Invalid request");
}
$in = json_decode($_POST["data"] ?? "{}", true) ?: [];

try {
  switch ($action) {

  case "me":
    $u = q("SELECT s.full_name, s.email, (SELECT name FROM organizations WHERE org_id = s.org_id) AS business_name, b.currency FROM signup s LEFT JOIN business b ON b.org_id = s.org_id WHERE s.signup_id = ?", [$sid]);
    if (!$u) fail("Account not found");
    respond(["success" => true, "user" => $u[0] + ["id" => $me]]);

  case "items":
    respond(["success" => true,
      "items" => q("SELECT * FROM catalog_items WHERE org_id = ? ORDER BY item_id DESC", [$uid]),
      "views" => q("SELECT * FROM catalog_views WHERE org_id = ? ORDER BY name", [$uid]),
      "jobSheets" => q("SELECT job_sheet_id, name FROM catalog_job_sheets WHERE org_id = ? ORDER BY name", [$uid])]);

  case "item":
    $item = own_item($_GET["id"] ?? 0);
    $id = $item["item_id"];
    respond(["success" => true, "item" => $item,
      "tasks" => q("SELECT * FROM catalog_service_tasks WHERE item_id = ? ORDER BY task_id", [$id]),
      "jobSheets" => q("SELECT j.job_sheet_id, j.name FROM catalog_job_sheets j JOIN catalog_item_job_sheets l ON l.job_sheet_id = j.job_sheet_id WHERE l.item_id = ? ORDER BY j.name", [$id]),
      "notes" => q("SELECT * FROM catalog_notes WHERE item_id = ? ORDER BY pinned DESC, note_id DESC", [$id]),
      "files" => q("SELECT attachment_id, note_id, file_name, size, created_at FROM catalog_attachments WHERE item_id = ? ORDER BY attachment_id DESC", [$id]),
      "timeline" => q("SELECT message, created_at FROM catalog_timeline WHERE item_id = ? ORDER BY event_id DESC", [$id])]);

  case "item_save":
    $id = (int) ($in["id"] ?? 0);
    $old = $id ? own_item($id) : null;
    $type = $old ? $old["type"] : (($in["type"] ?? "") === "Goods" ? "Goods" : "Service");
    $service = $type === "Service";
    $name = trim((string) ($in["name"] ?? ""));
    if ($name === "" || mb_strlen($name) > 255) fail("Name is mandatory");
    $unit = (string) ($in["unit"] ?? "");
    if (!in_array($unit, $UNITS, true)) fail("Please select a valid unit");
    $mode = $service ? (string) ($in["qty_mode"] ?? "") : "";
    if ($service && !in_array($mode, $QTY_MODES, true)) fail("Quantity Calculation Mode is mandatory");
    $desc = trim((string) ($in["description"] ?? ""));
    $sku = mb_substr(trim((string) ($in["sku"] ?? "")), 0, 100);
    $price = price_value($in["unit_price"] ?? "");
    $dur = $service ? max(0, min(1439, (int) ($in["duration_min"] ?? 0))) : 0;
    $tasks = $service ? (array) ($in["tasks"] ?? []) : [];
    foreach ($tasks as $t) if (trim((string) ($t["name"] ?? "")) === "") fail("Service Task Name is mandatory");

    $conn->begin_transaction();
    if ($old) {
      q("UPDATE catalog_items SET name = ?, description = ?, unit = ?, qty_mode = ?, unit_price = ?, sku = ?, duration_min = ?, modified_at = NOW() WHERE item_id = ?",
        [$name, $desc, $unit, $mode, $price, $sku, $dur, $id]);
      $labels = ["name" => "Name", "description" => "Description", "unit" => "Unit", "qty_mode" => "Quantity Calculation Mode", "unit_price" => "Unit Price", "sku" => "SKU", "duration_min" => "Duration"];
      $new = ["name" => $name, "description" => $desc, "unit" => $unit, "qty_mode" => $mode, "unit_price" => number_format($price, 2, ".", ""), "sku" => $sku, "duration_min" => (string) $dur];
      foreach ($new as $k => $v) {
        if ((string) $old[$k] !== $v) log_event($id, $labels[$k] . " was updated from " . ((string) $old[$k] === "" ? "blank value" : $old[$k]) . " to " . ($v === "" ? "blank value" : $v));
      }
    } else {
      q("INSERT INTO catalog_items (org_id, type, name, description, unit, qty_mode, unit_price, sku, duration_min) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [$uid, $type, $name, $desc, $unit, $mode, $price, $sku, $dur]);
      $id = new_id();
      log_event($id, ($service ? "Service" : "Part") . " created");
    }
    if ($service) {
      q("DELETE FROM catalog_service_tasks WHERE item_id = ?", [$id]);
      foreach ($tasks as $t) {
        q("INSERT INTO catalog_service_tasks (item_id, name, description, duration_min) VALUES (?, ?, ?, ?)",
          [$id, mb_substr(trim($t["name"]), 0, 255), trim((string) ($t["description"] ?? "")), max(0, min(1439, (int) ($t["duration_min"] ?? 0)))]);
      }
      q("DELETE FROM catalog_item_job_sheets WHERE item_id = ?", [$id]);
      foreach ((array) ($in["job_sheets"] ?? []) as $js) {
        q("INSERT IGNORE INTO catalog_item_job_sheets (item_id, job_sheet_id) SELECT ?, job_sheet_id FROM catalog_job_sheets WHERE job_sheet_id = ? AND org_id = ?", [$id, (int) $js, $uid]);
      }
    }
    $conn->commit();
    respond(["success" => true, "id" => $id]);

  case "item_delete":
    foreach ((array) ($in["ids"] ?? []) as $id) {
      own_item($id);
      $files = q("SELECT stored_name FROM catalog_attachments WHERE item_id = ?", [(int) $id]);
      q("DELETE FROM catalog_items WHERE item_id = ? AND org_id = ?", [(int) $id, $uid]);
      remove_files($files);
    }
    respond(["success" => true]);

  case "item_mass_update":
    $ids = array_values(array_unique(array_filter(array_map("intval", (array) ($in["ids"] ?? [])))));
    if (!$ids) fail("Select at least one record");
    $field = (string) ($in["field"] ?? "");
    $allowed = ["name" => "Name", "description" => "Description", "unit" => "Unit", "qty_mode" => "Quantity Calculation Mode", "unit_price" => "Unit Price"];
    if (!isset($allowed[$field])) fail("Please select a valid field");
    $raw = $in["value"] ?? "";
    if ($field === "name") {
      $val = trim((string) $raw);
      if ($val === "" || mb_strlen($val) > 255) fail("Please enter valid value");
    } elseif ($field === "description") {
      $val = trim((string) $raw);
      if ($val === "") fail("Please enter valid value");
    } elseif ($field === "unit") {
      $val = (string) $raw;
      if ($val === "" || !in_array($val, $UNITS, true)) fail("Please select a valid unit");
    } elseif ($field === "qty_mode") {
      $val = (string) $raw;
      if (!in_array($val, $QTY_MODES, true)) fail("Please select a valid Quantity Calculation Mode");
    } else {
      if (trim((string) $raw) === "") fail("Please enter valid value");
      $val = price_value($raw);
    }
    $items = [];
    foreach ($ids as $id) {
      $row = own_item($id);
      if ($field === "qty_mode" && $row["type"] !== "Service") fail("Quantity Calculation Mode only applies to Services");
      $items[] = $row;
    }
    $newText = $field === "unit_price" ? number_format($val, 2, ".", "") : (string) $val;
    $conn->begin_transaction();
    foreach ($items as $row) {
      $id = (int) $row["item_id"];
      q("UPDATE catalog_items SET $field = ?, modified_at = NOW() WHERE item_id = ? AND org_id = ?", [$val, $id, $uid]);
      if ((string) $row[$field] !== $newText) {
        log_event($id, $allowed[$field] . " was updated from " . ((string) $row[$field] === "" ? "blank value" : $row[$field]) . " to " . ($newText === "" ? "blank value" : $newText));
      }
    }
    $conn->commit();
    respond(["success" => true]);

  case "item_merge":
    $master = own_item($in["master"] ?? 0);
    $mid = (int) $master["item_id"];
    $ids = array_values(array_unique(array_map("intval", (array) ($in["ids"] ?? []))));
    if (!$ids || count($ids) > 5 || in_array($mid, $ids, true)) fail("Choose up to five records to merge");
    $group = [$mid => $master];
    foreach ($ids as $id) {
      $row = own_item($id);
      if ($row["type"] !== $master["type"]) fail("Only records of the same type can be merged");
      $group[$id] = $row;
    }
    $pick = [];
    foreach (["name", "description", "unit", "unit_price", "sku"] as $k) {
      $src = (int) ($in["values"][$k] ?? $mid);
      $pick[] = isset($group[$src]) ? $group[$src][$k] : $master[$k];
    }
    $conn->begin_transaction();
    q("UPDATE catalog_items SET name = ?, description = ?, unit = ?, unit_price = ?, sku = ?, modified_at = NOW() WHERE item_id = ?", array_merge($pick, [$mid]));
    foreach ($ids as $id) {
      foreach (["catalog_notes", "catalog_attachments", "catalog_service_tasks", "price_book_items"] as $table) {
        q("UPDATE $table SET item_id = ? WHERE item_id = ?", [$mid, $id]);
      }
      q("INSERT IGNORE INTO catalog_item_job_sheets (item_id, job_sheet_id) SELECT ?, job_sheet_id FROM catalog_item_job_sheets WHERE item_id = ?", [$mid, $id]);
      q("DELETE FROM catalog_items WHERE item_id = ?", [$id]);
      log_event($mid, $group[$id]["name"] . " was merged into this record");
    }
    $conn->commit();
    respond(["success" => true]);

  case "item_import":
    $rows = (array) ($in["rows"] ?? []);
    if (!$rows || count($rows) > 50000) fail("The file has no records to import");
    $added = 0; $skipped = 0;
    $conn->begin_transaction();
    foreach ($rows as $r) {
      $name = trim((string) ($r["name"] ?? ""));
      $t = strtolower(trim((string) ($r["type"] ?? "")));
      $type = in_array($t, ["service", "services"], true) ? "Service" : (in_array($t, ["goods", "part", "parts"], true) ? "Goods" : "");
      $price = trim((string) ($r["unit_price"] ?? ""));
      if ($name === "" || $type === "" || ($price !== "" && (!is_numeric($price) || $price < 0))) { $skipped++; continue; }
      $unit = $r["unit"] ?? "";
      if (!in_array($unit, $UNITS, true)) $unit = "";
      q("INSERT INTO catalog_items (org_id, type, name, description, unit, qty_mode, unit_price, sku) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [$uid, $type, mb_substr($name, 0, 255), trim((string) ($r["description"] ?? "")), $unit, $type === "Service" ? "Manual" : "", $price === "" ? 0 : $price, mb_substr(trim((string) ($r["sku"] ?? "")), 0, 100)]);
      log_event(new_id(), ($type === "Service" ? "Service" : "Part") . " created");
      $added++;
    }
    $conn->commit();
    respond(["success" => true, "added" => $added, "skipped" => $skipped]);

  case "task_add":
    $item = own_item($in["id"] ?? 0);
    $name = trim((string) ($in["name"] ?? ""));
    if ($name === "") fail("Service Task Name is mandatory");
    $fields = [mb_substr($name, 0, 255), trim((string) ($in["description"] ?? "")), max(0, min(1439, (int) ($in["duration_min"] ?? 0)))];
    if (!empty($in["task_id"])) {
      q("UPDATE catalog_service_tasks SET name = ?, description = ?, duration_min = ? WHERE task_id = ? AND item_id = ?", array_merge($fields, [(int) $in["task_id"], $item["item_id"]]));
    } elseif (!empty($in["remove"])) {
      fail("Invalid request");
    } else {
      q("INSERT INTO catalog_service_tasks (name, description, duration_min, item_id) VALUES (?, ?, ?, ?)", array_merge($fields, [$item["item_id"]]));
      log_event($item["item_id"], "Service Task " . $name . " added");
    }
    respond(["success" => true]);

  case "jobsheet_create":
    $name = trim((string) ($in["name"] ?? ""));
    if ($name === "" || mb_strlen($name) > 150) fail("Job Sheet Name is mandatory");
    if (q("SELECT 1 FROM catalog_job_sheets WHERE org_id = ? AND name = ?", [$uid, $name])) fail("A job sheet with this name already exists");
    q("INSERT INTO catalog_job_sheets (org_id, name) VALUES (?, ?)", [$uid, $name]);
    respond(["success" => true, "job_sheet_id" => new_id(), "name" => $name]);

  case "jobsheet_link":
  case "jobsheet_unlink":
    $item = own_item($in["id"] ?? 0);
    $js = q("SELECT * FROM catalog_job_sheets WHERE job_sheet_id = ? AND org_id = ?", [(int) ($in["job_sheet_id"] ?? 0), $uid]);
    if (!$js) fail("Job sheet not found");
    if ($action === "jobsheet_link") {
      q("INSERT IGNORE INTO catalog_item_job_sheets (item_id, job_sheet_id) VALUES (?, ?)", [$item["item_id"], $js[0]["job_sheet_id"]]);
      log_event($item["item_id"], "Job Sheet " . $js[0]["name"] . " associated");
    } else {
      q("DELETE FROM catalog_item_job_sheets WHERE item_id = ? AND job_sheet_id = ?", [$item["item_id"], $js[0]["job_sheet_id"]]);
      log_event($item["item_id"], "Job Sheet " . $js[0]["name"] . " dissociated");
    }
    respond(["success" => true]);

  case "note_save":
    $item = own_item($in["id"] ?? 0);
    $body = trim((string) ($in["body"] ?? ""));
    $title = mb_substr(trim((string) ($in["title"] ?? "")), 0, 255);
    if ($body === "" && empty($_FILES["files"])) fail("Note cannot be empty");
    $nid = (int) ($in["note_id"] ?? 0);
    if ($nid) {
      if (!q("SELECT 1 FROM catalog_notes WHERE note_id = ? AND item_id = ?", [$nid, $item["item_id"]])) fail("Note not found");
      q("UPDATE catalog_notes SET title = ?, body = ? WHERE note_id = ?", [$title, $body, $nid]);
    } else {
      q("INSERT INTO catalog_notes (item_id, title, body) VALUES (?, ?, ?)", [$item["item_id"], $title, $body]);
      $nid = new_id();
      log_event($item["item_id"], "Note added");
    }
    store_uploads($item["item_id"], $nid);
    respond(["success" => true]);

  case "note_delete":
  case "note_pin":
    $rows = q("SELECT n.* FROM catalog_notes n JOIN catalog_items i ON i.item_id = n.item_id WHERE n.note_id = ? AND i.org_id = ?", [(int) ($in["note_id"] ?? 0), $uid]);
    if (!$rows) fail("Note not found");
    if ($action === "note_pin") {
      q("UPDATE catalog_notes SET pinned = 1 - pinned WHERE note_id = ?", [$rows[0]["note_id"]]);
    } else {
      $files = q("SELECT stored_name FROM catalog_attachments WHERE note_id = ?", [$rows[0]["note_id"]]);
      q("DELETE FROM catalog_notes WHERE note_id = ?", [$rows[0]["note_id"]]);
      remove_files($files);
      log_event($rows[0]["item_id"], "Note deleted");
    }
    respond(["success" => true]);

  case "file_upload":
    $item = own_item($in["id"] ?? 0);
    if (!store_uploads($item["item_id"], null)) fail("Choose a file to upload");
    log_event($item["item_id"], "Attachment added");
    respond(["success" => true]);

  case "file_delete":
    $rows = q("SELECT a.* FROM catalog_attachments a JOIN catalog_items i ON i.item_id = a.item_id WHERE a.attachment_id = ? AND i.org_id = ?", [(int) ($in["attachment_id"] ?? 0), $uid]);
    if (!$rows) fail("File not found");
    q("DELETE FROM catalog_attachments WHERE attachment_id = ?", [$rows[0]["attachment_id"]]);
    remove_files($rows);
    log_event($rows[0]["item_id"], "Attachment deleted");
    respond(["success" => true]);

  case "view_save":
    $name = trim((string) ($in["name"] ?? ""));
    if ($name === "" || mb_strlen($name) > 150) fail("Name is mandatory");
    q("INSERT INTO catalog_views (org_id, name, criteria, columns_json) VALUES (?, ?, ?, ?)",
      [$uid, $name, json_encode(array_values((array) ($in["criteria"] ?? []))), json_encode(array_values((array) ($in["columns"] ?? [])))]);
    respond(["success" => true, "view_id" => new_id()]);

  case "view_delete":
    q("DELETE FROM catalog_views WHERE view_id = ? AND org_id = ?", [(int) ($in["view_id"] ?? 0), $uid]);
    respond(["success" => true]);

  default:
    fail("Invalid request");
  }
} catch (mysqli_sql_exception $e) {
  error_log($e->getMessage());
  fail("Something went wrong, please try again");
}
