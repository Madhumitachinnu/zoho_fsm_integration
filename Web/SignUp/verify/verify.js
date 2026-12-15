$(document).ready(function() {

  var seconds = 60;
  var timer = null;

  // show the number that was typed on the signup page
  var phone = sessionStorage.getItem("signup_phone");
  if (phone) {
    $("#phone_text").text(phone);
  }

  // otp should take only digits
  $("#otp").on("input", function() {
    $(this).val($(this).val().replace(/[^0-9]/g, ""));
    $("#otp_field").removeClass("has_error");
    $("#form_msg").hide();
  });

  // count down before the resend link comes back
  function startTimer() {
    seconds = 60;
    $("#seconds").text(seconds);
    $("#resend_link").hide();
    $("#resend_text").show();

    clearInterval(timer);
    timer = setInterval(function() {
      seconds--;
      $("#seconds").text(seconds);

      if (seconds === 0) {
        clearInterval(timer);
        $("#resend_text").hide();
        $("#resend_link").show();
      }
    }, 1000);
  }

  // resend the otp
  $("#resend_link").click(function(e) {
    e.preventDefault();

    // backend not connected yet
    $("#form_msg").css("color", "#089949").text("A new OTP has been sent").show();
    startTimer();
  });

  // check the otp when verify is clicked
  $("#verify_form").submit(function(e) {
    e.preventDefault();

    var otp = $("#otp").val();

    if (otp === "") {
      $("#otp_field").addClass("has_error");
      $("#otp_error").text("Please enter the OTP");
    } else if (otp.length !== 6) {
      $("#otp_field").addClass("has_error");
      $("#otp_error").text("OTP should be 6 digits");
    } else {
      // landing page is not made yet
      alert("Landing page coming soon");
    }
  });

  startTimer();

});
