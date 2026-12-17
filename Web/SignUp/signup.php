<?php
header("Content-Type: application/json");
session_start();
require "../../DB/db.php";
require "Verify/verify.php";

// only allow post requests
if ($_SERVER["REQUEST_METHOD"] !== "POST") {
  echo json_encode(["success" => false, "message" => "Invalid request"]);
  exit;
}

// get the form values
$name = trim($_POST["name"] ?? "");
$email = trim($_POST["email"] ?? "");
$password = $_POST["password"] ?? "";
$phone = trim($_POST["phone"] ?? "");
$terms = $_POST["terms"] ?? "";

// check again here
if ($name === "") {
  echo json_encode(["success" => false, "field" => "name", "message" => "Please enter your first name"]);
  exit;
}

if ($email !== "" && strpos($email, "@") === false) {
  echo json_encode(["success" => false, "field" => "email", "message" => "Email address must contain @"]);
  exit;
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
  echo json_encode(["success" => false, "field" => "email", "message" => "Please enter a valid email address"]);
  exit;
}

// 8 to 20 characters, with a capital letter, a number and a special character
if (strlen($password) < 8 || strlen($password) > 20 || !preg_match("/[A-Z]/", $password) || !preg_match("/[0-9]/", $password) || !preg_match("/[^A-Za-z0-9]/", $password)) {
  echo json_encode(["success" => false, "field" => "password", "message" => "Password should be 8 to 20 characters with a capital letter, a number and a special character"]);
  exit;
}

if (!preg_match("/^[0-9]{10}$/", $phone)) {
  echo json_encode(["success" => false, "field" => "phone", "message" => $phone === "" ? "Please enter a valid mobile number" : "Phone number must be exactly 10 digits"]);
  exit;
}

if ($terms !== "1") {
  echo json_encode(["success" => false, "field" => "terms", "message" => "Please read and accept the Terms of Service and Privacy Policy"]);
  exit;
}

// a database problem should still give a json answer
try {
  // check if the email is already used
  $check = $conn->prepare("SELECT signup_id FROM signup WHERE email = ?");
  $check->bind_param("s", $email);
  $check->execute();
  $check->store_result();

  if ($check->num_rows > 0) {
    echo json_encode(["success" => false, "field" => "email", "message" => "This email is already registered"]);
    exit;
  }
  $check->close();

  // save only the hash, never the real password
  $hash = password_hash($password, PASSWORD_DEFAULT);

  // insert the new user
  $insert = $conn->prepare("INSERT INTO signup (full_name, email, password_hash, phone_number) VALUES (?, ?, ?, ?)");
  $insert->bind_param("ssss", $name, $email, $hash, $phone);
  $insert->execute();
  $signup_id = $conn->insert_id;
  $insert->close();

  // remember who signed up, the verify page resends the otp for this user
  session_regenerate_id(true);
  $_SESSION["signup_id"] = $signup_id;
  $_SESSION["signup_email"] = $email;

  // send the otp to the email
  $otp = issue_otp($conn, $signup_id, $email);

  echo json_encode(["success" => true, "otp_sent" => $otp["success"], "message" => $otp["message"]]);
} catch (mysqli_sql_exception $e) {
  echo json_encode(["success" => false, "message" => "Something went wrong, please try again"]);
}

$conn->close();
