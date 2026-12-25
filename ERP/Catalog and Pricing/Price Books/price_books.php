<?php
// backend of Catalog and Pricing > Price Books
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
  $rows = q("SELECT * FROM catalog_items WHERE item_id = ? AND org_id = ?", [(int) $id, $uid]);
  if (!$rows) fail("Record not found");
  return $rows[0];
}
function own_book($id) {
  global $uid;
  $rows = q("SELECT * FROM price_books WHERE price_book_id = ? AND org_id = ?", [(int) $id, $uid]);
  if (!$rows) fail("Record not found");
  return $rows[0];
}
function price_value($v) {
  if ($v === "" || $v === null) return 0;
  if (!is_numeric($v) || $v < 0 || $v > 9999999999999) fail("Please enter a valid amount");
  return round((float) $v, 2);
}

$action = $_GET["action"] ?? "";
require_once __DIR__ . "/../../includes/permission_gate.php";
perm_gate($uid, $me, "price_books", $action);

$writes = ["book_save", "book_delete", "book_active"];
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

  case "books":
    respond(["success" => true,
      "books" => q("SELECT * FROM price_books WHERE org_id = ? ORDER BY price_book_id DESC", [$uid]),
      "items" => q("SELECT item_id, name, unit_price FROM catalog_items WHERE org_id = ? ORDER BY name", [$uid])]);

  case "book":
    $book = own_book($_GET["id"] ?? 0);
    respond(["success" => true, "book" => $book,
      "rows" => q("SELECT r.*, i.name, i.unit_price FROM price_book_items r JOIN catalog_items i ON i.item_id = r.item_id WHERE r.price_book_id = ? ORDER BY r.row_id", [$book["price_book_id"]])]);

  case "book_save":
    $id = (int) ($in["id"] ?? 0);
    $old = $id ? own_book($id) : null;
    $name = trim((string) ($in["name"] ?? ""));
    if ($name === "" || mb_strlen($name) > 255) fail("Price Book Name is mandatory");
    if (q("SELECT 1 FROM price_books WHERE org_id = ? AND name = ? AND price_book_id <> ?", [$uid, $name, $id])) fail("A price book with this name already exists");
    // the type and the pricing scheme stay as they were created
    if ($old) { $in["type"] = $old["type"]; $in["pricing_scheme"] = $old["pricing_scheme"]; }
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
          $open = $e === "" || $e === null;
          if (!is_numeric($s) || (!$open && !is_numeric($e)) || $s < 0) fail("Enter the start and end quantity");
          if (!$open && $e < $s) fail("End Quantity should be greater than Start Quantity");
          if (count($seen[$key] ?? []) >= 50) fail("A service or part can have up to 50 quantity ranges");
          if (!empty($seen[$key])) {
            $prev = end($seen[$key]);
            if ($prev === null) fail("Only the last quantity range can have an empty End Quantity");
            if ($s <= $prev) fail("Quantity ranges of an item cannot overlap");
            if ($s > $prev + 1) fail("Quantity ranges of an item must be continuous");
          }
          $seen[$key][] = $open ? null : (float) $e;
          if ($open) $r["end_qty"] = null;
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
      q("INSERT INTO price_books (name, description, type, percent_type, percentage, round_off, decimal_places, pricing_scheme, include_discount, org_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", array_merge($vals, [$uid]));
      $id = new_id();
    }
    foreach ($rows as $r) {
      q("INSERT INTO price_book_items (price_book_id, item_id, start_qty, end_qty, custom_rate, discount) VALUES (?, ?, ?, ?, ?, ?)",
        [$id, (int) $r["item_id"], $r["start_qty"], $r["end_qty"], $r["custom_rate"], $r["discount"]]);
    }
    $conn->commit();
    respond(["success" => true, "id" => $id]);

  case "book_delete":
    foreach ((array) ($in["ids"] ?? []) as $id) q("DELETE FROM price_books WHERE price_book_id = ? AND org_id = ?", [(int) $id, $uid]);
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
