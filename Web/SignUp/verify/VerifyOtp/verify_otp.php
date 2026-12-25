<?php
// checks the otp typed by the user who just signed up
header("Content-Type: application/json");
session_start();
require "../../../../DB/db.php";
require "../../../../DB/tenant.php";
require __DIR__ . "/../../../Mail/mail.php";

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
  echo json_encode(["success" => false, "message" => "Invalid request"]);
  exit;
}

if (empty($_SESSION["signup_id"])) {
  echo json_encode(["success" => false, "message" => "Session expired, please sign up again"]);
  exit;
}

$otp = $_POST["otp"] ?? "";
if (!is_string($otp) || !preg_match("/^[0-9]{6}$/", $otp)) {
  echo json_encode(["success" => false, "message" => "OTP should be 6 digits"]);
  exit;
}

$signup_id = (int) $_SESSION["signup_id"];
$max = (int) get_mail_config()["max_wrong_attempts"];

try {
  // only the newest otp that is not used and not expired
  $find = $conn->prepare("SELECT otp_id, otp_hash FROM otp_verification WHERE signup_id = ? AND verified_at IS NULL AND expires_at > NOW() ORDER BY otp_id DESC LIMIT 1");
  $find->bind_param("i", $signup_id);
  $find->execute();
  $row = $find->get_result()->fetch_assoc();
  $find->close();

  if (!$row) {
    echo json_encode(["success" => false, "message" => "OTP has expired, please request a new one"]);
    exit;
  }

  // count the try before checking it, so parallel requests cannot skip the limit
  $try = $conn->prepare("UPDATE otp_verification SET attempts = attempts + 1 WHERE otp_id = ? AND attempts < ?");
  $try->bind_param("ii", $row["otp_id"], $max);
  $try->execute();
  $allowed = $try->affected_rows === 1;
  $try->close();

  if (!$allowed) {
    echo json_encode(["success" => false, "message" => "Too many wrong attempts, please request a new OTP"]);
    exit;
  }

  if (!password_verify($otp, $row["otp_hash"])) {
    echo json_encode(["success" => false, "message" => "Incorrect OTP"]);
    exit;
  }

  $done = $conn->prepare("UPDATE otp_verification SET verified_at = NOW() WHERE otp_id = ?");
  $done->bind_param("i", $row["otp_id"]);
  $done->execute();
  $done->close();

  // the email is verified, so sign the user in
  $find = $conn->prepare("SELECT full_name FROM signup WHERE signup_id = ?");
  $find->bind_param("i", $signup_id);
  $find->execute();
  $user = $find->get_result()->fetch_assoc();
  $find->close();

  session_regenerate_id(true);
  unset($_SESSION["signup_id"], $_SESSION["signup_email"]);
  $_SESSION["user_id"] = $signup_id;
  $_SESSION["user_name"] = $user["full_name"];
  bind_tenant($conn, $signup_id); // create the organization of the new account
  echo json_encode(["success" => true, "message" => "Email verified"]);
} catch (mysqli_sql_exception $e) {
  echo json_encode(["success" => false, "message" => "Something went wrong, please try again"]);
}

$conn->close();
