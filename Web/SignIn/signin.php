<?php
// checks the email or mobile number and the password of a user who signs in
header("Content-Type: application/json");
session_start();
require "../../DB/db.php";
require "../../DB/tenant.php";

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
  echo json_encode(["success" => false, "message" => "Invalid request"]);
  exit;
}

$login_id = trim($_POST["login_id"] ?? "");
$password = $_POST["password"] ?? "";

// step 1 of the sign in page: like Zoho, say right away if no account has this email or mobile number
if (($_POST["action"] ?? "") === "lookup") {
  if (($_SESSION["signin_locked_until"] ?? 0) > time()) {
    $wait = $_SESSION["signin_locked_until"] - time();
    echo json_encode(["success" => false, "message" => "Too many attempts, please try again after $wait seconds"]);
    exit;
  }
  if (filter_var($login_id, FILTER_VALIDATE_EMAIL)) {
    $look = $conn->prepare("SELECT 1 FROM signup WHERE email = ? LIMIT 1");
  } elseif (preg_match("/^[0-9]{10}$/", $login_id)) {
    $look = $conn->prepare("SELECT 1 FROM signup WHERE phone_number = ? LIMIT 1");
  } else {
    echo json_encode(["success" => false, "message" => "Please enter a valid email address or mobile number"]);
    exit;
  }
  $look->bind_param("s", $login_id);
  $look->execute();
  $look->store_result();
  $found = $look->num_rows > 0;
  $look->close();
  if (!$found) {
    // unknown ids count toward the same lock as wrong passwords
    $_SESSION["signin_failed"] = ($_SESSION["signin_failed"] ?? 0) + 1;
    if ($_SESSION["signin_failed"] >= 5) {
      $_SESSION["signin_failed"] = 0;
      $_SESSION["signin_locked_until"] = time() + 60;
    }
    echo json_encode(["success" => false, "message" => "This account cannot be found. Please use a different account or sign up for a new account."]);
    exit;
  }
  echo json_encode(["success" => true]);
  exit;
}

if ($login_id === "" || $password === "") {
  echo json_encode(["success" => false, "message" => "Enter your email address or mobile number and password"]);
  exit;
}

// too many wrong passwords, make the user wait a little
if (($_SESSION["signin_locked_until"] ?? 0) > time()) {
  $wait = $_SESSION["signin_locked_until"] - time();
  echo json_encode(["success" => false, "message" => "Too many attempts, please try again after $wait seconds"]);
  exit;
}

try {
  // the login id can be an email or a 10 digit mobile number
  if (filter_var($login_id, FILTER_VALIDATE_EMAIL)) {
    $find = $conn->prepare("SELECT signup_id, full_name, email, password_hash FROM signup WHERE email = ?");
  } elseif (preg_match("/^[0-9]{10}$/", $login_id)) {
    $find = $conn->prepare("SELECT signup_id, full_name, email, password_hash FROM signup WHERE phone_number = ?");
  } else {
    echo json_encode(["success" => false, "message" => "Enter a valid email address or mobile number"]);
    exit;
  }

  $find->bind_param("s", $login_id);
  $find->execute();
  $result = $find->get_result();

  // a mobile number can be used by more than one account, so check the password against each one
  $user = null;
  while ($row = $result->fetch_assoc()) {
    if (password_verify($password, $row["password_hash"])) {
      $user = $row;
      break;
    }
  }
  $find->close();

  if ($user === null) {
    $_SESSION["signin_failed"] = ($_SESSION["signin_failed"] ?? 0) + 1;

    if ($_SESSION["signin_failed"] >= 5) {
      $_SESSION["signin_failed"] = 0;
      $_SESSION["signin_locked_until"] = time() + 60;
    }

    echo json_encode(["success" => false, "message" => "Incorrect password. Please try again."]);
    exit;
  }

  // the email must be verified with the otp first
  $check = $conn->prepare("SELECT 1 FROM otp_verification WHERE signup_id = ? AND verified_at IS NOT NULL LIMIT 1");
  $check->bind_param("i", $user["signup_id"]);
  $check->execute();
  $check->store_result();
  $verified = $check->num_rows > 0;
  $check->close();

  if (!$verified) {
    session_regenerate_id(true);
    $_SESSION["signup_id"] = (int) $user["signup_id"];
    $_SESSION["signup_email"] = $user["email"];
    echo json_encode(["success" => false, "verify" => true, "email" => $user["email"], "message" => "Please verify your email first"]);
    exit;
  }

  // signed in
  session_regenerate_id(true);
  $_SESSION["signin_failed"] = 0;
  $_SESSION["user_id"] = (int) $user["signup_id"];
  $_SESSION["user_name"] = $user["full_name"];
  bind_tenant($conn, (int) $user["signup_id"]); // the account's organization and workforce user

  // a user who has not filled in the business details goes to getting started
  $business = $conn->prepare("SELECT 1 FROM business b JOIN tax_configuration t ON t.org_id = b.org_id WHERE b.org_id = ? AND b.timezone IS NOT NULL LIMIT 1");
  $business->bind_param("i", $_SESSION["org_id"]);
  $business->execute();
  $business->store_result();
  $setup_done = $business->num_rows > 0;
  $business->close();

  echo json_encode(["success" => true, "setup_done" => $setup_done, "message" => "Signed in"]);
} catch (mysqli_sql_exception $e) {
  echo json_encode(["success" => false, "message" => "Something went wrong, please try again"]);
}

$conn->close();
