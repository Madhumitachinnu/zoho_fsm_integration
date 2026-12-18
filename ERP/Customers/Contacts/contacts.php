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

if (empty($_SESSION["user_id"])) {
  respond(["success" => false, "signed_in" => false, "message" => "Session expired, please sign in again"]);
}
$uid = (int) $_SESSION["user_id"];
session_write_close();

require "../../../DB/db.php";
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

$SALUTATIONS = ["Mr.", "Mrs.", "Ms.", "Dr.", "Prof."];
$FILTERS = ["name" => "c.full_name", "email" => "c.email", "phone" => "c.phone", "mobile" => "c.mobile", "company" => "CAST(c.company_id AS CHAR)"];
$SORTS = ["name" => "c.full_name", "company" => "c.company_id", "email" => "c.email", "mobile" => "c.mobile", "phone" => "c.phone", "created" => "c.contact_id"];
$PAGE_SIZES = [10, 25, 50, 100];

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
function like($s) { return "%" . addcslashes($s, "\\%_") . "%"; }
function text($v) { return trim((string) ($v ?? "")); }
function blank_null($v) { return $v === "" ? null : $v; }

function own_contact($id) {
  global $uid;
  $rows = q("SELECT * FROM contacts WHERE contact_id = ? AND signup_id = ? AND deleted_at IS NULL", [(int) $id, $uid]);
  if (!$rows) fail("Contact not found");
  return $rows[0];
}
function own_address($id, $contact_id = null) {
  global $uid;
  $rows = q("SELECT * FROM addresses WHERE address_id = ? AND signup_id = ? AND deleted_at IS NULL", [(int) $id, $uid]);
  if (!$rows || ($contact_id !== null && (int) $rows[0]["contact_id"] !== (int) $contact_id)) fail("Address not found");
  return $rows[0];
}
function own_price_book($id) {
  global $uid;
  $rows = q("SELECT price_book_id FROM price_books WHERE price_book_id = ? AND signup_id = ?", [(int) $id, $uid]);
  return (bool) $rows;
}

// returns [clean values, errors] for an address
function check_address($in) {
  $e = [];
  $v = [];
  foreach (["address_name" => 100, "street_1" => 150, "street_2" => 150, "city" => 100, "state" => 100, "zip_code" => 20, "country" => 100] as $f => $max) {
    $v[$f] = text($in[$f] ?? "");
    if (mb_strlen($v[$f]) > $max) $e[$f] = "Use at most $max characters";
  }
  if ($v["address_name"] === "") $e["address_name"] = "Address name is required";
  if ($v["zip_code"] !== "" && !preg_match('/^[A-Za-z0-9 \-]+$/', $v["zip_code"])) $e["zip_code"] = "Enter a valid zip code";
  return [$v, $e];
}
function insert_address($contact_id, $v) {
  global $uid;
  q("INSERT INTO addresses (signup_id, contact_id, address_name, street_1, street_2, city, state, zip_code, country) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [$uid, $contact_id, $v["address_name"], blank_null($v["street_1"]), blank_null($v["street_2"]), blank_null($v["city"]), blank_null($v["state"]), blank_null($v["zip_code"]), blank_null($v["country"])]);
  return new_id();
}

$action = $_GET["action"] ?? "";

$writes = ["save", "delete", "import", "address_save", "address_delete"];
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
    $where = "c.signup_id = ? AND c.deleted_at IS NULL";
    $args = [$uid];
    $search = text($_GET["q"] ?? "");
    if ($search !== "") {
      $where .= " AND (c.full_name LIKE ? OR c.email LIKE ? OR c.phone LIKE ? OR c.mobile LIKE ?)";
      array_push($args, like($search), like($search), like($search), like($search));
    }
    // quick filters arrive as {"name": "...", "email": "..."}, all of them have to match
    $quick = json_decode($_GET["filters"] ?? "{}", true);
    foreach ((is_array($quick) ? $quick : []) as $field => $value) {
      $value = text($value);
      if ($value === "" || !isset($FILTERS[$field])) continue;
      $where .= " AND " . $FILTERS[$field] . " LIKE ?";
      $args[] = like($value);
    }
    $sort = $SORTS[$_GET["sort"] ?? ""] ?? "c.contact_id";
    $dir = ($_GET["dir"] ?? "") === "asc" ? "ASC" : "DESC";
    // per=all sends every contact at once (capped), the page then filters, sorts and pages them itself
    $per = ($_GET["per"] ?? "") === "all" ? 5000 : (int) ($_GET["per"] ?? 10);
    if ($per !== 5000 && !in_array($per, $PAGE_SIZES, true)) $per = 10;
    $total = (int) q("SELECT COUNT(*) AS n FROM contacts c WHERE $where", $args)[0]["n"];
    $pages = max(1, (int) ceil($total / $per));
    $page = min(max(1, (int) ($_GET["page"] ?? 1)), $pages);
    $offset = ($page - 1) * $per;
    $rows = q("SELECT c.contact_id, c.full_name, c.company_id, c.email, c.mobile, c.phone, c.created_at FROM contacts c WHERE $where ORDER BY $sort $dir, c.contact_id DESC LIMIT $per OFFSET $offset", $args);
    // is there any contact at all (tells an empty account from an empty search)
    $any = (int) q("SELECT COUNT(*) AS n FROM contacts WHERE signup_id = ? AND deleted_at IS NULL", [$uid])[0]["n"];
    respond(["success" => true, "rows" => $rows, "total" => $total, "page" => $page, "per" => $per, "pages" => $pages, "any" => $any > 0]);

  case "get":
    $c = own_contact($_GET["id"] ?? 0);
    $book = $c["price_book_id"] ? q("SELECT name FROM price_books WHERE price_book_id = ? AND signup_id = ?", [$c["price_book_id"], $uid]) : [];
    $c["price_book_name"] = $book ? $book[0]["name"] : null;
    respond(["success" => true, "contact" => $c,
      "addresses" => q("SELECT * FROM addresses WHERE contact_id = ? AND signup_id = ? AND deleted_at IS NULL ORDER BY address_id", [$c["contact_id"], $uid])]);

  case "price_books":
    // active books, plus the one the contact already uses even if it was switched off since
    respond(["success" => true, "books" => q("SELECT price_book_id, name FROM price_books WHERE signup_id = ? AND (is_active = 1 OR price_book_id = ?) ORDER BY name", [$uid, (int) ($_GET["include"] ?? 0)])]);

  case "save":
    $id = (int) ($in["id"] ?? 0);
    $old = $id ? own_contact($id) : null;
    $e = [];
    $sal = text($in["salutation"] ?? "");
    if ($sal !== "" && !in_array($sal, $SALUTATIONS, true)) $e["salutation"] = "Choose a valid salutation";
    $first = text($in["first_name"] ?? "");
    if (mb_strlen($first) > 40) $e["first_name"] = "First name can have at most 40 characters";
    $last = text($in["last_name"] ?? "");
    if ($last === "") $e["last_name"] = "Last name is required";
    elseif (mb_strlen($last) > 80) $e["last_name"] = "Last name can have at most 80 characters";
    $email = text($in["email"] ?? "");
    if ($email === "") $e["email"] = "Email is required";
    elseif (mb_strlen($email) > 150 || !filter_var($email, FILTER_VALIDATE_EMAIL)) $e["email"] = "Enter a valid email address";
    $nums = [];
    foreach (["phone", "mobile"] as $f) {
      $nums[$f] = text($in[$f] ?? "");
      if ($nums[$f] !== "" && (mb_strlen($nums[$f]) > 30 || !preg_match('/^[0-9 +\-()]+$/', $nums[$f]))) $e[$f] = "Use only digits, spaces and + - ( )";
    }
    $book = null;
    if (text($in["price_book_id"] ?? "") !== "") {
      $book = (int) $in["price_book_id"];
      if (!own_price_book($book)) $e["price_book_id"] = "Choose a price book from the list";
    }
    // new addresses typed while the contact does not exist yet, the contact then points at them by temporary key
    $drafts = [];
    foreach ((array) ($in["new_addresses"] ?? []) as $d) {
      if (!is_array($d) || empty($d["tmp"])) continue;
      list($v, $ae) = check_address($d);
      if ($ae) $e["address"] = "One of the new addresses is not valid";
      $drafts[(string) $d["tmp"]] = $v;
    }
    $svc = text($in["service_address_id"] ?? "");
    $bil = text($in["billing_address_id"] ?? "");
    if ($old) {
      // a picked address has to belong to this contact
      if ($svc !== "" && !isset($drafts[$svc])) { if (!is_numeric($svc) || !q("SELECT 1 FROM addresses WHERE address_id = ? AND contact_id = ? AND signup_id = ? AND deleted_at IS NULL", [(int) $svc, $id, $uid])) $e["service_address_id"] = "Choose an address of this contact"; }
      if ($bil !== "" && !isset($drafts[$bil])) { if (!is_numeric($bil) || !q("SELECT 1 FROM addresses WHERE address_id = ? AND contact_id = ? AND signup_id = ? AND deleted_at IS NULL", [(int) $bil, $id, $uid])) $e["billing_address_id"] = "Choose an address of this contact"; }
    } else {
      if ($svc !== "" && !isset($drafts[$svc])) $e["service_address_id"] = "Choose an address of this contact";
      if ($bil !== "" && !isset($drafts[$bil])) $e["billing_address_id"] = "Choose an address of this contact";
    }
    if ($e) fail("Please correct the highlighted fields", $e);

    $conn->begin_transaction();
    $vals = [blank_null($sal), blank_null($first), $last, $email, blank_null($nums["phone"]), blank_null($nums["mobile"]), $book];
    if ($id) {
      q("UPDATE contacts SET salutation = ?, first_name = ?, last_name = ?, email = ?, phone = ?, mobile = ?, price_book_id = ? WHERE contact_id = ? AND signup_id = ?", array_merge($vals, [$id, $uid]));
    } else {
      q("INSERT INTO contacts (salutation, first_name, last_name, email, phone, mobile, price_book_id, signup_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", array_merge($vals, [$uid]));
      $id = new_id();
    }
    $made = [];
    foreach ($drafts as $tmp => $v) $made[$tmp] = insert_address($id, $v);
    $svc_id = $svc === "" ? null : (int) ($made[$svc] ?? $svc);
    $bil_id = $bil === "" ? null : (int) ($made[$bil] ?? $bil);
    q("UPDATE contacts SET service_address_id = ?, billing_address_id = ? WHERE contact_id = ? AND signup_id = ?", [$svc_id, $bil_id, $id, $uid]);
    $conn->commit();
    respond(["success" => true, "id" => $id]);

  case "import":
    $rows = (array) ($in["rows"] ?? []);
    if (!$rows || count($rows) > 50000) fail("The file has no records to import");
    $book_map = [];
    foreach (q("SELECT price_book_id, name FROM price_books WHERE signup_id = ?", [$uid]) as $b) {
      $book_map[strtolower(trim($b["name"]))] = (int) $b["price_book_id"];
    }
    $sal_map = [];
    foreach ($SALUTATIONS as $s) {
      $sal_map[strtolower($s)] = $s;
      $sal_map[rtrim(strtolower($s), ".")] = $s;
    }
    $added = 0;
    $skipped = 0;
    $conn->begin_transaction();
    foreach ($rows as $r) {
      if (!is_array($r)) { $skipped++; continue; }
      $last = text($r["last_name"] ?? "");
      $email = text($r["email"] ?? "");
      if ($last === "" || mb_strlen($last) > 80 || $email === "" || mb_strlen($email) > 150 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $skipped++;
        continue;
      }
      $phone = text($r["phone"] ?? "");
      $mobile = text($r["mobile"] ?? "");
      if (($phone !== "" && (mb_strlen($phone) > 30 || !preg_match('/^[0-9 +\-()]+$/', $phone))) ||
          ($mobile !== "" && (mb_strlen($mobile) > 30 || !preg_match('/^[0-9 +\-()]+$/', $mobile)))) {
        $skipped++;
        continue;
      }
      $sal_raw = strtolower(text($r["salutation"] ?? ""));
      $sal = $sal_map[$sal_raw] ?? "";
      $first = mb_substr(text($r["first_name"] ?? ""), 0, 40);
      $book_name = strtolower(text($r["price_book"] ?? ""));
      $book_id = $book_name !== "" && isset($book_map[$book_name]) ? $book_map[$book_name] : null;
      q("INSERT INTO contacts (salutation, first_name, last_name, email, phone, mobile, price_book_id, signup_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [blank_null($sal), blank_null($first), $last, $email, blank_null($phone), blank_null($mobile), $book_id, $uid]);
      $added++;
    }
    $conn->commit();
    respond(["success" => true, "added" => $added, "skipped" => $skipped]);

  case "delete":
    // one id or a list of ids, every one has to be this account's
    $ids = isset($in["ids"]) ? (array) $in["ids"] : [$in["id"] ?? 0];
    $owned = [];
    foreach ($ids as $one) $owned[] = (int) own_contact($one)["contact_id"];
    $conn->begin_transaction();
    foreach ($owned as $cid) {
      q("UPDATE addresses SET deleted_at = NOW() WHERE contact_id = ? AND signup_id = ? AND deleted_at IS NULL", [$cid, $uid]);
      q("UPDATE contacts SET deleted_at = NOW() WHERE contact_id = ? AND signup_id = ?", [$cid, $uid]);
    }
    $conn->commit();
    respond(["success" => true]);

  case "address_list":
    $c = own_contact($_GET["contact_id"] ?? 0);
    respond(["success" => true, "addresses" => q("SELECT * FROM addresses WHERE contact_id = ? AND signup_id = ? AND deleted_at IS NULL ORDER BY address_id", [$c["contact_id"], $uid]),
      "service_address_id" => $c["service_address_id"], "billing_address_id" => $c["billing_address_id"]]);

  case "address_save":
    $c = own_contact($in["contact_id"] ?? 0);
    list($v, $e) = check_address($in);
    if ($e) fail("Please correct the highlighted fields", $e);
    $id = (int) ($in["id"] ?? 0);
    $conn->begin_transaction();
    if ($id) {
      own_address($id, $c["contact_id"]);
      q("UPDATE addresses SET address_name = ?, street_1 = ?, street_2 = ?, city = ?, state = ?, zip_code = ?, country = ? WHERE address_id = ? AND signup_id = ?",
        [$v["address_name"], blank_null($v["street_1"]), blank_null($v["street_2"]), blank_null($v["city"]), blank_null($v["state"]), blank_null($v["zip_code"]), blank_null($v["country"]), $id, $uid]);
    } else {
      $id = insert_address($c["contact_id"], $v);
    }
    // use_as: {service: true|false, billing: true|false}, a missing key leaves that pick alone
    $use = (array) ($in["use_as"] ?? []);
    foreach (["service" => "service_address_id", "billing" => "billing_address_id"] as $key => $col) {
      if (!array_key_exists($key, $use)) continue;
      if ($use[$key]) q("UPDATE contacts SET $col = ? WHERE contact_id = ? AND signup_id = ?", [$id, $c["contact_id"], $uid]);
      else q("UPDATE contacts SET $col = NULL WHERE contact_id = ? AND signup_id = ? AND $col = ?", [$c["contact_id"], $uid, $id]);
    }
    $conn->commit();
    respond(["success" => true, "id" => $id]);

  case "address_delete":
    $a = own_address($in["id"] ?? 0);
    $conn->begin_transaction();
    q("UPDATE addresses SET deleted_at = NOW() WHERE address_id = ? AND signup_id = ?", [$a["address_id"], $uid]);
    q("UPDATE contacts SET service_address_id = NULL WHERE service_address_id = ? AND signup_id = ?", [$a["address_id"], $uid]);
    q("UPDATE contacts SET billing_address_id = NULL WHERE billing_address_id = ? AND signup_id = ?", [$a["address_id"], $uid]);
    $conn->commit();
    respond(["success" => true]);

  default:
    fail("Invalid request");
  }
} catch (mysqli_sql_exception $e) {
  error_log($e->getMessage());
  fail("Something went wrong, please try again");
}
