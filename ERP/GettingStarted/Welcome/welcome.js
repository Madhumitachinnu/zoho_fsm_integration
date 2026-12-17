// shared by the getting started pages and Tax: dropdowns, signed in check, sign out
// read here: document.currentScript is null inside the ready handler
var WEB_URL = new URL("../../../Web/", document.currentScript.src).href;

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

// the code above checks the session and fires signed_in with the user
$(document).on("signed_in", function(e, res) {
  $("#user_name").text(res.name);
});
