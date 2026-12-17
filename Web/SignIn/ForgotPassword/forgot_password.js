$(document).ready(function() {

  var API = "";

  function showError(id, message) {
    $("#" + id).closest(".field").addClass("has_error").find(".field_error").text(message);
  }

  $(".textbox").on("input", function() {
    $(this).closest(".field").removeClass("has_error").find(".field_error").text("");
  });

  // ask for the reset link
  if ($("#forgot_form").length) {
    $("#email").val(sessionStorage.getItem("forgot_email") || "");
    sessionStorage.removeItem("forgot_email");

    $("#forgot_form").submit(function(e) {
      e.preventDefault();
      var email = $.trim($("#email").val());

      if (email === "") { showError("email", "Please enter your email address"); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showError("email", "Please enter a valid email address"); return; }

      var btn = $(this).find(".blue_btn").prop("disabled", true);
      $.ajax({ url: API + "forgot_password.php", type: "POST", dataType: "json", data: { email: email } })
        .done(function(res) {
          if (res.success) {
            $("#sent_email").text(email);
            $("#forgot_step").prop("hidden", true);
            $("#sent_step").prop("hidden", false);
          } else {
            showError("email", res.message);
          }
        })
        .fail(function() { showError("email", "Server not reachable, please try again"); })
        .always(function() { btn.prop("disabled", false); });
    });
  }

});
