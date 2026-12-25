<?php
// sign in or sign up with google or linkedin.
// opened with ?provider=... it sends the user to google or linkedin,
// and google or linkedin send the user back here with a code.
session_start();
require __DIR__ . "/../../DB/db.php";
require __DIR__ . "/../../DB/tenant.php";

// the app address this request came to (e.g. http://localhost:8080/zoho_fsm); APP_URL in DB/.env can override it
$script_name = $_SERVER["SCRIPT_NAME"] ?? "";
$app_url = (empty($_SERVER["HTTPS"]) ? "http" : "https") . "://" . ($_SERVER["HTTP_HOST"] ?? "localhost") . dirname($script_name, 3);

$providers = [
  "google" => [
    "auth_url" => "https://accounts.google.com/o/oauth2/v2/auth",
    "token_url" => "https://oauth2.googleapis.com/token",
    "user_url" => "https://openidconnect.googleapis.com/v1/userinfo"
  ],
  "linkedin" => [
    "auth_url" => "https://www.linkedin.com/oauth/v2/authorization",
    "token_url" => "https://www.linkedin.com/oauth/v2/accessToken",
    "user_url" => "https://api.linkedin.com/v2/userinfo"
  ]
];

// the keys come from DB/.env ($env is read in db.php)
$app_url = $env["APP_URL"] ?? $app_url;
foreach ($providers as $key => $settings) {
  $providers[$key]["client_id"] = $env[strtoupper($key) . "_CLIENT_ID"] ?? "";
  $providers[$key]["client_secret"] = $env[strtoupper($key) . "_CLIENT_SECRET"] ?? "";
}

$redirect_uri = $app_url . "/DB/authentication/oauth.php";

// ?status=1 tells the sign in and sign up pages which buttons can be shown
if (isset($_GET["status"])) {
  header("Content-Type: application/json");
  $ready = [];
  foreach ($providers as $key => $settings) $ready[$key] = !empty($settings["client_id"]) && !empty($settings["client_secret"]);
  echo json_encode($ready);
  exit;
}

function go($url) {
  header("Location: " . $url);
  exit;
}

function fail($code) {
  global $app_url;
  $from = $_SESSION["oauth"]["from"] ?? ($_GET["from"] ?? "");
  unset($_SESSION["oauth"]);
  go($app_url . ($from === "signup" ? "/Web/SignUp/signup.html" : "/Web/SignIn/signin.html") . "?error=" . $code);
}

// calls google or linkedin and returns the json answer as an array
function call_api($url, $post = null, $token = null) {
  $ch = curl_init($url);
  $headers = ["Accept: application/json"];
  if ($token !== null) {
    $headers[] = "Authorization: Bearer " . $token;
  }
  curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 15,
    CURLOPT_HTTPHEADER => $headers
  ]);
  if ($post !== null) {
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query($post));
  }
  $response = curl_exec($ch);
  $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
  if ($status !== 200) {
    error_log("Social login: $url answered $status " . curl_error($ch) . " " . substr((string) $response, 0, 300));
    return null;
  }
  $data = json_decode($response, true);
  return is_array($data) ? $data : null;
}

// step 1, send the user to google or linkedin
if (isset($_GET["provider"])) {
  $provider = (string) $_GET["provider"];
  if (!isset($providers[$provider])) {
    fail("failed");
  }

  unset($_SESSION["oauth"]);
  if (empty($providers[$provider]["client_id"]) || empty($providers[$provider]["client_secret"])) {
    fail($provider . "_setup");
  }

  $state = bin2hex(random_bytes(16));
  $_SESSION["oauth"] = [
    "provider" => $provider,
    "state" => $state,
    "from" => ($_GET["from"] ?? "") === "signup" ? "signup" : "signin"
  ];

  $query = [
    "response_type" => "code",
    "client_id" => $providers[$provider]["client_id"],
    "redirect_uri" => $redirect_uri,
    "scope" => "openid profile email",
    "state" => $state
  ];
  if ($provider === "google") {
    $query["prompt"] = "select_account";
  }
  go($providers[$provider]["auth_url"] . "?" . http_build_query($query));
}

// step 2, the user came back. the state must be the one we made for this browser
$saved = $_SESSION["oauth"] ?? null;
if (!$saved || !is_string($_GET["state"] ?? null) || !hash_equals($saved["state"], $_GET["state"])) {
  fail("failed");
}

if (isset($_GET["error"]) || !is_string($_GET["code"] ?? null)) {
  fail("cancelled");
}

$settings = $providers[$saved["provider"]];

$token = call_api($settings["token_url"], [
  "grant_type" => "authorization_code",
  "code" => $_GET["code"],
  "client_id" => $settings["client_id"],
  "client_secret" => $settings["client_secret"],
  "redirect_uri" => $redirect_uri
]);
if (empty($token["access_token"])) {
  fail("failed");
}

$profile = call_api($settings["user_url"], null, $token["access_token"]);
if ($profile === null) {
  fail("failed");
}

// only trust an email that google or linkedin has verified
$email = trim((string) ($profile["email"] ?? ""));
$email_verified = $profile["email_verified"] ?? false;
if (!filter_var($email, FILTER_VALIDATE_EMAIL) || ($email_verified !== true && $email_verified !== "true")) {
  fail("no_email");
}

$name = trim((string) ($profile["name"] ?? ""));
if ($name === "") {
  $name = strstr($email, "@", true);
}
$name = mb_substr($name, 0, 100);

try {
  $conn->begin_transaction();

  $find = $conn->prepare("SELECT signup_id, full_name, email FROM signup WHERE email = ? FOR UPDATE");
  $find->bind_param("s", $email);
  $find->execute();
  $user = $find->get_result()->fetch_assoc();
  $find->close();

  // accounts made here get a random password, the user can set their own with forgot password
  $random_hash = password_hash(bin2hex(random_bytes(32)), PASSWORD_DEFAULT);

  if ($user) {
    $id = (int) $user["signup_id"];
    $name = $user["full_name"];

    $check = $conn->prepare("SELECT 1 FROM otp_verification WHERE signup_id = ? AND verified_at IS NOT NULL LIMIT 1");
    $check->bind_param("i", $id);
    $check->execute();
    $verified = (bool) $check->get_result()->fetch_row();
    $check->close();

    if (!$verified) {
      // somebody signed up with this email but never proved it was theirs, so that password must not keep working
      $reset = $conn->prepare("UPDATE signup SET password_hash = ? WHERE signup_id = ?");
      $reset->bind_param("si", $random_hash, $id);
      $reset->execute();
      $reset->close();
    }
  } else {
    $verified = false;
    $insert = $conn->prepare("INSERT INTO signup (full_name, email, password_hash, phone_number) VALUES (?, ?, ?, '')");
    $insert->bind_param("sss", $name, $email, $random_hash);
    $insert->execute();
    $id = (int) $conn->insert_id;
    $insert->close();
  }

  if (!$verified) {
    $mark = $conn->prepare("INSERT INTO otp_verification (signup_id, email, otp_hash, expires_at, verified_at) VALUES (?, ?, '', NOW(), NOW())");
    $mark->bind_param("is", $id, $email);
    $mark->execute();
    $mark->close();
  }

  $business = $conn->prepare("SELECT 1 FROM business b JOIN tax_configuration t ON t.org_id = b.org_id WHERE b.org_id = (SELECT org_id FROM signup WHERE signup_id = ?) AND b.timezone IS NOT NULL LIMIT 1");
  $business->bind_param("i", $id);
  $business->execute();
  $setup_done = (bool) $business->get_result()->fetch_row();
  $business->close();

  $conn->commit();
} catch (mysqli_sql_exception $e) {
  $conn->rollback();
  error_log("Social login: " . $e->getMessage());
  fail("failed");
}

session_regenerate_id(true);
unset($_SESSION["oauth"], $_SESSION["signup_id"], $_SESSION["signup_email"]);
$_SESSION["user_id"] = $id;
$_SESSION["user_name"] = $name;
try {
  bind_tenant($conn, $id); // the account's organization and workforce user (after the commit above)
} catch (mysqli_sql_exception $e) {
  error_log("Social login tenant: " . $e->getMessage());
  fail("failed");
}

go($app_url . ($setup_done ? "/ERP/Catalog%20and%20Pricing/Services%20and%20Parts/services_and_parts.html" : "/ERP/GettingStarted/Welcome/welcome.html"));
