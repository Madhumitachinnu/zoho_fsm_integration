<?php
// saves the business details of the signed in user
header("Content-Type: application/json");
session_start();
require "../../../DB/db.php";
require "../../../DB/tenant.php";

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
  echo json_encode(["success" => false, "message" => "Invalid request"]);
  exit;
}

if (empty($_SESSION["user_id"]) || empty($_SESSION["org_id"])) {
  echo json_encode(["success" => false, "message" => "Session expired, please sign in again"]);
  exit;
}

$name = trim((string) ($_POST["business_name"] ?? ""));
$industry = (string) ($_POST["industry"] ?? "");
$industry_type = trim((string) ($_POST["industry_type"] ?? ""));
$country = trim((string) ($_POST["country"] ?? ""));
$state = trim((string) ($_POST["state"] ?? ""));
$currency = trim((string) ($_POST["currency"] ?? ""));

if ($name === "" || mb_strlen($name) > 150) {
  echo json_encode(["success" => false, "message" => "Enter the name of your Business"]);
  exit;
}

if (!in_array($industry, ["Residential", "Commercial"], true)) {
  echo json_encode(["success" => false, "message" => "Please choose an industry"]);
  exit;
}

if ($industry_type === "" || mb_strlen($industry_type) > 100) {
  echo json_encode(["success" => false, "message" => "Please select your industry type"]);
  exit;
}

if ($country === "" || $state === "" || $currency === "") {
  echo json_encode(["success" => false, "message" => "Please select your country and state"]);
  exit;
}

try {
  $user_id = (int) ($_SESSION["org_id"] ?? 0); // the organization (tenant) of the signed-in account
  $save = $conn->prepare("INSERT INTO business (org_id, business_name, industry, industry_type, country, state, currency) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE business_name = VALUES(business_name), industry = VALUES(industry), industry_type = VALUES(industry_type), country = VALUES(country), state = VALUES(state), currency = VALUES(currency)");
  $save->bind_param("issssss", $user_id, $name, $industry, $industry_type, $country, $state, $currency);
  $save->execute();
  $save->close();
  sync_org_name($conn, $user_id, $name);
  echo json_encode(["success" => true]);
} catch (mysqli_sql_exception $e) {
  echo json_encode(["success" => false, "message" => "Something went wrong, please try again"]);
}

$conn->close();
