<?php
// sends one sms. returns true when it was sent, false when it failed

// all sms settings as an array
function get_sms_config() {
  static $config = null;
  if ($config === null) {
    $config = require __DIR__ . "/sms_config.php";
  }
  return $config;
}

function send_sms($phone, $message) {
  $sms_config = get_sms_config();

  $to = $sms_config["country_code"] . $phone;

  if ($sms_config["provider"] === "twilio") {
    return send_with_twilio($to, $message);
  }

  // log provider, just write to a file
  $line = date("Y-m-d H:i:s") . " | " . $to . " | " . $message . PHP_EOL;
  return file_put_contents(__DIR__ . "/sms_log.txt", $line, FILE_APPEND) !== false;
}

function send_with_twilio($to, $message) {
  $sms_config = get_sms_config();

  $sid = $sms_config["twilio_account_sid"];
  $token = $sms_config["twilio_auth_token"];
  $from = $sms_config["twilio_from_number"];

  if ($sid === "" || $token === "" || $from === "") {
    return false;
  }

  $ch = curl_init("https://api.twilio.com/2010-04-01/Accounts/" . $sid . "/Messages.json");
  curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => http_build_query(["To" => $to, "From" => $from, "Body" => $message]),
    CURLOPT_USERPWD => $sid . ":" . $token,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 15
  ]);
  curl_exec($ch);
  $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
  curl_close($ch);

  return $status === 201;
}
