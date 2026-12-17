<?php
// backend of the Catalog & Pricing module (Services And Parts + Price Books)
session_start();
header("X-Content-Type-Options: nosniff");

function respond($data) {
  header("Content-Type: application/json");
  echo json_encode($data);
  exit;
}
function fail($message) { respond(["success" => false, "message" => $message]); }

if (empty($_SESSION["user_id"])) {
  respond(["success" => false, "signed_in" => false, "message" => "Session expired, please sign in again"]);
}
$uid = (int) $_SESSION["user_id"];
session_write_close();

require "../../DB/configuration.php";
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

$UPLOAD_DIR = __DIR__ . "/uploads";
$UNITS = ["", "Box", "Carton", "Dozen", "Each", "Hours", "Impressions", "Lb", "M", "Pack", "Pages", "Pieces", "Quantity", "Reams", "Sheet", "Spiral Binder", "Sq Ft"];
$QTY_MODES = ["Manual", "Auto (Timesheet based)"];
$ROUNDING = ["No Rounding", "Nearest Whole Number", "0.99", "0.50", "0.49", "Decimal Places"];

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
  $rows = q("SELECT * FROM catalog_items WHERE item_id = ? AND signup_id = ?", [(int) $id, $uid]);
  if (!$rows) fail("Record not found");
  return $rows[0];
}
function own_book($id) {
  global $uid;
  $rows = q("SELECT * FROM price_books WHERE price_book_id = ? AND signup_id = ?", [(int) $id, $uid]);
  if (!$rows) fail("Record not found");
  return $rows[0];
}
function log_event($item_id, $message) {
  q("INSERT INTO catalog_timeline (item_id, message) VALUES (?, ?)", [$item_id, mb_substr($message, 0, 1000)]);
}
function remove_files($rows) {
  global $UPLOAD_DIR;
  foreach ($rows as $r) {
    $path = $UPLOAD_DIR . "/" . $r["stored_name"];
    if (is_file($path)) unlink($path);
  }
}
function store_uploads($item_id, $note_id) {
  global $UPLOAD_DIR;
  $count = 0;
  if (empty($_FILES["files"])) return 0;
  if (!is_dir($UPLOAD_DIR)) mkdir($UPLOAD_DIR, 0775, true);
  if (!is_file($UPLOAD_DIR . "/.htaccess")) file_put_contents($UPLOAD_DIR . "/.htaccess", "Require all denied\n");
  $f = $_FILES["files"];
  foreach ($f["name"] as $i => $name) {
    if ($f["error"][$i] !== UPLOAD_ERR_OK) fail("Could not upload " . $name);
    if ($f["size"][$i] > 20 * 1024 * 1024) fail("File size should not exceed 20 MB");
    $stored = bin2hex(random_bytes(16));
    if (!move_uploaded_file($f["tmp_name"][$i], $UPLOAD_DIR . "/" . $stored)) fail("Could not upload " . $name);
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

// file download is the only GET that returns something other than json
if ($action === "download") {
  $rows = q("SELECT a.* FROM catalog_attachments a JOIN catalog_items i ON i.item_id = a.item_id WHERE a.attachment_id = ? AND i.signup_id = ?", [(int) ($_GET["id"] ?? 0), $uid]);
  if (!$rows || !is_file($UPLOAD_DIR . "/" . $rows[0]["stored_name"])) { http_response_code(404); exit("File not found"); }
  header("Content-Type: application/octet-stream");
  header("Content-Disposition: attachment; filename*=UTF-8''" . rawurlencode($rows[0]["file_name"]));
  header("Content-Length: " . filesize($UPLOAD_DIR . "/" . $rows[0]["stored_name"]));
  readfile($UPLOAD_DIR . "/" . $rows[0]["stored_name"]);
  exit;
}

$writes = ["item_save", "item_delete", "item_merge", "item_import", "note_save", "note_delete", "note_pin", "file_upload", "file_delete",
  "task_add", "jobsheet_create", "jobsheet_link", "jobsheet_unlink", "view_save", "view_delete", "book_save", "book_delete", "book_active"];
if (in_array($action, $writes, true)) {
  // a custom header cannot be sent cross-site without a preflight, which blocks forged requests
  if ($_SERVER["REQUEST_METHOD"] !== "POST" || ($_SERVER["HTTP_X_REQUESTED_WITH"] ?? "") !== "XMLHttpRequest") fail("Invalid request");
}
$in = json_decode($_POST["data"] ?? "{}", true) ?: [];

try {
  switch ($action) {

  case "me":
    $u = q("SELECT s.full_name, s.email, b.business_name, b.currency FROM signup s LEFT JOIN business b ON b.signup_id = s.signup_id WHERE s.signup_id = ?", [$uid]);
    if (!$u) fail("Account not found");
    respond(["success" => true, "user" => $u[0] + ["id" => $uid]]);

  case "items":
    respond(["success" => true,
      "items" => q("SELECT * FROM catalog_items WHERE signup_id = ? ORDER BY item_id DESC", [$uid]),
      "views" => q("SELECT * FROM catalog_views WHERE signup_id = ? ORDER BY name", [$uid]),
      "jobSheets" => q("SELECT job_sheet_id, name FROM catalog_job_sheets WHERE signup_id = ? ORDER BY name", [$uid])]);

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
      q("INSERT INTO catalog_items (signup_id, type, name, description, unit, qty_mode, unit_price, sku, duration_min) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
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
        q("INSERT IGNORE INTO catalog_item_job_sheets (item_id, job_sheet_id) SELECT ?, job_sheet_id FROM catalog_job_sheets WHERE job_sheet_id = ? AND signup_id = ?", [$id, (int) $js, $uid]);
      }
    }
    $conn->commit();
    respond(["success" => true, "id" => $id]);

  case "item_delete":
    foreach ((array) ($in["ids"] ?? []) as $id) {
      own_item($id);
      $files = q("SELECT stored_name FROM catalog_attachments WHERE item_id = ?", [(int) $id]);
      q("DELETE FROM catalog_items WHERE item_id = ? AND signup_id = ?", [(int) $id, $uid]);
      remove_files($files);
    }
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
      q("INSERT INTO catalog_items (signup_id, type, name, description, unit, qty_mode, unit_price, sku) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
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
    if (q("SELECT 1 FROM catalog_job_sheets WHERE signup_id = ? AND name = ?", [$uid, $name])) fail("A job sheet with this name already exists");
    q("INSERT INTO catalog_job_sheets (signup_id, name) VALUES (?, ?)", [$uid, $name]);
    respond(["success" => true, "job_sheet_id" => new_id(), "name" => $name]);

  case "jobsheet_link":
  case "jobsheet_unlink":
    $item = own_item($in["id"] ?? 0);
    $js = q("SELECT * FROM catalog_job_sheets WHERE job_sheet_id = ? AND signup_id = ?", [(int) ($in["job_sheet_id"] ?? 0), $uid]);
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
    $rows = q("SELECT n.* FROM catalog_notes n JOIN catalog_items i ON i.item_id = n.item_id WHERE n.note_id = ? AND i.signup_id = ?", [(int) ($in["note_id"] ?? 0), $uid]);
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
    $rows = q("SELECT a.* FROM catalog_attachments a JOIN catalog_items i ON i.item_id = a.item_id WHERE a.attachment_id = ? AND i.signup_id = ?", [(int) ($in["attachment_id"] ?? 0), $uid]);
    if (!$rows) fail("File not found");
    q("DELETE FROM catalog_attachments WHERE attachment_id = ?", [$rows[0]["attachment_id"]]);
    remove_files($rows);
    log_event($rows[0]["item_id"], "Attachment deleted");
    respond(["success" => true]);

  case "view_save":
    $name = trim((string) ($in["name"] ?? ""));
    if ($name === "" || mb_strlen($name) > 150) fail("Name is mandatory");
    q("INSERT INTO catalog_views (signup_id, name, criteria, columns_json) VALUES (?, ?, ?, ?)",
      [$uid, $name, json_encode(array_values((array) ($in["criteria"] ?? []))), json_encode(array_values((array) ($in["columns"] ?? [])))]);
    respond(["success" => true, "view_id" => new_id()]);

  case "view_delete":
    q("DELETE FROM catalog_views WHERE view_id = ? AND signup_id = ?", [(int) ($in["view_id"] ?? 0), $uid]);
    respond(["success" => true]);

  case "books":
    respond(["success" => true,
      "books" => q("SELECT * FROM price_books WHERE signup_id = ? ORDER BY price_book_id DESC", [$uid]),
      "items" => q("SELECT item_id, name, unit_price FROM catalog_items WHERE signup_id = ? ORDER BY name", [$uid])]);

  case "book":
    $book = own_book($_GET["id"] ?? 0);
    respond(["success" => true, "book" => $book,
      "rows" => q("SELECT r.*, i.name, i.unit_price FROM price_book_items r JOIN catalog_items i ON i.item_id = r.item_id WHERE r.price_book_id = ? ORDER BY r.row_id", [$book["price_book_id"]])]);

  case "book_save":
    $id = (int) ($in["id"] ?? 0);
    if ($id) own_book($id);
    $name = trim((string) ($in["name"] ?? ""));
    if ($name === "" || mb_strlen($name) > 255) fail("Price Book Name is mandatory");
    $all = ($in["type"] ?? "") !== "Individual Items";
    $type = $all ? "All Items" : "Individual Items";
    $ptype = ($in["percent_type"] ?? "") === "Markdown" ? "Markdown" : "Markup";
    $pct = 0; $round = "No Rounding"; $places = 1; $scheme = "Unit Pricing"; $disc = 0; $rows = [];
    if ($all) {
      $pct = $in["percentage"] ?? "";
      if ($pct === "" || !is_numeric($pct) || $pct < 0 || $pct > ($ptype === "Markdown" ? 100 : 99999)) fail("Please enter a valid percentage");
      $round = (string) ($in["round_off"] ?? "");
      if (!in_array($round, $ROUNDING, true)) fail("Round Off To is mandatory");
      $places = max(1, min(6, (int) ($in["decimal_places"] ?? 1)));
    } else {
      $scheme = ($in["pricing_scheme"] ?? "") === "Volume Pricing" ? "Volume Pricing" : "Unit Pricing";
      $disc = empty($in["include_discount"]) ? 0 : 1;
      $rows = (array) ($in["rows"] ?? []);
      if (!$rows) fail("Add at least one service or part");
      $seen = [];
      foreach ($rows as &$r) {
        own_item($r["item_id"] ?? 0);
        $r["custom_rate"] = price_value($r["custom_rate"] ?? "");
        $d = $disc ? ($r["discount"] ?? "") : "";
        if ($d !== "" && (!is_numeric($d) || $d < 0 || $d > 100)) fail("Discount should be between 0 and 100");
        $r["discount"] = $d === "" ? 0 : $d;
        $key = (int) $r["item_id"];
        if ($scheme === "Volume Pricing") {
          $s = $r["start_qty"] ?? ""; $e = $r["end_qty"] ?? "";
          if (!is_numeric($s) || !is_numeric($e) || $s < 0) fail("Enter the start and end quantity");
          if ($e < $s) fail("End Quantity should be greater than Start Quantity");
          foreach ($seen[$key] ?? [] as $range) if ($s <= $range[1] && $e >= $range[0]) fail("Quantity ranges of an item cannot overlap");
          $seen[$key][] = [$s, $e];
        } else {
          if (isset($seen[$key])) fail("A service or part can be added only once");
          $seen[$key] = true;
          $r["start_qty"] = null; $r["end_qty"] = null;
        }
      }
      unset($r);
    }
    $vals = [$name, trim((string) ($in["description"] ?? "")), $type, $ptype, $pct, $round, $places, $scheme, $disc];
    $conn->begin_transaction();
    if ($id) {
      q("UPDATE price_books SET name = ?, description = ?, type = ?, percent_type = ?, percentage = ?, round_off = ?, decimal_places = ?, pricing_scheme = ?, include_discount = ?, modified_at = NOW() WHERE price_book_id = ?", array_merge($vals, [$id]));
      q("DELETE FROM price_book_items WHERE price_book_id = ?", [$id]);
    } else {
      q("INSERT INTO price_books (name, description, type, percent_type, percentage, round_off, decimal_places, pricing_scheme, include_discount, signup_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", array_merge($vals, [$uid]));
      $id = new_id();
    }
    foreach ($rows as $r) {
      q("INSERT INTO price_book_items (price_book_id, item_id, start_qty, end_qty, custom_rate, discount) VALUES (?, ?, ?, ?, ?, ?)",
        [$id, (int) $r["item_id"], $r["start_qty"], $r["end_qty"], $r["custom_rate"], $r["discount"]]);
    }
    $conn->commit();
    respond(["success" => true, "id" => $id]);

  case "book_delete":
    foreach ((array) ($in["ids"] ?? []) as $id) q("DELETE FROM price_books WHERE price_book_id = ? AND signup_id = ?", [(int) $id, $uid]);
    respond(["success" => true]);

  case "book_active":
    $book = own_book($in["id"] ?? 0);
    q("UPDATE price_books SET is_active = 1 - is_active, modified_at = NOW() WHERE price_book_id = ?", [$book["price_book_id"]]);
    respond(["success" => true]);

  default:
    fail("Invalid request");
  }
} catch (mysqli_sql_exception $e) {
  error_log($e->getMessage());
  fail("Something went wrong, please try again");
}
