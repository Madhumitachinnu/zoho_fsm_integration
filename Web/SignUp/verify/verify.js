$(document).ready(function() {

  var seconds = 60;
  var timer = null;

  // show the email that was typed on the signup page
  var email = sessionStorage.getItem("signup_email");
  if (email) {
    $("#email_text").text(email);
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

    $.ajax({
      url: "../../authentication/resend_verify.php",
      type: "POST",
      dataType: "json",
      success: function(res) {
        if (res.success) {
          $("#form_msg").css("color", "#089949").text("A new OTP has been sent").show();
          startTimer();
        } else {
          $("#form_msg").css("color", "#e42527").text(res.message).show();
        }
      },
      error: function() {
        $("#form_msg").css("color", "#e42527").text("Server not reachable, please try again").show();
      }
    });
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
      $(".submit_btn").prop("disabled", true);
      $.ajax({
        url: "../../authentication/verify_otp.php",
        type: "POST",
        dataType: "json",
        data: { otp: otp },
        success: function(res) {
          if (res.success) {
            sessionStorage.removeItem("signup_email");
            sessionStorage.removeItem("otp_notice");
            window.location.href = "../../GettingStarted/welcome.html";
          } else {
            $("#otp_field").addClass("has_error");
            $("#otp_error").text(res.message);
          }
        },
        error: function() {
          $("#form_msg").css("color", "#e42527").text("Server not reachable, please try again").show();
        },
        complete: function() {
          $(".submit_btn").prop("disabled", false);
        }
      });
    }
  });

  // the first otp could not be sent at signup, so let the user ask again
  var notice = sessionStorage.getItem("otp_notice");
  if (notice) {
    $("#form_msg").css("color", "#e42527").text(notice).show();
    seconds = 0;
    $("#resend_text").hide();
    $("#resend_link").show();
  } else {
    startTimer();
  }

});
