<?php
// backend of Work Order Management > Estimates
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

$STATUSES = ["New", "Waiting For Approval", "Approved", "Converted to Work Order", "Rejected", "Expired", "Cancelled"];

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

function own_estimate($id) {
  global $uid;
  $rows = q("SELECT * FROM estimates WHERE estimate_id = ? AND org_id = ? AND deleted_at IS NULL", [(int) $id, $uid]);
  if (!$rows) fail("Estimate not found");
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
function log_event($estimate_id, $title, $detail = null) {
  global $me;
  q("INSERT INTO estimate_timeline (estimate_id, title, detail, created_by) VALUES (?, ?, ?, ?)",
    [$estimate_id, mb_substr($title, 0, 255), $detail === null ? null : mb_substr($detail, 0, 1000), $me]);
}
function remove_files($rows) {
  global $FILES_DIR;
  foreach ($rows as $r) {
    $path = $FILES_DIR . "/" . $r["stored_name"] . ".php";
    if (is_file($path)) unlink($path);
  }
}
function store_uploads($estimate_id, $note_id) {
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
    q("INSERT INTO estimate_attachments (estimate_id, note_id, file_name, stored_name, size) VALUES (?, ?, ?, ?, ?)",
      [$estimate_id, $note_id, mb_substr(basename($name), 0, 255), $stored, $f["size"][$i]]);
    $count++;
  }
  return $count;
}


// the price of a service or part for a price book: a price book of all items marks every price up or down, an individual one has its own rates
function book_price($item, $book, $rates) {
  $price = (float) $item["unit_price"];
  if (!$book) return $price;
  if ($book["type"] === "Individual Items") {
    return isset($rates[$item["item_id"]]) ? (float) $rates[$item["item_id"]] : $price;
  }
  $pct = (float) $book["percentage"] / 100;
  return round($book["percent_type"] === "Markdown" ? $price * (1 - $pct) : $price * (1 + $pct), 2);
}

// the columns every list row and the detail page need
$SELECT = "SELECT e.*, (SELECT name FROM companies WHERE company_id = e.company_id) AS company_name, TRIM(CONCAT_WS(' ', c.first_name, c.last_name)) AS contact_name, o.full_name AS owner_name, o.email AS owner_email, COALESCE((SELECT t.name FROM territories t WHERE t.territory_id = sa.territory_id), sa.territory) AS territory,
    a.name AS asset_name, pb.name AS price_book_name, rq.request_number, w.work_order_no AS work_order_number,
    sa.address_name AS service_name, sa.street_1 AS service_street_1, sa.street_2 AS service_street_2, sa.city AS service_city,
    sa.state AS service_state, sa.zip_code AS service_zip, sa.country AS service_country,
    ba.address_name AS billing_name, ba.street_1 AS billing_street_1, ba.street_2 AS billing_street_2, ba.city AS billing_city,
    ba.state AS billing_state, ba.zip_code AS billing_zip, ba.country AS billing_country
  FROM estimates e
  JOIN contacts c ON c.contact_id = e.contact_id
  JOIN user_names o ON o.user_id = e.owner_id
  LEFT JOIN business b ON b.org_id = e.org_id
  LEFT JOIN assets a ON a.asset_id = e.asset_id
  LEFT JOIN price_books pb ON pb.price_book_id = e.price_book_id
  LEFT JOIN requests rq ON rq.request_id = e.request_id
  LEFT JOIN work_orders w ON w.work_order_id = e.work_order_id
  LEFT JOIN addresses sa ON sa.address_id = e.service_address_id
  LEFT JOIN addresses ba ON ba.address_id = e.billing_address_id";

$action = $_GET["action"] ?? "";
require_once __DIR__ . "/../../includes/permission_gate.php";
perm_gate($uid, $me, "estimates", $action);

if ($action === "download") {
  $rows = q("SELECT a.* FROM estimate_attachments a JOIN estimates e ON e.estimate_id = a.estimate_id WHERE a.attachment_id = ? AND e.org_id = ?", [(int) ($_GET["id"] ?? 0), $uid]);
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
    respond(["success" => true, "rows" => q($SELECT . " WHERE e.org_id = ? AND e.deleted_at IS NULL ORDER BY e.estimate_id DESC LIMIT 5000", [$uid])]);

  case "get":
    $e = own_estimate($_GET["id"] ?? 0);
    $rows = q($SELECT . " WHERE e.estimate_id = ?", [$e["estimate_id"]]);
    respond(["success" => true, "estimate" => $rows[0],
      "lines" => q("SELECT * FROM estimate_line_items WHERE estimate_id = ? ORDER BY sort_order, line_id", [$e["estimate_id"]]),
      "timeline" => q("SELECT t.title, t.detail, t.created_at, s.full_name AS by_name FROM estimate_timeline t LEFT JOIN user_names s ON s.user_id = t.created_by WHERE t.estimate_id = ? ORDER BY t.event_id DESC", [$e["estimate_id"]]),
      "notes" => q("SELECT note_id, title, body, created_at FROM estimate_notes WHERE estimate_id = ? ORDER BY note_id DESC", [$e["estimate_id"]]),
      "files" => q("SELECT attachment_id, note_id, file_name, size, created_at FROM estimate_attachments WHERE estimate_id = ? ORDER BY attachment_id DESC", [$e["estimate_id"]])]);

  case "request":
    // the values the Convert to Estimate form starts with
    $r = q("SELECT request_id, request_number, summary, contact_id, asset_id, email, phone, mobile, service_address_id, billing_address_id FROM requests WHERE request_id = ? AND org_id = ? AND deleted_at IS NULL", [(int) ($_GET["id"] ?? 0), $uid]);
    if (!$r) fail("Request not found");
    respond(["success" => true, "request" => $r[0]]);

  case "contacts":
    $s = "%" . text($_GET["search"] ?? "") . "%";
    respond(["success" => true, "rows" => q("SELECT c.contact_id, TRIM(CONCAT_WS(' ', c.first_name, c.last_name)) AS full_name, c.email, c.phone, c.mobile, c.company_id, (SELECT name FROM companies WHERE company_id = c.company_id) AS company_name, c.price_book_id, p.name AS price_book_name
      FROM contacts c LEFT JOIN price_books p ON p.price_book_id = c.price_book_id
      WHERE c.org_id = ? AND c.deleted_at IS NULL AND (TRIM(CONCAT_WS(' ', c.first_name, c.last_name)) LIKE ? OR c.email LIKE ?) ORDER BY c.full_name LIMIT 100", [$uid, $s, $s])]);

  case "assets":
    $sql = "SELECT a.asset_id, a.name, a.asset_number, a.created_at, i.name AS service_name, TRIM(CONCAT_WS(' ', c.first_name, c.last_name)) AS contact_name, ad.address_name
      FROM assets a JOIN contacts c ON c.contact_id = a.contact_id
      LEFT JOIN catalog_items i ON i.item_id = a.item_id LEFT JOIN addresses ad ON ad.address_id = a.address_id
      WHERE a.org_id = ? AND a.deleted_at IS NULL";
    $p = [$uid];
    if (!empty($_GET["contact_id"])) { $sql .= " AND a.contact_id = ?"; $p[] = (int) $_GET["contact_id"]; }
    respond(["success" => true, "rows" => q($sql . " ORDER BY a.name LIMIT 100", $p)]);

  case "price_books":
    respond(["success" => true, "rows" => q("SELECT price_book_id, name, type FROM price_books WHERE org_id = ? ORDER BY name LIMIT 100", [$uid])]);

  case "addresses":
    $c = own_contact($_GET["contact_id"] ?? 0);
    respond(["success" => true, "rows" => q("SELECT address_id, address_name, street_1, street_2, city, state, zip_code, country, territory, latitude, longitude FROM addresses
      WHERE contact_id = ? AND org_id = ? AND deleted_at IS NULL ORDER BY address_id", [$c["contact_id"], $uid])]);

  case "items":
    // services or parts, each with the price it has in the chosen price book
    $type = ($_GET["kind"] ?? "") === "Part" ? "Goods" : "Service";
    $items = q("SELECT item_id, name, description, unit, unit_price FROM catalog_items WHERE org_id = ? AND type = ? ORDER BY name LIMIT 500", [$uid, $type]);
    $book = null;
    $rates = [];
    if (!empty($_GET["price_book_id"])) {
      $b = q("SELECT * FROM price_books WHERE price_book_id = ? AND org_id = ?", [(int) $_GET["price_book_id"], $uid]);
      if ($b) {
        $book = $b[0];
        foreach (q("SELECT item_id, custom_rate FROM price_book_items WHERE price_book_id = ?", [$book["price_book_id"]]) as $row) $rates[$row["item_id"]] = $row["custom_rate"];
      }
    }
    foreach ($items as &$it) $it["list_price"] = book_price($it, $book, $rates);
    respond(["success" => true, "rows" => $items]);

  case "save":
    $id = (int) ($in["estimate_id"] ?? 0);
    $old = $id ? own_estimate($id) : null;
    $err = [];
    $summary = text($in["summary"] ?? "");
    if ($summary === "") $err["summary"] = "Summary is mandatory";
    elseif (mb_strlen($summary) > 2000) $err["summary"] = "Use at most 2000 characters";
    $expiry = read_day($in["expiry_date"] ?? "");
    if ($expiry === false) $err["expiry_date"] = "Enter a valid date";
    $email = text($in["email"] ?? "");
    if ($email === "") $err["email"] = "Email is mandatory";
    elseif (mb_strlen($email) > 150 || !filter_var($email, FILTER_VALIDATE_EMAIL)) $err["email"] = "Please enter a valid Email.";
    $phone = text($in["phone"] ?? "");
    $mobile = text($in["mobile"] ?? "");
    if (mb_strlen($phone) > 30) $err["phone"] = "Maximum 30 are allowed";
    if (mb_strlen($mobile) > 30) $err["mobile"] = "Maximum 30 are allowed";
    $terms = text($in["terms"] ?? "");
    if (mb_strlen($terms) > 5000) $err["terms"] = "Use at most 5000 characters";

    $c = null;
    if (empty($in["contact_id"])) $err["contact_id"] = "Contact is mandatory";
    else $c = own_contact($in["contact_id"]);
    $service = $billing = null;
    if ($c) {
      if (empty($in["service_address_id"])) $err["service_address_id"] = "Service Address is mandatory";
      elseif (!($service = own_address($in["service_address_id"], $c["contact_id"]))) $err["service_address_id"] = "Address not found";
      if (!empty($in["billing_address_id"]) && !($billing = own_address($in["billing_address_id"], $c["contact_id"]))) $err["billing_address_id"] = "Address not found";
    }
    $asset_id = null;
    if (!empty($in["asset_id"])) {
      $a = q("SELECT asset_id FROM assets WHERE asset_id = ? AND org_id = ? AND deleted_at IS NULL", [(int) $in["asset_id"], $uid]);
      if (!$a) $err["asset_id"] = "Asset not found"; else $asset_id = (int) $a[0]["asset_id"];
    }
    $book_id = null;
    if (!empty($in["price_book_id"])) {
      $b = q("SELECT price_book_id FROM price_books WHERE price_book_id = ? AND org_id = ?", [(int) $in["price_book_id"], $uid]);
      if ($b) $book_id = (int) $b[0]["price_book_id"];
    }
    $request_id = null;
    if (!empty($in["request_id"])) {
      $rq = q("SELECT request_id, status FROM requests WHERE request_id = ? AND org_id = ? AND deleted_at IS NULL", [(int) $in["request_id"], $uid]);
      if ($rq) $request_id = (int) $rq[0]["request_id"];
    }
    $dtype = ($in["discount_type"] ?? "Percent") === "Currency" ? "Currency" : "Percent";
    $discount = (float) ($in["discount"] ?? 0);
    $adjust = (float) ($in["adjustment"] ?? 0);
    if ($discount < 0) $err["discount"] = "Discount cannot be negative";
    if ($dtype === "Percent" && $discount > 100) $err["discount"] = "Discount cannot be more than 100%";
    // the retainer invoice box needs the percentage to be collected (Zoho: more than 0, at most 100)
    $retainer = !empty($in["retainer_invoice"]) ? 1 : 0;
    $retainer_pct = null;
    if ($retainer) {
      $p = trim((string) ($in["retainer_percentage"] ?? ""));
      if (!is_numeric($p) || (float) $p <= 0 || (float) $p > 100) $err["retainer_percentage"] = "Percentage to be collected should be greater than 0 and not more than 100.";
      else $retainer_pct = round((float) $p, 2);
    }

    // the lines: every line needs a name, the amounts are worked out here, never taken from the page
    $lines = [];
    $services = 0;
    foreach (($in["lines"] ?? []) as $i => $ln) {
      $name = text($ln["item_name"] ?? "");
      if ($name === "") continue;
      $kind = ($ln["kind"] ?? "") === "Part" ? "Part" : "Service";
      $opt = !empty($ln["is_optional"]) ? 1 : 0;
      $qty = (float) ($ln["quantity"] ?? 0);
      $price = (float) ($ln["list_price"] ?? 0);
      if ($qty <= 0) { $err["lines"] = "Quantity must be more than zero"; break; }
      if ($price < 0) { $err["lines"] = "List Price cannot be negative"; break; }
      $item = null;
      if (!empty($ln["item_id"])) {
        $row = q("SELECT item_id FROM catalog_items WHERE item_id = ? AND org_id = ?", [(int) $ln["item_id"], $uid]);
        if ($row) $item = (int) $row[0]["item_id"];
      }
      if ($kind === "Service" && !$opt) $services++;
      $lines[] = [$kind, $opt, $item, mb_substr($name, 0, 255), blank_null(text($ln["description"] ?? "")), $qty, mb_substr(text($ln["unit"] ?? ""), 0, 30),
        ($ln["quantity_type"] ?? "") === "Auto" ? "Auto" : "Manual", $price, round($qty * $price, 2), count($lines)];
    }
    if (!$old && !$services && empty($err["lines"])) $err["lines"] = "Atleast one Service must be selected";
    if ($err) fail("Please fix the highlighted fields", $err);

    $sub = 0;
    foreach ($lines as $l) if (!$l[1]) $sub += $l[9];
    $off = $dtype === "Percent" ? round($sub * $discount / 100, 2) : $discount;
    $grand = round($sub - $off + $adjust, 2);

    $conn->begin_transaction();
    $vals = [$summary, $expiry, $c["contact_id"], $c["company_id"], $asset_id, $email, blank_null($phone), blank_null($mobile),
      $service["address_id"], $billing ? $billing["address_id"] : null, $book_id, $discount, $dtype, $adjust, $sub, $grand, blank_null($terms), $retainer, $retainer_pct];
    if ($old) {
      q("UPDATE estimates SET summary = ?, expiry_date = ?, contact_id = ?, company_id = ?, asset_id = ?, email = ?, phone = ?, mobile = ?, service_address_id = ?, billing_address_id = ?,
         price_book_id = ?, discount = ?, discount_type = ?, adjustment = ?, sub_total = ?, grand_total = ?, terms = ?, retainer_invoice = ?, retainer_percentage = ? WHERE estimate_id = ? AND org_id = ?", array_merge($vals, [$id, $uid]));
      q("DELETE FROM estimate_line_items WHERE estimate_id = ?", [$id]);
      log_event($id, "Estimate updated");
      $msg = "Updated Successfully";
    } else {
      q("INSERT INTO estimates (summary, expiry_date, contact_id, company_id, asset_id, email, phone, mobile, service_address_id, billing_address_id, price_book_id, discount, discount_type,
         adjustment, sub_total, grand_total, terms, retainer_invoice, retainer_percentage, org_id, owner_id, request_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        array_merge($vals, [$uid, $me, $request_id]));
      $id = new_id();
      q("UPDATE estimates SET estimate_number = ? WHERE estimate_id = ?", ["ES" . $id, $id]);
      log_event($id, "Estimate created");
      if ($request_id) {
        // the request moves on to "Estimate Created"
        q("UPDATE requests SET status = 'Estimate Created' WHERE request_id = ? AND status IN ('Draft', 'New', 'Estimate Rejected')", [$request_id]);
        q("INSERT INTO request_timeline (request_id, title, detail, created_by) VALUES (?, ?, ?, ?)", [$request_id, "Estimate created", "ES" . $id, $me]);
      }
      // files and notes added in the create form
      if (!empty($_FILES["files"])) { store_uploads($id, null); log_event($id, "Attachment created", implode(", ", $_FILES["files"]["name"])); }
      foreach (is_array($in["notes"] ?? null) ? $in["notes"] : [] as $n) {
        $body = text($n["body"] ?? "");
        if ($body === "") continue;
        $title = mb_substr(text($n["title"] ?? ""), 0, 255);
        q("INSERT INTO estimate_notes (estimate_id, title, body) VALUES (?, ?, ?)", [$id, $title, $body]);
        log_event($id, "Note created", trim($title . "\n" . $body));
      }
      $msg = "Saved Successfully";
    }
    foreach ($lines as $l) {
      q("INSERT INTO estimate_line_items (estimate_id, kind, is_optional, item_id, item_name, description, quantity, unit, quantity_type, list_price, amount, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        array_merge([$id], $l));
    }
    $conn->commit();
    respond(["success" => true, "id" => $id, "message" => $msg]);

  case "mass_update":
    $ids = $in["ids"] ?? [];
    if (!is_array($ids) || !$ids) fail("Nothing selected");
    $field = text($in["field"] ?? "");
    $value = text($in["value"] ?? "");
    // field => longest text allowed
    $fields = ["summary" => 2000, "email" => 150, "phone" => 30, "mobile" => 30];
    if (!isset($fields[$field])) fail("Choose a field");
    $error = null;
    if (($field === "summary" || $field === "email") && $value === "") $error = ucfirst($field) . " is mandatory";
    elseif (mb_strlen($value) > $fields[$field]) $error = "Maximum " . $fields[$field] . " are allowed";
    elseif ($field === "email" && !filter_var($value, FILTER_VALIDATE_EMAIL)) $error = "Please enter a valid Email.";
    if ($error) fail($error, [$field => $error]);
    foreach ($ids as $id) {
      $e = own_estimate($id);
      // the column name comes from the fixed list above
      q("UPDATE estimates SET $field = ? WHERE estimate_id = ? AND org_id = ?", [blank_null($value), $e["estimate_id"], $uid]);
      log_event($e["estimate_id"], "Estimate updated");
    }
    respond(["success" => true, "message" => "Updated Successfully"]);

  case "status":
    // send / approve / reject / cancel / expire; each is allowed from certain statuses only
    $e = own_estimate($in["estimate_id"] ?? 0);
    $flow = [
      "send" => [["New"], "Waiting For Approval", "Estimate marked as sent"],
      "approve" => [["New", "Waiting For Approval"], "Approved", "Estimate approved"],
      "reject" => [["Waiting For Approval"], "Rejected", "Estimate rejected"],
      "cancel" => [["New", "Waiting For Approval"], "Cancelled", "Estimate cancelled"],
      "expire" => [["Waiting For Approval"], "Expired", "Estimate marked as expired"],
      "resend" => [["Waiting For Approval"], "Waiting For Approval", "Estimate sent again"]
    ];
    $do = $in["do"] ?? "";
    if (!isset($flow[$do])) fail("Invalid status");
    list($from, $to, $line) = $flow[$do];
    if (!in_array($e["status"], $from, true)) fail("An estimate that is " . $e["status"] . " cannot be changed to " . $to);
    $conn->begin_transaction();
    q("UPDATE estimates SET status = ?, status_changed_at = NOW() WHERE estimate_id = ? AND org_id = ?", [$to, $e["estimate_id"], $uid]);
    log_event($e["estimate_id"], $line);
    if ($to === "Rejected" && $e["request_id"]) {
      q("UPDATE requests SET status = 'Estimate Rejected' WHERE request_id = ? AND status = 'Estimate Created'", [$e["request_id"]]);
      q("INSERT INTO request_timeline (request_id, title, detail, created_by) VALUES (?, ?, ?, ?)", [$e["request_id"], "Estimate rejected", $e["estimate_number"], $me]);
    }
    $conn->commit();
    respond(["success" => true, "message" => "Updated Successfully"]);

  case "convert":
    // Convert to Work Order: the Work Order is created by the Work Orders module (ERP/includes/work_order_api.php)
    $e = own_estimate($in["estimate_id"] ?? 0);
    if ($e["status"] !== "Approved") fail("Only an approved estimate can be converted to a work order");
    $svc = $e["service_address_id"] ? own_address($e["service_address_id"], $e["contact_id"]) : null;
    $bill = $e["billing_address_id"] ? own_address($e["billing_address_id"], $e["contact_id"]) : null;
    // the lines the customer approved (optional lines are left out), keeping the price quoted in the estimate
    $lines = [];
    foreach (q("SELECT * FROM estimate_line_items WHERE estimate_id = ? AND is_optional = 0 ORDER BY sort_order, line_id", [$e["estimate_id"]]) as $l) {
      $lines[] = ["line_type" => $l["kind"] === "Part" ? "Parts" : "Service", "item_id" => $l["item_id"], "item_name" => $l["item_name"],
        "description" => $l["description"], "unit" => $l["unit"] ?: "Unit", "qty" => (float) $l["quantity"], "unit_price" => (float) $l["list_price"], "keep_price" => true];
    }
    $wid = bridge_create_work_order($uid, $me, "estimate", (int) $e["estimate_id"], $e, $svc, $bill, $lines, [
      "discount_type" => $e["discount_type"] === "Currency" ? "flat" : "percent", "discount_value" => (float) $e["discount"], "adjustment" => (float) $e["adjustment"]]);
    $wo = q("SELECT work_order_no FROM work_orders WHERE work_order_id = ? AND org_id = ?", [$wid, $uid]);
    $wo_no = $wo ? $wo[0]["work_order_no"] : "WO-" . $wid;
    q("UPDATE estimates SET work_order_id = ?, status = 'Converted to Work Order', status_changed_at = NOW() WHERE estimate_id = ? AND org_id = ?", [$wid, $e["estimate_id"], $uid]);
    log_event($e["estimate_id"], "Converted to work order", $wo_no);
    if ($e["request_id"]) {
      q("UPDATE requests SET work_order_id = ?, status = 'Work In Progress' WHERE request_id = ? AND org_id = ?", [$wid, $e["request_id"], $uid]);
      q("INSERT INTO request_timeline (request_id, title, detail, created_by) VALUES (?, ?, ?, ?)", [$e["request_id"], "Converted to work order", $wo_no, $me]);
    }
    respond(["success" => true, "message" => "Converted to Work Order Successfully"]);

  case "owner_change":
    $e = own_estimate($in["estimate_id"] ?? 0);
    $owner = q("SELECT user_id FROM users WHERE user_id = ? AND org_id = ? AND status = 'Active'", [(int) ($in["owner_id"] ?? 0), $uid]);
    if (!$owner) fail("User not found");
    q("UPDATE estimates SET owner_id = ? WHERE estimate_id = ? AND org_id = ?", [$owner[0]["user_id"], $e["estimate_id"], $uid]);
    log_event($e["estimate_id"], "Owner changed");
    respond(["success" => true, "message" => "Updated Successfully"]);

  case "delete":
    $ids = $in["ids"] ?? [];
    if (!is_array($ids) || !$ids) fail("Nothing selected");
    foreach ($ids as $id) {
      $e = own_estimate($id);
      q("UPDATE estimates SET deleted_at = NOW() WHERE estimate_id = ? AND org_id = ?", [$e["estimate_id"], $uid]);
    }
    respond(["success" => true, "message" => "Deleted Successfully"]);

  case "note_save":
    $e = own_estimate($in["id"] ?? 0);
    $body = text($in["body"] ?? "");
    $title = mb_substr(text($in["title"] ?? ""), 0, 255);
    if ($body === "" && empty($_FILES["files"])) fail("Note cannot be empty");
    $nid = (int) ($in["note_id"] ?? 0);
    if ($nid) {
      if (!q("SELECT 1 FROM estimate_notes WHERE note_id = ? AND estimate_id = ?", [$nid, $e["estimate_id"]])) fail("Note not found");
      q("UPDATE estimate_notes SET title = ?, body = ? WHERE note_id = ?", [$title, $body, $nid]);
      log_event($e["estimate_id"], "Note updated", $body);
    } else {
      q("INSERT INTO estimate_notes (estimate_id, title, body) VALUES (?, ?, ?)", [$e["estimate_id"], $title, $body]);
      $nid = new_id();
      log_event($e["estimate_id"], "Note created", trim($title . "\n" . $body));
    }
    store_uploads($e["estimate_id"], $nid);
    respond(["success" => true]);

  case "note_delete":
    $rows = q("SELECT n.* FROM estimate_notes n JOIN estimates e ON e.estimate_id = n.estimate_id WHERE n.note_id = ? AND e.org_id = ?", [(int) ($in["note_id"] ?? 0), $uid]);
    if (!$rows) fail("Note not found");
    $files = q("SELECT stored_name FROM estimate_attachments WHERE note_id = ?", [$rows[0]["note_id"]]);
    q("DELETE FROM estimate_notes WHERE note_id = ?", [$rows[0]["note_id"]]);
    remove_files($files);
    log_event($rows[0]["estimate_id"], "Note deleted");
    respond(["success" => true]);

  case "file_upload":
    $e = own_estimate($in["id"] ?? 0);
    if (!store_uploads($e["estimate_id"], null)) fail("Choose a file to upload");
    log_event($e["estimate_id"], "Attachment created", implode(", ", $_FILES["files"]["name"]));
    respond(["success" => true]);

  case "file_delete":
    $rows = q("SELECT a.* FROM estimate_attachments a JOIN estimates e ON e.estimate_id = a.estimate_id WHERE a.attachment_id = ? AND e.org_id = ?", [(int) ($in["attachment_id"] ?? 0), $uid]);
    if (!$rows) fail("File not found");
    q("DELETE FROM estimate_attachments WHERE attachment_id = ?", [$rows[0]["attachment_id"]]);
    remove_files($rows);
    log_event($rows[0]["estimate_id"], "Attachment deleted");
    respond(["success" => true]);

  default:
    fail("Unknown request");
  }
} catch (Throwable $ex) {
  try { $conn->rollback(); } catch (Throwable $x) {}
  fail("Something went wrong, please try again");
}
