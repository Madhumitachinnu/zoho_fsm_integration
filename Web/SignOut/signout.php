<?php
// signs the user out
header("Content-Type: application/json");
session_start();
$_SESSION = [];
session_destroy();
echo json_encode(["success" => true]);
