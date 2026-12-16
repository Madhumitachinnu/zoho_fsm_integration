<?php
// checks the email or mobile number and the password of a user who signs in
header("Content-Type: application/json");
session_start();
require "../../DB/configuration.php";

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
  echo json_encode(["success" => false, "message" => "Invalid request"]);
  exit;
}

$login_id = trim($_POST["login_id"] ?? "");
$password = $_POST["password"] ?? "";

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
    $find = $conn->prepare("SELECT signup_id, full_name, password_hash FROM signup WHERE email = ?");
  } elseif (preg_match("/^[0-9]{10}$/", $login_id)) {
    $find = $conn->prepare("SELECT signup_id, full_name, password_hash FROM signup WHERE phone_number = ?");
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

    // same message for a wrong email and a wrong password
    echo json_encode(["success" => false, "message" => "Incorrect email address, mobile number or password"]);
    exit;
  }

  // signed in
  session_regenerate_id(true);
  $_SESSION["signin_failed"] = 0;
  $_SESSION["user_id"] = (int) $user["signup_id"];
  $_SESSION["user_name"] = $user["full_name"];

  echo json_encode(["success" => true, "message" => "Signed in"]);
} catch (mysqli_sql_exception $e) {
  echo json_encode(["success" => false, "message" => "Something went wrong, please try again"]);
}

$conn->close();
