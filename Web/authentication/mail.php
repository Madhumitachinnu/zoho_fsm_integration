<?php
// sends one email with phpmailer. returns true when it was sent, false when it failed

require_once __DIR__ . "/../../Assets/PHPMailer/src/Exception.php";
require_once __DIR__ . "/../../Assets/PHPMailer/src/PHPMailer.php";
require_once __DIR__ . "/../../Assets/PHPMailer/src/SMTP.php";

use PHPMailer\PHPMailer\PHPMailer;

// all mail settings as an array
function get_mail_config() {
  static $config = null;
  if ($config === null) {
    // your gmail address and app password go in mail_config.local.php (it is ignored by git)
    $config = [
      "host" => "smtp.gmail.com",
      "port" => 587,
      "secure" => "tls",
      "username" => "",
      "password" => "",
      "from_email" => "",
      "from_name" => "Zoho FSM",
      "app_url" => "http://localhost/zoho_fsm",
      "otp_expiry_minutes" => 10,
      "resend_wait_seconds" => 60,
      "max_otp_per_hour" => 5,
      "max_wrong_attempts" => 5
    ];
    if (file_exists(__DIR__ . "/mail_config.local.php")) {
      $config = array_merge($config, require __DIR__ . "/mail_config.local.php");
    }
  }
  return $config;
}

function send_mail($to, $subject, $message) {
  $mail_config = get_mail_config();

  if ($mail_config["from_email"] === "") {
    error_log("Mail not sent: fill in mail_config.local.php");
    return false;
  }

  $mail = new PHPMailer(true);

  try {
    $mail->isSMTP();
    $mail->Host = $mail_config["host"];
    $mail->Port = $mail_config["port"];
    $mail->SMTPSecure = $mail_config["secure"];
    $mail->SMTPAutoTLS = $mail_config["secure"] !== "";
    $mail->SMTPAuth = $mail_config["username"] !== "";
    $mail->Username = $mail_config["username"];
    $mail->Password = $mail_config["password"];
    $mail->Timeout = 15;
    $mail->CharSet = "UTF-8";

    $mail->setFrom($mail_config["from_email"], $mail_config["from_name"]);
    $mail->addAddress($to);
    $mail->Subject = $subject;
    $mail->Body = $message;

    return $mail->send();
  } catch (Throwable $e) {
    error_log("Mail not sent: " . $e->getMessage());
    return false;
  }
}
