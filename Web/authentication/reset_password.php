<?php
// sets a new password for the user who opened a valid reset link
header("Content-Type: application/json");
require "../../DB/configuration.php";

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
  echo json_encode(["success" => false, "message" => "Invalid request"]);
  exit;
}

$token = (string) ($_POST["token"] ?? "");
$password = (string) ($_POST["password"] ?? "");

if (strlen($password) < 8 || strlen($password) > 20 || !preg_match("/[A-Z]/", $password) || !preg_match("/[0-9]/", $password) || !preg_match("/[^A-Za-z0-9]/", $password)) {
  echo json_encode(["success" => false, "message" => "Password should be 8 to 20 characters with a capital letter, a number and a special character"]);
  exit;
}

$invalid = ["success" => false, "invalid" => true, "message" => "This link is invalid or has expired"];

try {
  $conn->begin_transaction();

  $token_hash = hash("sha256", $token);
  $find = $conn->prepare("SELECT r.reset_id, r.signup_id, s.email FROM password_reset r JOIN signup s ON s.signup_id = r.signup_id WHERE r.token_hash = ? AND r.used_at IS NULL AND r.expires_at > NOW() FOR UPDATE");
  $find->bind_param("s", $token_hash);
  $find->execute();
  $row = $find->get_result()->fetch_assoc();
  $find->close();

  if (!$row) {
    $conn->rollback();
    echo json_encode($invalid);
    exit;
  }

  $id = (int) $row["signup_id"];
  $hash = password_hash($password, PASSWORD_DEFAULT);

  $save = $conn->prepare("UPDATE signup SET password_hash = ? WHERE signup_id = ?");
  $save->bind_param("si", $hash, $id);
  $save->execute();
  $save->close();

  $used = $conn->prepare("UPDATE password_reset SET used_at = NOW() WHERE reset_id = ?");
  $used->bind_param("i", $row["reset_id"]);
  $used->execute();
  $used->close();

  // opening the link proves the email is theirs, so it counts as verified
  $verified = $conn->prepare("INSERT INTO otp_verification (signup_id, email, otp_hash, expires_at, verified_at) SELECT ?, ?, '', NOW(), NOW() FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM otp_verification WHERE signup_id = ? AND verified_at IS NOT NULL)");
  $verified->bind_param("isi", $id, $row["email"], $id);
  $verified->execute();
  $verified->close();

  $conn->commit();
  echo json_encode(["success" => true]);
} catch (mysqli_sql_exception $e) {
  $conn->rollback();
  echo json_encode(["success" => false, "message" => "Something went wrong, please try again"]);
}

$conn->close();
