<?php
// creates an otp for a user and sends it to their email

require_once __DIR__ . "/../../Mail/mail.php";

// returns ["success" => bool, "message" => text]
function issue_otp($conn, $signup_id, $email) {
  $mail_config = get_mail_config();

  // do not allow too many otps in one hour
  $count = $conn->prepare("SELECT COUNT(*) FROM otp_verification WHERE signup_id = ? AND created_at > (NOW() - INTERVAL 1 HOUR)");
  $count->bind_param("i", $signup_id);
  $count->execute();
  $sent_in_hour = 0;
  $count->bind_result($sent_in_hour);
  $count->fetch();
  $count->close();

  if ($sent_in_hour >= $mail_config["max_otp_per_hour"]) {
    return ["success" => false, "message" => "Too many OTP requests, please try again after some time"];
  }

  // make the user wait before asking again
  $last = $conn->prepare("SELECT TIMESTAMPDIFF(SECOND, created_at, NOW()) FROM otp_verification WHERE signup_id = ? ORDER BY otp_id DESC LIMIT 1");
  $last->bind_param("i", $signup_id);
  $last->execute();
  $seconds_ago = 0;
  $last->bind_result($seconds_ago);
  $found = $last->fetch();
  $last->close();

  if ($found && $seconds_ago < $mail_config["resend_wait_seconds"]) {
    return ["success" => false, "message" => "Please wait " . ($mail_config["resend_wait_seconds"] - $seconds_ago) . " seconds before requesting a new OTP"];
  }

  // 6 digit random otp, only the hash is stored
  $otp = str_pad((string) random_int(0, 999999), 6, "0", STR_PAD_LEFT);
  $hash = password_hash($otp, PASSWORD_DEFAULT);
  $minutes = (int) $mail_config["otp_expiry_minutes"];

  // old otps stop working, the rows stay so the hourly limit can count them
  $old = $conn->prepare("UPDATE otp_verification SET expires_at = NOW() WHERE signup_id = ? AND verified_at IS NULL AND expires_at > NOW()");
  $old->bind_param("i", $signup_id);
  $old->execute();
  $old->close();

  $insert = $conn->prepare("INSERT INTO otp_verification (signup_id, email, otp_hash, expires_at) VALUES (?, ?, ?, NOW() + INTERVAL $minutes MINUTE)");
  $insert->bind_param("iss", $signup_id, $email, $hash);
  $insert->execute();
  $insert->close();

  $sent = send_mail($email, "Your Zoho FSM verification code", "Your Zoho FSM verification code is $otp. It is valid for $minutes minutes. Do not share it with anyone.");

  if (!$sent) {
    return ["success" => false, "message" => "Could not send the OTP, please try again"];
  }

  return ["success" => true, "message" => "OTP sent to your email"];
}
