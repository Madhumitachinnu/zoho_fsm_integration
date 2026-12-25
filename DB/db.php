<?php
// database connection, include this in every php file that needs the db

// settings come from DB/.env, the defaults are used when there is no .env
$env = file_exists(__DIR__ . "/.env") ? parse_ini_file(__DIR__ . "/.env", false, INI_SCANNER_RAW) : [];

$host = getenv("DB_HOST") ?: ($env["DB_HOST"] ?? "localhost"); // docker sets DB_HOST
$user = $env["DB_USER"] ?? "root";
$pass = $env["DB_PASS"] ?? "";
$dbname = getenv("DB_NAME") ?: ($env["DB_NAME"] ?? "zoho_fsm"); // docker / tests can override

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
