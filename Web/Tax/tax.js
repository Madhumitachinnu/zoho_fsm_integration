// "Does your organization collect Tax?", the last step of getting started
$(document).ready(function() {

  var APP_PAGE = "../../ERP/Catalogue%20%26%20Pricing/Services%20%26%20Parts/services_parts.html";

  // what "Yes" asks for in each country, same as zoho fsm
  var layouts = {
    "India": { regNo: "GSTIN Registration Number" },
    "United Kingdom": { regNo: "VAT Registration Number" },
    "United Arab Emirates": { regNo: "VAT Registration Number", date: "VAT Registration Date" },
    "Australia": { regNo: "Australian Business Number", date: "Generate First BAS From", rates: 2 },
    "United States": { rates: 3 }
  };
  var layout = null;

  function addRow() {
    var $row = $('<div class="rate_row">');
    [["tax_name", "Tax Name"], ["tax_percentage", "Rate(%)"], ["tax_authority", "Tax Authority"]].slice(0, layout.rates).forEach(function(f) {
      $('<div class="rate_cell">')
        .append($('<input type="text">').attr({ "data-field": f[0], placeholder: window.innerWidth <= 500 ? f[1] : "", "aria-label": f[1] }))
        .append('<p class="tax_error"></p>')
        .appendTo($row);
    });
    $row.append('<button type="button" class="rate_remove" aria-label="Remove tax"><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"><circle cx="8" cy="8" r="6.5"/><path d="M5 8h6"/></svg></button>');
    $("#rate_rows").append($row);
    syncRemove();
    $("#rate_rows").scrollTop($("#rate_rows")[0].scrollHeight);
  }

  // the last remaining tax cannot be removed
  function syncRemove() {
    $(".rate_remove").prop("disabled", $(".rate_row").length === 1);
  }

  function clearErrors() {
    $(".tax_error").text("");
    $("#tax_form .invalid").removeClass("invalid");
  }

  function update() {
    var yes = $("input[name=choice]:checked").val() === "yes";
    $("#tax_fields").prop("hidden", !yes || !layout);
    $("#tax_guide").prop("hidden", yes && !!layout);
    $("#tax_example").prop("hidden", !(yes && layout && layout.rates === 3));
    clearErrors();
  }

  function showErrors(errors) {
    $.each(errors, function(key, message) {
      var parts = key.split(".");
      var $error, $input;
      if (parts.length === 3) {
        $input = $(".rate_row").eq(+parts[1]).find('[data-field="' + parts[2] + '"]');
        $error = $input.next(".tax_error");
      } else {
        $input = $("#" + key);
        $error = $('[data-error="' + key + '"]');
      }
      $input.addClass("invalid");
      $error.text(message);
    });
  }

  $.getJSON("tax.php").done(function(res) {
    if (res.go) { location.replace(res.go); return; }
    if (!res.success) return;
    layout = layouts[res.country] || null;
    if (layout) {
      if (layout.regNo) { $("#reg_no_label").text(layout.regNo); $("#reg_no_field").prop("hidden", false); }
      if (layout.date) { $("#date_label").text(layout.date); $("#date_field").prop("hidden", false); }
      if (layout.rates) {
        $("#tax_rates").prop("hidden", false).toggleClass("two_fields", layout.rates === 2);
        addRow();
      }
    }
    update();
  });

  $("input[name=choice]").change(update);
  $("#new_tax").click(addRow);
  $("#rate_rows").on("click", ".rate_remove", function() {
    $(this).closest(".rate_row").remove();
    syncRemove();
  });
  $("#tax_form").on("input", "input[type=text], input[type=date]", function() {
    $(this).removeClass("invalid").next(".tax_error").text("");
  });

  $("#tax_form").submit(function(e) {
    e.preventDefault();
    clearErrors();

    var taxes = $(".rate_row").map(function() {
      var row = {};
      $(this).find("input").each(function() { row[$(this).attr("data-field")] = this.value; });
      return row;
    }).get();

    $(".tax_save").prop("disabled", true);
    $.ajax({
      url: "tax.php", type: "POST", dataType: "json",
      data: { choice: $("input[name=choice]:checked").val(), tax_reg_no: $("#tax_reg_no").val(), tax_date: $("#tax_date").val(), taxes: taxes }
    })
      .done(function(res) {
        if (res.success) { location.href = APP_PAGE; return; }
        if (res.go) { location.href = res.go; return; }
        if (res.errors) showErrors(res.errors);
        else $("#tax_form_error").text(res.message);
        $(".tax_save").prop("disabled", false);
      })
      .fail(function() {
        $("#tax_form_error").text("Server not reachable, please try again");
        $(".tax_save").prop("disabled", false);
      });
  });

});
