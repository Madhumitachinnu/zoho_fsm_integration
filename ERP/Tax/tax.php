<?php
// GET: the country of the signed in user, which decides the tax fields
// POST: validates and saves the answer to "Does your organization collect Tax?"
header("Content-Type: application/json");
session_start();
require "../../DB/db.php";

function reply($data) {
  echo json_encode($data);
  exit;
}

function valid_date($value) {
  $d = DateTime::createFromFormat("Y-m-d", $value);
  return $d && $d->format("Y-m-d") === $value;
}

function valid_abn($value) {
  if (!preg_match('/^[0-9]{11}$/', $value)) return false;
  $weights = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
  $sum = 0;
  for ($i = 0; $i < 11; $i++) $sum += ((int) $value[$i] - ($i === 0 ? 1 : 0)) * $weights[$i];
  return $sum % 89 === 0;
}

// first two digits of a GSTIN
$gst_state_codes = [
  "Jammu and Kashmir" => "01", "Himachal Pradesh" => "02", "Punjab" => "03", "Chandigarh" => "04", "Uttarakhand" => "05",
  "Haryana" => "06", "Delhi" => "07", "Rajasthan" => "08", "Uttar Pradesh" => "09", "Bihar" => "10", "Sikkim" => "11",
  "Arunachal Pradesh" => "12", "Nagaland" => "13", "Manipur" => "14", "Mizoram" => "15", "Tripura" => "16", "Meghalaya" => "17",
  "Assam" => "18", "West Bengal" => "19", "Jharkhand" => "20", "Odisha" => "21", "Chhattisgarh" => "22", "Madhya Pradesh" => "23",
  "Gujarat" => "24", "Dadra and Nagar Haveli and Daman and Diu" => "26", "Maharashtra" => "27", "Karnataka" => "29", "Goa" => "30",
  "Lakshadweep" => "31", "Kerala" => "32", "Tamil Nadu" => "33", "Puducherry" => "34", "Andaman and Nicobar Islands" => "35",
  "Telangana" => "36", "Andhra Pradesh" => "37", "Ladakh" => "38"
];

if (empty($_SESSION["user_id"]) || empty($_SESSION["org_id"])) reply(["success" => false, "signed_in" => false, "message" => "Session expired, please sign in again"]);
$user_id = (int) ($_SESSION["org_id"] ?? 0); // the organization (tenant) of the signed-in account

try {
  $find = $conn->prepare("SELECT country, state, timezone FROM business WHERE org_id = ?");
  $find->bind_param("i", $user_id);
  $find->execute();
  $business = $find->get_result()->fetch_assoc();
  $find->close();

  // the earlier steps come first
  if (!$business) reply(["success" => false, "go" => "../GettingStarted/Business/business.html", "message" => "Please fill in your business details first"]);
  if ($business["timezone"] === null) reply(["success" => false, "go" => "../GettingStarted/Timezone/timezone.html", "message" => "Please choose your timezone first"]);

  $country = $business["country"];
  if ($_SERVER["REQUEST_METHOD"] !== "POST") reply(["success" => true, "country" => $country]);

  $choice = (string) ($_POST["choice"] ?? "");
  if (!in_array($choice, ["yes", "no", "later"], true)) reply(["success" => false, "message" => "Please select an option to proceed"]);

  $reg_no = null;
  $date = null;
  $taxes = [];
  $errors = [];

  if ($choice === "yes") {
    $input = strtoupper(trim((string) ($_POST["tax_reg_no"] ?? "")));
    $input_date = (string) ($_POST["tax_date"] ?? "");

    if (in_array($country, ["India", "United Kingdom", "United Arab Emirates", "Australia"], true)) {
      $reg_no = $country === "Australia" ? str_replace(" ", "", $input) : $input;
      if ($reg_no === "" || strlen($reg_no) > 50) {
        $errors["tax_reg_no"] = "This field is mandatory";
      } elseif ($country === "India") {
        if (!preg_match('/^[0-9]{2}(?:[A-Z]{5}[0-9]{4}[A-Z]|[A-Z]{4}[0-9]{5}[A-Z])[1-9A-Z][ZDC][0-9A-Z]$/', $reg_no)) {
          $errors["tax_reg_no"] = "Invalid GSTIN Number";
        } elseif (isset($gst_state_codes[$business["state"]]) && $gst_state_codes[$business["state"]] !== substr($reg_no, 0, 2)) {
          $errors["tax_reg_no"] = "Invalid GSTIN Number - State code not matching";
        }
      } elseif ($country === "United Arab Emirates" && !preg_match('/^[0-9]{15}$/', $reg_no)) {
        $errors["tax_reg_no"] = "Invalid registration number";
      } elseif ($country === "Australia" && !valid_abn($reg_no)) {
        $errors["tax_reg_no"] = "Invalid ABN number";
      }
    }

    if (in_array($country, ["United Arab Emirates", "Australia"], true)) {
      $date = $input_date;
      if ($date === "") {
        $errors["tax_date"] = "This field is mandatory";
      } elseif (!valid_date($date) || ($country === "United Arab Emirates" && $date < "2018-01-01")) {
        $errors["tax_date"] = "Select a valid registration date";
      }
    }

    if (in_array($country, ["United States", "Australia"], true)) {
      $rows = is_array($_POST["taxes"] ?? null) ? array_values($_POST["taxes"]) : [];
      if (!$rows) $errors["taxes"] = "Add atleast one tax detail";
      $names = [];
      foreach ($rows as $i => $row) {
        $name = trim((string) ($row["tax_name"] ?? ""));
        $rate = trim((string) ($row["tax_percentage"] ?? ""));
        $authority = trim((string) ($row["tax_authority"] ?? ""));

        if ($name === "") $errors["taxes.$i.tax_name"] = "Tax name is mandatory";
        elseif (preg_match('/[<>]/', $name) || mb_strlen($name) > 150) $errors["taxes.$i.tax_name"] = "Invalid characters found";
        elseif (in_array(mb_strtolower($name), $names, true)) $errors["taxes.$i.tax_name"] = "Tax name must be unique";
        $names[] = mb_strtolower($name);

        if ($rate === "") $errors["taxes.$i.tax_percentage"] = "Tax rate(%) is mandatory";
        elseif (!is_numeric($rate) || $rate <= 0 || $rate > 100) $errors["taxes.$i.tax_percentage"] = "Enter a valid tax rate";

        if ($country === "United States") {
          if ($authority === "") $errors["taxes.$i.tax_authority"] = "Tax authority is mandatory";
          elseif (preg_match('/[<>]/', $authority) || mb_strlen($authority) > 200) $errors["taxes.$i.tax_authority"] = "Invalid characters found";
        } else {
          $authority = null;
        }
        $taxes[] = [$name, $rate, $authority];
      }
    }
  }

  if ($errors) reply(["success" => false, "errors" => $errors]);

  $conn->begin_transaction();
  $save = $conn->prepare("INSERT INTO tax_configuration (org_id, collects_tax, tax_reg_no, tax_date) VALUES (?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE collects_tax = VALUES(collects_tax), tax_reg_no = VALUES(tax_reg_no), tax_date = VALUES(tax_date)");
  $save->bind_param("isss", $user_id, $choice, $reg_no, $date);
  $save->execute();
  $save->close();

  $clear = $conn->prepare("DELETE FROM tax_rate WHERE org_id = ?");
  $clear->bind_param("i", $user_id);
  $clear->execute();
  $clear->close();

  $add = $conn->prepare("INSERT INTO tax_rate (org_id, tax_name, tax_percentage, tax_authority) VALUES (?, ?, ?, ?)");
  foreach ($taxes as [$name, $rate, $authority]) {
    $add->bind_param("isss", $user_id, $name, $rate, $authority);
    $add->execute();
  }
  $add->close();
  $conn->commit();

  reply(["success" => true]);
} catch (mysqli_sql_exception $e) {
  try { $conn->rollback(); } catch (mysqli_sql_exception $ignored) {}
  reply(["success" => false, "message" => "Something went wrong, please try again"]);
}
