<?php
// saves the timezone and language of the signed in user
header("Content-Type: application/json");
session_start();
require "../../../DB/db.php";

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
  echo json_encode(["success" => false, "message" => "Invalid request"]);
  exit;
}

if (empty($_SESSION["user_id"]) || empty($_SESSION["org_id"])) {
  echo json_encode(["success" => false, "message" => "Session expired, please sign in again"]);
  exit;
}

$timezone = (string) ($_POST["timezone"] ?? "");
$language = trim((string) ($_POST["language"] ?? ""));

if (!in_array($timezone, DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC), true)) {
  echo json_encode(["success" => false, "message" => "Please choose a timezone"]);
  exit;
}

if ($language === "" || mb_strlen($language) > 120) {
  echo json_encode(["success" => false, "message" => "Please choose a language"]);
  exit;
}

try {
  $user_id = (int) ($_SESSION["org_id"] ?? 0); // the organization (tenant) of the signed-in account
  $find = $conn->prepare("SELECT 1 FROM business WHERE org_id = ?");
  $find->bind_param("i", $user_id);
  $find->execute();
  $find->store_result();
  $exists = $find->num_rows > 0;
  $find->close();

  if (!$exists) {
    echo json_encode(["success" => false, "message" => "Please fill in your business details first"]);
    exit;
  }

  $save = $conn->prepare("UPDATE business SET timezone = ?, language = ? WHERE org_id = ?");
  $save->bind_param("ssi", $timezone, $language, $user_id);
  $save->execute();
  $save->close();
  echo json_encode(["success" => true]);
} catch (mysqli_sql_exception $e) {
  echo json_encode(["success" => false, "message" => "Something went wrong, please try again"]);
}

$conn->close();
