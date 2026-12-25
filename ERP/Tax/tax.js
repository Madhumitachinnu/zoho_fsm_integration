// "Does your organization collect Tax?" - the last step of getting started.
// The markup lives in tax.html, this file only shows / hides it and talks to tax.php.
//
// Sections:
//   1. Settings and variables
//   2. Signed-in check and sign out
//   3. Tax rows (New Tax / remove)
//   4. Showing the right fields for the chosen answer
//   5. Saving
//   6. Start-up

$(function () {

  /* ==========================================================
     1. SETTINGS AND VARIABLES
     ========================================================== */

  var SESSION_URL = "../../Web/Session/session.php";
  var SIGNOUT_URL = "../../Web/SignOut/signout.php";
  var SIGNIN_PAGE = "../../Web/SignIn/signin.html";
  var APP_PAGE = "../../ERP/Catalog%20and%20Pricing/Services%20and%20Parts/services_and_parts.html";

  // what "Yes" asks for in each country, same as Zoho FSM
  // regNo = label of the registration number, date = label of the date, rates = how many columns a tax row has
  var LAYOUTS = {
    "India": { regNo: "GSTIN Registration Number" },
    "United Kingdom": { regNo: "VAT Registration Number" },
    "United Arab Emirates": { regNo: "VAT Registration Number", date: "VAT Registration Date" },
    "Australia": { regNo: "Australian Business Number", date: "Generate First BAS From", rates: 2 },
    "United States": { rates: 3 }
  };
  var layout = null;          // the layout of the signed-in user's country


  /* ==========================================================
     2. SIGNED-IN CHECK AND SIGN OUT
     ========================================================== */

  // only a signed-in person can see this page
  $.getJSON(SESSION_URL).done(function (res) {
    if (!res.signed_in) { location.replace(SIGNIN_PAGE); return; }
    $("#avatar").text(res.name.charAt(0).toUpperCase()).attr("title", res.name + " (click to sign out)");
    $("body").css("visibility", "visible");
  }).fail(function () { location.replace(SIGNIN_PAGE); });

  $("#avatar").on("click", function () {
    $.post(SIGNOUT_URL).always(function () { location.replace(SIGNIN_PAGE); });
  });


  /* ==========================================================
     3. TAX ROWS
     ========================================================== */

  function addRow() {
    var $row = $($.trim($("#rate_template").html()));
    // Australia has Tax Name and Rate only, no Tax Authority
    if (layout.rates === 2) $row.find(".rate_authority").remove();
    // on a narrow screen the column titles are hidden, so the boxes show them instead
    if (window.innerWidth <= 500) {
      $row.find("input").each(function () { $(this).attr("placeholder", $(this).attr("aria-label")); });
    }
    $("#rate_rows").append($row);
    disableLastRemove();
    $("#rate_rows").scrollTop($("#rate_rows")[0].scrollHeight);
  }

  // the last remaining tax cannot be removed
  function disableLastRemove() {
    $(".rate_remove").prop("disabled", $(".rate_row").length === 1);
  }

  $("#new_tax").on("click", addRow);
  $("#rate_rows").on("click", ".rate_remove", function () {
    $(this).closest(".rate_row").remove();
    disableLastRemove();
  });


  /* ==========================================================
     4. SHOWING THE RIGHT FIELDS
     ========================================================== */

  function clearErrors() {
    $(".tax_error").text("");
    $("#tax_form .invalid").removeClass("invalid");
  }

  // called whenever the chosen radio button changes
  function showFields() {
    var yes = $("input[name=choice]:checked").val() === "yes";
    $("#tax_fields").prop("hidden", !yes || !layout);
    $("#tax_guide").prop("hidden", yes && !!layout);
    $("#tax_example").prop("hidden", !(yes && layout && layout.rates === 3));
    clearErrors();
  }
  $("input[name=choice]").on("change", showFields);

  // typing in a field removes its error
  $("#tax_form").on("input", "input[type=text], input[type=date]", function () {
    $(this).removeClass("invalid").next(".tax_error").text("");
  });

  // errors come from tax.php as { "tax_reg_no": "...", "taxes.0.tax_name": "..." }
  function showErrors(errors) {
    $.each(errors, function (key, message) {
      var parts = key.split(".");
      var $input, $error;
      if (parts.length === 3) {
        $input = $(".rate_row").eq(Number(parts[1])).find("[data-field='" + parts[2] + "']");
        $error = $input.next(".tax_error");
      } else {
        $input = $("#" + key);
        $error = $("[data-error='" + key + "']");
      }
      $input.addClass("invalid");
      $error.text(message);
    });
  }


  /* ==========================================================
     5. SAVING
     ========================================================== */

  $("#tax_form").on("submit", function (e) {
    e.preventDefault();
    clearErrors();

    // one object per tax row
    var taxes = [];
    $(".rate_row").each(function () {
      var row = {};
      $(this).find("input").each(function () { row[$(this).attr("data-field")] = this.value; });
      taxes.push(row);
    });

    $(".tax_save").prop("disabled", true);
    $.ajax({
      url: "tax.php", type: "POST", dataType: "json",
      data: { choice: $("input[name=choice]:checked").val(), tax_reg_no: $("#tax_reg_no").val(), tax_date: $("#tax_date").val(), taxes: taxes }
    }).done(function (res) {
      if (res.success) { location.href = APP_PAGE; return; }
      if (res.go) { location.href = res.go; return; }
      if (res.errors) showErrors(res.errors); else $("#tax_form_error").text(res.message);
      $(".tax_save").prop("disabled", false);
    }).fail(function () {
      $("#tax_form_error").text("Server not reachable, please try again");
      $(".tax_save").prop("disabled", false);
    });
  });


  /* ==========================================================
     6. START-UP
     ========================================================== */

  // tax.php tells us the country; the country decides which fields "Yes" shows
  $.getJSON("tax.php").done(function (res) {
    if (res.go) { location.replace(res.go); return; }      // an earlier step is not done yet
    if (!res.success) return;
    layout = LAYOUTS[res.country] || null;
    if (layout) {
      if (layout.regNo) { $("#reg_no_label").text(layout.regNo); $("#reg_no_field").prop("hidden", false); }
      if (layout.date) { $("#date_label").text(layout.date); $("#date_field").prop("hidden", false); }
      if (layout.rates) {
        $("#tax_rates").prop("hidden", false).toggleClass("two_fields", layout.rates === 2);
        addRow();
      }
    }
    showFields();
  });

});
