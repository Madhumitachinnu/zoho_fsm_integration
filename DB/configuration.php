<?php
// database connection, include this in every php file that needs the db

$host = "localhost";
$user = "root";
$pass = "";
$dbname = "zoho_fsm";

// connect to mysql
$conn = new mysqli($host, $user, $pass, $dbname);

// stop if connection fails
if ($conn->connect_error) {
  header("Content-Type: application/json");
  echo json_encode(["success" => false, "message" => "Could not connect to the database"]);
  exit;
}

// support all characters
$conn->set_charset("utf8mb4");
