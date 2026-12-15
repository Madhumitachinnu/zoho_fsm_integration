<?php
// sms settings. put real keys in sms_config.local.php (it is ignored by git)

$config = [
  // "log" writes the sms text to authentication/sms_log.txt (for testing, no real sms)
  // "twilio" sends a real sms through twilio
  "provider" => "log",

  "country_code" => "+91",
  "otp_expiry_minutes" => 5,
  "resend_wait_seconds" => 60,
  "max_otp_per_hour" => 5,

  "twilio_account_sid" => "",
  "twilio_auth_token" => "",
  "twilio_from_number" => ""
];

if (file_exists(__DIR__ . "/sms_config.local.php")) {
  $config = array_merge($config, require __DIR__ . "/sms_config.local.php");
}

return $config;
