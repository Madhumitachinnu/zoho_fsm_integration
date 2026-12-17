// shared by the getting started pages and Tax: dropdowns, signed in check, sign out
// read here: document.currentScript is null inside the ready handler
var WEB_URL = new URL("../../Web/", document.currentScript.src).href;

$(document).ready(function() {

  var WEB = WEB_URL;

  var SIGNIN_PAGE = WEB + "SignIn/signin.html";

  // turns a <select> into a dropdown with a search box, like the one in zoho
  function makeDropdown(select) {
    var $select = $(select);
    var $dd = $('<div class="dd">');
    var $btn = $('<button type="button" class="input dd_btn" aria-haspopup="listbox">');
    var $box = $('<div class="dd_box"><input type="text" class="dd_search" aria-label="Search"><div class="dd_list" role="listbox"></div></div>');
    var $search = $box.find(".dd_search");
    var $list = $box.find(".dd_list");

    $select.before($dd);
    $dd.append($select, $btn, $box);
    $btn.attr("aria-label", $('label[for="' + select.id + '"]').text() || $select.attr("aria-label"));

    function refresh() {
      $btn.text($select.find("option:selected").text()).prop("disabled", select.disabled);
      $dd.prop("hidden", select.hidden);
    }

    function close() { $box.removeClass("open"); }

    function draw() {
      var term = $.trim($search.val()).toLowerCase();
      $list.empty();
      $select.find("option").each(function() {
        if (this.value === "" || $(this).text().toLowerCase().indexOf(term) < 0) return;
        $('<div class="dd_item" role="option">').text($(this).text()).attr("data-value", this.value)
          .toggleClass("selected", this.value === $select.val()).appendTo($list);
      });
      if (!$list.children().length) $list.append('<div class="dd_empty">No Results found</div>');
    }

    function choose(value) {
      $select.val(value).trigger("change");
      close();
      $btn.focus();
    }

    $btn.click(function() {
      if ($box.hasClass("open")) { close(); return; }
      $(".dd_box").removeClass("open");
      var r = this.getBoundingClientRect();
      $search.val("");
      draw();
      // keep the list inside the window on narrow screens
      var width = Math.min(Math.max(r.width, 353), window.innerWidth - 16);
      $box.addClass("open").css({ width: width, left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)) });
      var h = $box.outerHeight();
      var below = r.bottom + 6;
      $box.css("top", below + h > window.innerHeight && r.top - h - 6 > 0 ? r.top - h - 6 : below);
      $search.focus();
    });

    $search.on("input", draw).on("keydown", function(e) {
      var $items = $list.children(".dd_item");
      var i = $items.index($items.filter(".active"));
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        i = Math.max(0, Math.min($items.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)));
        var item = $items.removeClass("active").eq(i).addClass("active")[0];
        if (item) item.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") {
        e.preventDefault();
        var $pick = i >= 0 ? $items.eq(i) : $items.first();
        if ($pick.length) choose($pick.attr("data-value"));
      } else if (e.key === "Escape" || e.key === "Tab") {
        close();
      }
    });

    $list.on("click", ".dd_item", function() { choose($(this).attr("data-value")); });
    $(document).on("mousedown", function(e) { if (!$dd[0].contains(e.target)) close(); });
    $(window).on("resize", close);

    $select.on("change refresh", refresh);
    refresh();
  }


  $("select.input").each(function() { makeDropdown(this); });

  // only a signed in user can see these pages
  $.getJSON(WEB + "Session/session.php")
    .done(function(res) {
      if (!res.signed_in) { location.replace(SIGNIN_PAGE); return; }
      $(document).trigger("signed_in", [res]);
      $("#avatar").text(res.name.charAt(0).toUpperCase()).attr("title", res.name + " (click to sign out)");
      $("body").css("visibility", "visible");
    })
    .fail(function() { location.replace(SIGNIN_PAGE); });

  $("#avatar").click(function() {
    $.post(WEB + "SignOut/signout.php").always(function() { location.replace(SIGNIN_PAGE); });
  });


});

// "Does your organization collect Tax?", the last step of getting started
$(document).ready(function() {

  var APP_PAGE = "../../ERP/Catalog%20and%20Pricing/Services%20and%20Parts/services_and_parts.html";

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
