<?php
// resend otp for the user who just signed up
header("Content-Type: application/json");
session_start();
require "../../../../DB/db.php";
require __DIR__ . "/../verify.php";

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
  echo json_encode(["success" => false, "message" => "Invalid request"]);
  exit;
}

// the user is known from the session made at signup, not from anything sent by the browser
if (empty($_SESSION["signup_id"]) || empty($_SESSION["signup_email"])) {
  echo json_encode(["success" => false, "message" => "Session expired, please sign up again"]);
  exit;
}

try {
  echo json_encode(issue_otp($conn, $_SESSION["signup_id"], $_SESSION["signup_email"]));
} catch (mysqli_sql_exception $e) {
  echo json_encode(["success" => false, "message" => "Something went wrong, please try again"]);
}

$conn->close();
