<?php
// sends one email with phpmailer. returns true when it was sent, false when it failed

require_once __DIR__ . "/../../DB/PHPMailer/src/Exception.php";
require_once __DIR__ . "/../../DB/PHPMailer/src/OAuthTokenProvider.php";
require_once __DIR__ . "/../../DB/PHPMailer/src/PHPMailer.php";
require_once __DIR__ . "/../../DB/PHPMailer/src/SMTP.php";

use PHPMailer\PHPMailer\PHPMailer;

// all mail settings as an array
function get_mail_config() {
  static $config = null;
  if ($config === null) {
    // your gmail address and app password go in DB/.env (it is ignored by git)
    $env_file = __DIR__ . "/../../DB/.env";
    $env = file_exists($env_file) ? parse_ini_file($env_file, false, INI_SCANNER_RAW) : [];
    $config = [
      "host" => "smtp.gmail.com",
      "port" => 587,
      "secure" => "tls",
      "username" => $env["MAIL_USERNAME"] ?? "",
      "password" => $env["MAIL_PASSWORD"] ?? "",
      "from_email" => $env["MAIL_FROM_EMAIL"] ?? "",
      "from_name" => "Zoho FSM",
      // the address the site was opened at, e.g. http://localhost/zoho_fsm or http://localhost:8080/zoho_fsm
      "app_url" => (empty($_SERVER["HTTPS"]) ? "http" : "https") . "://" . ($_SERVER["HTTP_HOST"] ?? "localhost") . str_replace("\\", "/", preg_replace("~/Web/.*$~", "", $_SERVER["SCRIPT_NAME"] ?? "/zoho_fsm/Web/")),
      "otp_expiry_minutes" => 10,
      "resend_wait_seconds" => 60,
      "max_otp_per_hour" => 5,
      "max_wrong_attempts" => 5
    ];
  }
  return $config;
}

function send_mail($to, $subject, $message) {
  $mail_config = get_mail_config();

  if ($mail_config["from_email"] === "") {
    // no mail server set up (e.g. a fresh XAMPP install): when the site is opened on this
    // same computer, save the email as a file in DB/mail_outbox (guarded so it cannot be opened by URL) so codes and links can be read there
    $local = in_array($_SERVER["REMOTE_ADDR"] ?? "", ["127.0.0.1", "::1"], true);
    if ($local) {
      $dir = dirname(__DIR__, 2) . "/DB/mail_outbox";
      if (!is_dir($dir)) @mkdir($dir, 0700, true);
      $file = $dir . "/" . date("Y-m-d_H-i-s") . "_" . bin2hex(random_bytes(3)) . ".php";
      $text = "<?php exit; __halt_compiler();\r\nTo: $to\r\nSubject: $subject\r\nDate: " . date("r") . "\r\n\r\n" . $message . "\r\n";
      if (@file_put_contents($file, $text) !== false) return true;
    }
    error_log("Mail not sent: fill in the MAIL_ values in DB/.env");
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
