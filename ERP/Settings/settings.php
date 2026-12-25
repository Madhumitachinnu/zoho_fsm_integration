<?php
// backend of Setup > General (Organization Details, Fiscal Year, Currency, Service Locations)
session_start();
header("X-Content-Type-Options: nosniff");

function respond($data) {
  header("Content-Type: application/json");
  echo json_encode($data);
  exit;
}
function fail($message, $field = null) {
  $out = ["success" => false, "message" => $message];
  if ($field) $out["field"] = $field;
  respond($out);
}

if (empty($_SESSION["user_id"]) || empty($_SESSION["org_id"])) {
  respond(["success" => false, "signed_in" => false, "message" => "Session expired, please sign in again"]);
}
$uid = (int) ($_SESSION["org_id"] ?? 0);      // the organization (tenant): every row is filtered by it
$sid = (int) $_SESSION["user_id"];              // the signed-in account (signup)
$me = (int) ($_SESSION["fsm_user_id"] ?? 0);    // the workforce user acting inside the org (users.user_id)
session_write_close();

require "../../DB/db.php";
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

$LOGO_DIR = __DIR__ . "/Logo";
// saved files start with this line, so opening one directly by its URL shows nothing
const FILE_GUARD = '<?php exit; __halt_compiler();';
function read_saved($path) { return substr(file_get_contents($path), strlen(FILE_GUARD)); }
$DATE_FORMATS = ["MM-dd-yy", "MM/dd/yy", "MM.dd.yy", "dd-MM-yy", "dd/MM/yy", "dd.MM.yy", "yy-MM-dd", "yy/MM/dd", "yy.MM.dd", "MM-dd-yyyy", "MM/dd/yyyy", "MM.dd.yyyy", "dd-MM-yyyy", "dd/MM/yyyy", "dd.MM.yyyy", "yyyy-MM-dd", "yyyy/MM/dd", "yyyy.MM.dd", "dd MMM yyyy", "dd MMMM yyyy", "MMMM dd, yyyy", "EEE, MMMM dd, yyyy", "EEEEEE, MMMM dd, yyyy", "MMM dd, yyyy", "yyyy MM dd", "yyyy年MM月dd日"];
$WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
$MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
$PROFILES = ["Administrator"];
$FISCAL_FORMATS = ["4-4-5", "4-5-4", "5-4-4", "3-3-3-4", "3-3-4-3", "3-4-3-3", "4-3-3-3"];
$SEPARATORS = ["Period", "Comma", "Space"];

function q($sql, $params = []) {
  global $conn;
  $st = $conn->prepare($sql);
  if ($params) $st->bind_param(str_repeat("s", count($params)), ...$params);
  $st->execute();
  $res = $st->get_result();
  return $res === false ? [] : $res->fetch_all(MYSQLI_ASSOC);
}
function body() {
  $d = json_decode($_POST["data"] ?? "{}", true);
  return is_array($d) ? $d : [];
}
function str($d, $key, $max, $label) {
  $v = trim((string) ($d[$key] ?? ""));
  if (mb_strlen($v) > $max) fail($label . " should not exceed " . $max . " characters", $key);
  return $v;
}
function business() {
  global $uid;
  $b = q("SELECT * FROM business WHERE org_id = ?", [$uid]);
  if (!$b) respond(["success" => false, "no_business" => true, "message" => "Please fill in your business details first"]);
  $o = q("SELECT name FROM organizations WHERE org_id = ?", [$uid]);
  if ($o) $b[0]["business_name"] = $o[0]["name"]; // the organization record is the single source of the company name
  return $b[0];
}
function settings() {
  global $uid;
  q("INSERT IGNORE INTO org_settings (org_id) VALUES (?)", [$uid]);
  return q("SELECT * FROM org_settings WHERE org_id = ?", [$uid])[0];
}
// business.currency looks like "INR - Indian Rupee"
function base_currency($b) {
  $parts = explode(" - ", (string) $b["currency"], 2);
  $code = strtoupper(substr(trim($parts[0]), 0, 3));
  $name = trim($parts[1] ?? $code);
  return [$code ?: "INR", $name ?: "Indian Rupee"];
}
function ensure_base() {
  global $uid;
  [$code, $name] = base_currency(business());
  if (!q("SELECT 1 FROM org_currencies WHERE org_id = ? AND is_base = 1", [$uid])) {
    q("DELETE FROM org_currencies WHERE org_id = ? AND code = ?", [$uid, $code]);
    q("INSERT INTO org_currencies (org_id, code, name, exchange_rate, is_base) VALUES (?, ?, ?, 1, 1)", [$uid, $code, $name]);
  }
}
function valid_time($t) { return (bool) preg_match('/^(0[1-9]|1[0-2]):[0-5]\d (AM|PM)$/', $t); }
function minutes($t) {
  [$hm, $ap] = explode(" ", $t);
  [$h, $m] = array_map("intval", explode(":", $hm));
  return ($h % 12 + ($ap === "PM" ? 12 : 0)) * 60 + $m;
}
function require_post() {
  if ($_SERVER["REQUEST_METHOD"] !== "POST" || ($_SERVER["HTTP_X_REQUESTED_WITH"] ?? "") !== "XMLHttpRequest") fail("Invalid request");
}

$action = $_GET["action"] ?? "";
if (!in_array($action, ["me", "org", "currencies", "locations", "logo"], true)) require_post();

switch ($action) {
  case "me":
    $u = q("SELECT s.full_name, s.email, (SELECT name FROM organizations WHERE org_id = s.org_id) AS business_name, b.currency FROM signup s LEFT JOIN business b ON b.org_id = s.org_id WHERE s.signup_id = ?", [$sid]);
    if (!$u) fail("Account not found");
    respond(["success" => true, "user" => $u[0] + ["id" => $me]]);

  case "org":
    $b = business();
    $s = settings();
    [$code, $name] = base_currency($b);
    unset($s["logo_stored"]);
    $s["has_logo"] = $s["logo_name"] !== null;
    $s["hours"] = json_decode($s["hours_json"] ?? "null", true);
    $s["profiles"] = array_values(array_intersect($PROFILES, json_decode($s["tz_profiles"] ?? "[]", true) ?: []));
    unset($s["hours_json"], $s["tz_profiles"]);
    respond(["success" => true, "business" => $b, "settings" => $s, "currency" => ["code" => $code, "name" => $name]]);

  case "org_save":
    $b = business();
    $d = body();
    $company = str($d, "company", 150, "Company Name");
    if ($company === "") fail("Company Name is mandatory", "company");
    $industry = (string) ($d["industry"] ?? "");
    if (!in_array($industry, ["Residential", "Commercial"], true)) fail("Please choose an industry", "industry");
    $type = str($d, "industry_type", 100, "Industry");
    $website = str($d, "website", 255, "Website");
    if ($website !== "" && !preg_match('~^(https?://)?([a-z0-9-]+\.)+[a-z]{2,}(:\d+)?(/\S*)?$~i', $website)) fail("Please enter a valid Website", "website");
    $phones = [];
    foreach (["phone" => "Phone", "mobile" => "Mobile", "fax" => "Fax"] as $k => $label) {
      $v = str($d, $k, 30, $label);
      if ($v !== "" && !preg_match('/^\+?[0-9 ()\-.]{3,30}$/', $v)) fail("Please enter a valid " . $label, $k);
      $phones[$k] = $v;
    }
    $country = str($d, "country", 100, "Business Location");
    $street = str($d, "street", 255, "Street");
    $city = str($d, "city", 100, "City");
    $state = str($d, "state", 100, "State");
    $zip = str($d, "zip", 20, "Zip Code");
    $tz = (string) ($d["timezone"] ?? "");
    if (!preg_match('~^[A-Za-z0-9_+\-/]{2,64}$~', $tz)) fail("Time Zone is mandatory", "timezone");
    if (!in_array($d["date_format"] ?? "", $DATE_FORMATS, true)) fail("Date Format is mandatory", "date_format");
    if (!in_array($d["time_format"] ?? "", ["24 Hours", "12 Hours"], true)) fail("Time Format is mandatory", "time_format");
    if (!in_array($d["distance_unit"] ?? "", ["Kilometres", "Miles"], true)) fail("Distance Unit is mandatory", "distance_unit");
    settings();
    q("UPDATE business SET business_name = ?, industry = ?, industry_type = ?, country = ?, state = ?, timezone = ? WHERE org_id = ?",
      [$company, $industry, $type, $country, $state, $tz, $uid]);
    q("UPDATE organizations SET name = ? WHERE org_id = ?", [$company, $uid]); // the organization record is the single source of the company name
    q("UPDATE org_settings SET website = ?, phone = ?, mobile = ?, fax = ?, street = ?, city = ?, zip = ?, date_format = ?, time_format = ?, distance_unit = ? WHERE org_id = ?",
      [$website, $phones["phone"], $phones["mobile"], $phones["fax"], $street, $city, $zip, $d["date_format"], $d["time_format"], $d["distance_unit"], $uid]);
    respond(["success" => true]);

  case "logo":
    $s = settings();
    if (!$s["logo_stored"] || !is_file($LOGO_DIR . "/" . $s["logo_stored"] . ".php")) { http_response_code(404); exit; }
    header("Content-Type: " . $s["logo_type"]);
    header("Cache-Control: private, max-age=0");
    echo read_saved($LOGO_DIR . "/" . $s["logo_stored"] . ".php");
    exit;

  case "logo_upload":
    business();
    $f = $_FILES["files"] ?? null;
    if (!$f || !isset($f["name"][0]) || $f["error"][0] !== UPLOAD_ERR_OK) fail("Could not upload the logo");
    if ($f["size"][0] > 1024 * 1024) fail("Logo size should not exceed 1 MB");
    $types = ["image/png" => "png", "image/jpeg" => "jpg", "image/gif" => "gif", "image/bmp" => "bmp"];
    $info = @getimagesize($f["tmp_name"][0]);
    if (!$info || !isset($types[$info["mime"]])) fail("Upload a logo of type jpg, jpeg, png, gif or bmp");
    if (!is_dir($LOGO_DIR)) mkdir($LOGO_DIR, 0775, true);
    $old = settings()["logo_stored"];
    $stored = bin2hex(random_bytes(16));
    if (!is_uploaded_file($f["tmp_name"][0]) || file_put_contents($LOGO_DIR . "/" . $stored . ".php", FILE_GUARD . file_get_contents($f["tmp_name"][0])) === false) fail("Could not upload the logo");
    q("UPDATE org_settings SET logo_name = ?, logo_stored = ?, logo_type = ? WHERE org_id = ?", [mb_substr(basename($f["name"][0]), 0, 255), $stored, $info["mime"], $uid]);
    if ($old && is_file($LOGO_DIR . "/" . $old . ".php")) unlink($LOGO_DIR . "/" . $old . ".php");
    respond(["success" => true]);

  case "logo_delete":
    $old = settings()["logo_stored"];
    q("UPDATE org_settings SET logo_name = NULL, logo_stored = NULL, logo_type = NULL WHERE org_id = ?", [$uid]);
    if ($old && is_file($LOGO_DIR . "/" . $old . ".php")) unlink($LOGO_DIR . "/" . $old . ".php");
    respond(["success" => true]);

  case "hours_save":
    business();
    $d = body();
    $type = (string) ($d["type"] ?? "");
    if (!in_array($type, ["24x7", "24x5", "custom"], true)) fail("Please choose the business hours");
    $week = (string) ($d["week_start"] ?? "");
    if ($week !== "" && !in_array($week, $WEEKDAYS, true)) fail("Please choose a valid weekday", "week_start");
    $mode = (string) ($d["mode"] ?? "same");
    if (!in_array($mode, ["same", "different"], true)) $mode = "same";
    $hours = ["days" => [], "start" => null, "end" => null, "per_day" => []];
    if ($type !== "24x7") {
      $days = array_values(array_intersect($WEEKDAYS, (array) ($d["days"] ?? [])));
      if (!$days) fail("Please select the business days", "days");
      $hours["days"] = $days;
    }
    if ($type === "custom") {
      if ($mode === "same") {
        $start = (string) ($d["start"] ?? ""); $end = (string) ($d["end"] ?? "");
        if (!valid_time($start) || !valid_time($end)) fail("Please enter a valid time", "start");
        if (minutes($end) <= minutes($start)) fail("End time should be greater than start time", "start");
        $hours["start"] = $start; $hours["end"] = $end;
      } else {
        foreach ($hours["days"] as $day) {
          $p = $d["per_day"][$day] ?? [];
          $start = (string) ($p["start"] ?? ""); $end = (string) ($p["end"] ?? "");
          if (!valid_time($start) || !valid_time($end)) fail("Please enter a valid time for " . $day, "days");
          if (minutes($end) <= minutes($start)) fail("End time should be greater than start time for " . $day, "days");
          $hours["per_day"][$day] = ["start" => $start, "end" => $end];
        }
      }
    }
    settings();
    q("UPDATE org_settings SET hours_type = ?, week_start = ?, timing_mode = ?, hours_json = ? WHERE org_id = ?", [$type, $week, $mode, json_encode($hours), $uid]);
    respond(["success" => true]);

  case "profiles_save":
    business();
    $list = array_values(array_intersect($PROFILES, (array) (body()["profiles"] ?? [])));
    settings();
    q("UPDATE org_settings SET tz_profiles = ? WHERE org_id = ?", [json_encode($list), $uid]);
    respond(["success" => true]);

  case "fiscal_save":
    business();
    $d = body();
    $name = q("SELECT full_name FROM signup WHERE signup_id = ?", [$sid])[0]["full_name"];
    settings();
    if (($d["type"] ?? "") === "standard") {
      if (!in_array($d["month"] ?? "", $MONTHS, true)) fail("Please choose a month", "month");
      q("UPDATE org_settings SET fiscal_type = 'standard', fiscal_month = ?, fiscal_set_by = ?, fiscal_set_at = NOW() WHERE org_id = ?", [$d["month"], $name, $uid]);
    } elseif (($d["type"] ?? "") === "custom") {
      if (!in_array($d["format"] ?? "", $FISCAL_FORMATS, true)) fail("Please choose a format", "format");
      $day = (int) ($d["day"] ?? 0);
      if ($day < 1 || $day > 31) fail("Please choose a start date", "day");
      if (!in_array($d["start_month"] ?? "", $MONTHS, true)) fail("Please choose a start month", "day");
      $max = (int) date("t", mktime(0, 0, 0, array_search($d["start_month"], $MONTHS) + 1, 1, 2023));
      if ($day > $max) fail("Please choose a valid start date", "day");
      $display = ($d["display"] ?? "") === "end" ? "end" : "start";
      $period = in_array($d["period"] ?? "", ["Number by Year", "Number by Quarter"], true) ? $d["period"] : "Number by Year";
      q("UPDATE org_settings SET fiscal_type = 'custom', fiscal_format = ?, fiscal_start_day = ?, fiscal_start_month = ?, fiscal_display = ?, fiscal_period_display = ?, fiscal_surplus = ?, fiscal_set_by = ?, fiscal_set_at = NOW() WHERE org_id = ?",
        [$d["format"], $day, $d["start_month"], $display, $period, empty($d["surplus"]) ? 0 : 1, $name, $uid]);
    } else fail("Please choose the fiscal year type");
    respond(["success" => true]);

  case "org_delete":
    business();
    if (trim((string) (body()["confirm"] ?? "")) !== "DELETE") fail("Type DELETE to confirm", "confirm");
    $files = array_merge(
      q("SELECT a.stored_name FROM catalog_attachments a JOIN catalog_items i ON i.item_id = a.item_id WHERE i.org_id = ?", [$uid])
    );
    $logo = settings()["logo_stored"];
    $conn->begin_transaction();
    foreach (["catalog_items", "catalog_job_sheets", "catalog_views", "price_books", "service_locations", "org_currencies", "org_settings", "tax_rate", "tax_configuration", "business"] as $t) {
      q("DELETE FROM `$t` WHERE org_id = ?", [$uid]);
    }
    $conn->commit();
    foreach ($files as $r) { $p = __DIR__ . "/Attachments/" . $r["stored_name"] . ".php"; if (is_file($p)) unlink($p); }
    if ($logo && is_file($LOGO_DIR . "/" . $logo . ".php")) unlink($LOGO_DIR . "/" . $logo . ".php");
    respond(["success" => true]);

  case "currencies":
    ensure_base();
    respond(["success" => true, "currencies" => q("SELECT * FROM org_currencies WHERE org_id = ? ORDER BY is_base DESC, name", [$uid])]);

  case "currency_save":
    ensure_base();
    $d = body();
    $id = (int) ($d["id"] ?? 0);
    $row = null;
    if ($id) {
      $r = q("SELECT * FROM org_currencies WHERE currency_id = ? AND org_id = ?", [$id, $uid]);
      if (!$r) fail("Record not found");
      $row = $r[0];
    } else {
      $code = strtoupper((string) ($d["code"] ?? ""));
      $name = trim((string) ($d["name"] ?? ""));
      if (!preg_match('/^[A-Z]{3}$/', $code) || $name === "" || mb_strlen($name) > 60) fail("Currency is mandatory", "code");
      if (q("SELECT 1 FROM org_currencies WHERE org_id = ? AND code = ?", [$uid, $code])) fail("This currency already exists", "code");
    }
    $base = $row && $row["is_base"];
    $rate = trim((string) ($d["rate"] ?? ""));
    if ($base) $rate = "1";
    if ($rate === "") fail("Exchange Rate is mandatory", "rate");
    if (!is_numeric($rate) || $rate <= 0 || $rate > 9999999999999 || !preg_match('/^\d+(\.\d{1,9})?$/', $rate)) fail("Please enter a valid Exchange Rate", "rate");
    $ts = (string) ($d["thousand"] ?? "");
    if (!in_array($ts, $SEPARATORS, true)) fail("Thousand Seperator is mandatory", "thousand");
    $places = trim((string) ($d["places"] ?? ""));
    if ($places === "") fail("Decimal Spaces is mandatory", "places");
    if (!preg_match('/^\d$/', $places) || $places > 4) fail("Decimal Spaces should be between 0 and 4", "places");
    $ds = (string) ($d["decimal"] ?? "");
    if (!in_array($ds, $SEPARATORS, true)) fail("Decimal Seperator is mandatory", "decimal");
    if ($ds === $ts) fail("Thousand Seperator and Decimal Seperator cannot be the same", "decimal");
    if ($row) {
      q("UPDATE org_currencies SET exchange_rate = ?, thousand_sep = ?, decimal_places = ?, decimal_sep = ? WHERE currency_id = ?", [$rate, $ts, $places, $ds, $id]);
    } else {
      q("INSERT INTO org_currencies (org_id, code, name, exchange_rate, thousand_sep, decimal_places, decimal_sep) VALUES (?, ?, ?, ?, ?, ?, ?)", [$uid, $code, $name, $rate, $ts, $places, $ds]);
    }
    respond(["success" => true]);

  case "currency_delete":
    $id = (int) (body()["id"] ?? 0);
    $r = q("SELECT is_base FROM org_currencies WHERE currency_id = ? AND org_id = ?", [$id, $uid]);
    if (!$r) fail("Record not found");
    if ($r[0]["is_base"]) fail("Base currency cannot be deleted");
    q("DELETE FROM org_currencies WHERE currency_id = ?", [$id]);
    respond(["success" => true]);

  case "locations":
    respond(["success" => true, "locations" => q("SELECT * FROM service_locations WHERE org_id = ? ORDER BY name", [$uid])]);

  case "location_save":
    business();
    $d = body();
    $id = (int) ($d["id"] ?? 0);
    if ($id && !q("SELECT 1 FROM service_locations WHERE location_id = ? AND org_id = ?", [$id, $uid])) fail("Record not found");
    $name = str($d, "name", 120, "Address Name");
    if ($name === "") fail("Address Name is mandatory", "name");
    $v = [];
    foreach (["street1" => ["Street 1", 255], "street2" => ["Street 2", 255], "city" => ["City", 100], "state" => ["State", 100], "zip" => ["Zip Code", 20], "country" => ["Country", 100]] as $k => $m) {
      $v[$k] = str($d, $k, $m[1], $m[0]);
    }
    $lat = trim((string) ($d["latitude"] ?? "")); $lng = trim((string) ($d["longitude"] ?? ""));
    if (($lat === "") !== ($lng === "")) fail("Enter both Latitude and Longitude", $lat === "" ? "latitude" : "longitude");
    if ($lat !== "" && (!is_numeric($lat) || $lat < -90 || $lat > 90)) fail("Latitude should be between -90 and 90", "latitude");
    if ($lng !== "" && (!is_numeric($lng) || $lng < -180 || $lng > 180)) fail("Longitude should be between -180 and 180", "longitude");
    if ($lat === "" && implode("", $v) === "") fail("Unable to locate address", "street1");
    $lat = $lat === "" ? null : round((float) $lat, 7);
    $lng = $lng === "" ? null : round((float) $lng, 7);
    if (q("SELECT 1 FROM service_locations WHERE org_id = ? AND name = ? AND location_id <> ?", [$uid, $name, $id])) fail("Address Name already exists", "name");
    $params = [$name, $v["street1"], $v["street2"], $v["city"], $v["state"], $v["zip"], $v["country"], $lat, $lng];
    if ($id) q("UPDATE service_locations SET name = ?, street1 = ?, street2 = ?, city = ?, state = ?, zip = ?, country = ?, latitude = ?, longitude = ? WHERE location_id = ?", array_merge($params, [$id]));
    else q("INSERT INTO service_locations (name, street1, street2, city, state, zip, country, latitude, longitude, org_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", array_merge($params, [$uid]));
    respond(["success" => true]);

  case "location_delete":
    $id = (int) (body()["id"] ?? 0);
    if (!q("SELECT 1 FROM service_locations WHERE location_id = ? AND org_id = ?", [$id, $uid])) fail("Record not found");
    q("DELETE FROM service_locations WHERE location_id = ?", [$id]);
    respond(["success" => true]);
}
fail("Unknown action");
