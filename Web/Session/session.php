<?php
// tells a page if someone is signed in
header("Content-Type: application/json");
session_start();

if (empty($_SESSION["user_id"])) {
  echo json_encode(["signed_in" => false]);
} else {
  echo json_encode(["signed_in" => true, "name" => $_SESSION["user_name"]]);
}
