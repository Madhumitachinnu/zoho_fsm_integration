<?php
// emails a password reset link to the user
header("Content-Type: application/json");
require "../../../DB/db.php";
require __DIR__ . "/../../Mail/mail.php";

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
  echo json_encode(["success" => false, "message" => "Invalid request"]);
  exit;
}

$email = trim((string) ($_POST["email"] ?? ""));

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
  echo json_encode(["success" => false, "message" => "Please enter a valid email address"]);
  exit;
}

try {
  $find = $conn->prepare("SELECT signup_id, full_name, email FROM signup WHERE email = ?");
  $find->bind_param("s", $email);
  $find->execute();
  $user = $find->get_result()->fetch_assoc();
  $find->close();

  if ($user) {
    $id = (int) $user["signup_id"];

    // at most 5 links an hour, and one a minute
    $limit = $conn->prepare("SELECT COUNT(*) AS total, COALESCE(SUM(created_at > NOW() - INTERVAL 1 MINUTE), 0) AS recent FROM password_reset WHERE signup_id = ? AND created_at > NOW() - INTERVAL 1 HOUR");
    $limit->bind_param("i", $id);
    $limit->execute();
    $sent = $limit->get_result()->fetch_assoc();
    $limit->close();

    if ($sent["total"] < 5 && $sent["recent"] == 0) {
      // older links stop working
      $old = $conn->prepare("UPDATE password_reset SET expires_at = NOW() WHERE signup_id = ? AND used_at IS NULL AND expires_at > NOW()");
      $old->bind_param("i", $id);
      $old->execute();
      $old->close();

      // only the hash of the token is stored
      $token = bin2hex(random_bytes(32));
      $hash = hash("sha256", $token);
      $insert = $conn->prepare("INSERT INTO password_reset (signup_id, token_hash, expires_at) VALUES (?, ?, NOW() + INTERVAL 30 MINUTE)");
      $insert->bind_param("is", $id, $hash);
      $insert->execute();
      $insert->close();

      $link = rtrim(get_mail_config()["app_url"], "/") . "/Web/SignIn/ResetPassword/reset_password.html#token=" . $token;
      send_mail($user["email"], "Reset your Zoho FSM password",
        "Hi " . $user["full_name"] . ",\n\nWe received a request to reset your Zoho FSM password. Click the link below to create a new password:\n\n" .
        $link . "\n\nThe link is valid for 30 minutes and can be used once. If you did not ask for this, you can ignore this email.");
    }
  }

  // same answer whether the email is registered or not
  echo json_encode(["success" => true]);
} catch (mysqli_sql_exception $e) {
  echo json_encode(["success" => false, "message" => "Something went wrong, please try again"]);
}

$conn->close();
