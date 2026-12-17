// Zoho FSM page loader.
// "start" : full white page, the van is drawn and "Zoho FSM" slides in (entering the app, reload).
// "content": sidebar and top bar stay, a small van loader sits in the content area (moving between app pages).
// The loader hides itself when the page makes <body> visible (both app shells already do that when ready).
// This file is included as the first thing inside <body>: the loader runs at once,
// the rest of the file waits until the page is parsed and jQuery is loaded.
(function () {
  "use strict";

  var VAN = "M286,58 V18 H99 L72,76 L13,106 V194 H58 A26.4,26.4 0 0 0 110.8,194 H188 A26.4,26.4 0 0 0 240.8,194 C240.8,186 238,180 233,174.5 L208.3,145.8 A44,44 0 1 1 275.7,145.8 L268,155";
  var BAR = "M72,76 H149.4";
  var TEXT = ["M359,112.5h75.7v17.3h-53.4v33.9h42.5v16.9h-42.5v46.8H359V112.5z", "M458.2,192.7c4.7,13.1,16.3,19.9,30.3,19.9c10.6,0,21.7-5.6,21.7-17.6c0-12.7-12.6-15-26.5-17.5 c-17.8-3.2-37.4-7-37.4-33.4c0-22.1,19.8-33.3,39.6-33.3c18.4,0,34.6,7.5,41.7,25.4l-16.3,7.4c-4.9-10.1-14-16.2-25.7-16.2 c-9.3,0-18.7,3.9-18.7,15.1c0,12.4,11.6,14.6,25.6,17.1c18,3.2,38.8,6.8,38.8,33.7c0,23.3-21.7,35.6-42.9,35.6 c-20.6,0-41.4-7.4-47.6-28.7L458.2,192.7z", "M549.1,112.5h28.2l33.1,83.7l32.9-83.7h27.5v114.9h-20.6v-87.6l-36.2,87.6h-9.9l-35-87.6v87.6h-20.1V112.5z", "M359.2,76.1l37-53.4h-33.2V12.1h50.6v5.2l-36.1,53.4h35v10.5h-53.3V76.1z", "M445.2,29.6c15.4,0,27.2,10.8,27.2,26.3c0,15.9-12.4,26.4-27.7,26.4c-15.4,0-27.8-10.7-27.8-26.1 C416.9,40.3,430,29.6,445.2,29.6z M459.4,56c0-9.3-4.7-17.1-14.7-17.1c-10.2,0-14.3,8.1-14.3,17.4c0,9,4.8,16.6,14.6,16.6 C455.1,73,459.4,64.8,459.4,56z", "M481.2,7.8h12.1v31c3.3-6.3,9.9-9.1,16.9-9.1c12.1,0,18.2,8.5,18.2,20v31.7h-12.2V50.9c0-7.3-3.8-11.3-10.8-11.3 c-7.8,0-12.1,4.8-12.1,12v29.7h-12.1V7.8z", "M564.6,29.6c15.4,0,27.2,10.8,27.2,26.3c0,15.9-12.4,26.4-27.7,26.4c-15.4,0-27.8-10.7-27.8-26.1 C536.2,40.3,549.3,29.6,564.6,29.6z M578.7,56c0-9.3-4.7-17.1-14.7-17.1c-10.2,0-14.3,8.1-14.3,17.4c0,9,4.8,16.6,14.6,16.6 C574.5,73,578.7,64.8,578.7,56z"];
  var MIN_MS = { start: 2400, content: 600 };   // shortest time the loader stays, so it never just flickers
  var MAX_MS = 15000;                            // never block the page forever

  // inside the app and moving between pages -> content loader, everything else -> start loader
  var nav = (performance.getEntriesByType && performance.getEntriesByType("navigation")[0]) || {};
  var fromApp = false;
  try { fromApp = /\/(ERP|Web\/Settings)\//.test(new URL(document.referrer).pathname) && new URL(document.referrer).origin === location.origin; } catch (e) {}
  var mode = fromApp && nav.type !== "reload" ? "content" : "start";

  function strokes(cls) {
    var head = "";
    if (cls) {
      ["red", "yellow", "blue"].forEach(function (c) {
        head += '<path class="fsm_ld_head fsm_ld_' + c + '" pathLength="1000" d="' + VAN + '"/>';
      });
    }
    return '<path class="fsm_ld_body" pathLength="1000" d="' + VAN + '"/>' +
      '<path class="fsm_ld_bar" pathLength="1000" d="' + BAR + '"/>' + head;
  }

  var svg;
  if (mode === "start") {
    svg = '<svg class="fsm_ld_logo" viewBox="0 0 680 240" aria-hidden="true">' +
      '<g class="fsm_ld_van">' + strokes(true) + '</g>' +
      '<g class="fsm_ld_text">' + TEXT.map(function (d) { return '<path d="' + d + '"/>'; }).join("") + '</g></svg>';
  } else {
    svg = '<svg class="fsm_ld_logo" viewBox="-10 0 320 240" aria-hidden="true"><g class="fsm_ld_van">' + strokes(true) + '</g></svg>';
  }

  var box = document.createElement("div");
  box.className = "fsm_loader fsm_loader_" + mode;
  box.setAttribute("role", "status");
  box.setAttribute("aria-label", "Loading");
  // pages built on the shared app shell keep a copy of their sidebar and top bar when left,
  // so the next page's loader can show the same chrome while the content loads, like Zoho
  var shell = true;
  var setup = !!(document.body && document.body.getAttribute("data-layout") === "settings");
  var key = setup ? "fsm_ld_setup" : shell ? "fsm_ld_app" : "";
  var sel = setup ? [".set_side", ".set_top"] : [".sidebar", ".topbar"];
  if (key) {
    window.addEventListener("pagehide", function () {
      var side = document.querySelector(sel[0]), top = document.querySelector(sel[1]);
      if (!side || !top || box.isConnected) return;
      try {
        sessionStorage.setItem(key, (side.outerHTML + top.outerHTML)
          .replace(/\sid="[^"]*"/g, "").replace(/\sstyle="display: none;"/g, ""));
      } catch (e) { /* storage full or blocked: plain placeholders are used */ }
    });
  }

  if (mode === "content") {
    var narrow = window.matchMedia && window.matchMedia("(max-width: 900px)").matches;
    var small = shell && !setup && (localStorage.getItem("fsm_side_small") === "1" || narrow);
    if (setup) box.classList.add("fsm_ld_light");
    var bare = setup && document.body.classList.contains("set_index");
    box.style.setProperty("--fsm_ld_side", bare ? "0px" : setup ? "260px" : small ? "64px" : "240px");
    var snap = key && !bare ? sessionStorage.getItem(key) : "";
    if (snap) {
      if (small) document.body.classList.add("side_small");
      box.innerHTML = '<div class="fsm_ld_chrome">' + snap + '</div><div class="fsm_ld_area">' + svg + "</div>";
      // mark this page in the copied menu and clear the old page's title
      [].forEach.call(box.querySelectorAll("a[href]"), function (a) {
        var here = a.pathname === location.pathname;
        a.classList.toggle("active", here && (a.classList.contains("side_item") || a.classList.contains("ss_item")));
      });
      var crumb = box.querySelector(".crumb");
      if (crumb) crumb.innerHTML = "";
    } else {
      box.innerHTML = '<div class="fsm_ld_side"></div><div class="fsm_ld_top"></div><div class="fsm_ld_area">' + svg + "</div>";
    }
  } else {
    box.innerHTML = svg;
  }
  (document.body || document.documentElement).appendChild(box);

  var shownAt = Date.now(), finished = false;
  function hide() {
    if (finished) return;
    finished = true;
    setTimeout(function () {
      box.classList.add("fsm_ld_out");
      setTimeout(function () { box.remove(); }, 200);
    }, Math.max(0, MIN_MS[mode] - (Date.now() - shownAt)));
  }
  window.FSMLoader = { hide: hide, mode: mode };

  // the page is ready when <body> becomes visible
  function bodyVisible() {
    return document.body && getComputedStyle(document.body).visibility === "visible";
  }
  function watch() {
    if (bodyVisible()) { hide(); return; }
    var mo = new MutationObserver(function () { if (bodyVisible()) { mo.disconnect(); hide(); } });
    mo.observe(document.body, { attributes: true, attributeFilter: ["style", "class"] });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch); else watch();
  setTimeout(hide, MAX_MS);
})();

document.addEventListener("DOMContentLoaded", function () {

// Shared shell of the Catalog & Pricing module: sidebar, navbar, widgets and the list view engine.
window.FSM = (function ($) {
  "use strict";

  var API = document.body.getAttribute("data-api") || "../settings.php";
  var SIGNIN_PAGE = "../../../Web/SignIn/signin.html";
  var SIGNOUT_URL = "../../../Web/SignOut/signout.php";
  var user = null;

  // every module shows its icon and name; only Catalog & Pricing has submodules
  // submodule: [name, icon x, icon y, page, selected icon x, selected icon y]
  var MENU = [
    ["Home", [-20, -30], []],
    ["Customers", [-99, -30], []],
    ["Work Order Management", [-174, -30], []],
    ["Work Plan", [-501, -279], []],
    ["Billing", [-326, -30], []],
    ["Catalog & Pricing", [-128, -281], [
      ["Services And Parts", -43, -183, "../../../ERP/Catalog%20and%20Pricing/Services%20and%20Parts/services_and_parts.html", -43, -213],
      ["Price Books", -398, -248, "../../../ERP/Catalog%20and%20Pricing/Price%20Books/price_books.html", -425, -248]
    ]],
    ["Workforce", [-250, -30], []],
    ["Team Hub", [-318, -280], []],
    ["Reports", [-403, -30], []]
  ];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function money(n) {
    var cur = (user && user.currency) || "INR";
    var sym = /INR|Rupee|₹/i.test(cur) ? "₹" : /USD|\$/i.test(cur) ? "$" : /EUR|€/i.test(cur) ? "€" : /GBP|£/i.test(cur) ? "£" : cur;
    return sym + " " + Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function symbol() { return money(0).split(" ")[0]; }
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function parseDate(s) {
    var p = String(s).split(/[- :]/);
    return new Date(p[0], p[1] - 1, p[2], p[3] || 0, p[4] || 0, p[5] || 0);
  }
  function fmtDay(s) { var d = parseDate(s); return MONTHS[d.getMonth()] + " " + ("0" + d.getDate()).slice(-2) + ", " + d.getFullYear(); }
  function fmtTime(s) {
    var d = parseDate(s), h = d.getHours();
    return ("0" + (h % 12 || 12)).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2) + (h < 12 ? " AM" : " PM");
  }
  function fmtDate(s) { return fmtDay(s) + " " + fmtTime(s); }
  function duration(min) {
    min = Number(min) || 0;
    if (!min) return "< 1 min";
    var h = Math.floor(min / 60), m = min % 60, out = [];
    if (h) out.push(h + (h > 1 ? " hrs" : " hr"));
    if (m) out.push(m + (m > 1 ? " mins" : " min"));
    return out.join(" ");
  }
  function avatar(cls) {
    return '<span class="avatar ' + (cls || "") + '">' + esc((user.full_name || "?").trim().charAt(0).toUpperCase()) + "</span>";
  }

  function api(action, data, opts) {
    opts = opts || {};
    var req;
    if (opts.get) {
      req = $.ajax({ url: API, data: $.extend({ action: action }, data || {}), dataType: "json", cache: false });
    } else {
      var fd = new FormData();
      fd.append("data", JSON.stringify(data || {}));
      $.each(opts.files || [], function (i, f) { fd.append("files[]", f, f.name); });
      req = $.ajax({ url: API + "?action=" + encodeURIComponent(action), method: "POST", data: fd, processData: false, contentType: false, dataType: "json" });
    }
    return req.then(function (res) {
      if (res.signed_in === false) { location.replace(SIGNIN_PAGE); return $.Deferred().promise(); }
      if (!res.success) { toast(res.message || "Something went wrong", true); return $.Deferred().reject(res); }
      return res;
    }, function () {
      toast("Could not reach the server, please try again", true);
      return $.Deferred().reject();
    });
  }

  var toastTimer;
  function toast(msg, error) {
    $(".toast").remove();
    var $t = $('<div class="toast' + (error ? " error" : "") + '" role="status"><i class="ok bi ' + (error ? "bi-exclamation-circle-fill" : "bi-check-circle-fill") + '"></i><span></span><button type="button" aria-label="Close"><i class="bi bi-x-lg"></i></button></div>');
    $t.find("span").text(msg);
    $t.find("button").on("click", function () { $t.remove(); });
    $("body").append($t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { $t.remove(); }, 4000);
  }
  // Help opens Zoho FSM's own help site
  function help() { window.open("https://www.zoho.com/fsm/help/", "_blank", "noopener"); }

  /* ---------- popup menu ---------- */
  function closeMenu() {
    $(".pop").remove();
    $(".sel.open").removeClass("open");
    $(document).off(".fsmpop");
  }
  // items: {label, fn, on, html, keep, del}; opts: {search, title, foot, width, align, empty}
  function menu($anchor, items, opts) {
    opts = opts || {};
    closeMenu();
    var $p = $('<div class="pop"></div>');
    if (opts.search) $p.append('<div class="pop_search"><i class="bi bi-search"></i><input type="text" placeholder="Search"></div>');
    var $list = $("<div></div>").appendTo($p);
    function draw(term) {
      $list.empty();
      if (opts.title) $list.append($('<div class="pop_title"></div>').text(opts.title));
      var shown = 0;
      items.forEach(function (it) {
        if (term && it.label.toLowerCase().indexOf(term) < 0) return;
        shown++;
        var $i = $('<div class="pop_item' + (it.on ? " on" : "") + '"></div>');
        if (it.html) $i.html(it.html); else $i.text(it.label);
        if (it.del) $('<i class="del bi bi-trash"></i>').appendTo($i).on("click", function (e) { e.stopPropagation(); closeMenu(); it.del(); });
        $i.on("click", function (e) {
          e.stopPropagation();
          if (!it.keep) closeMenu();
          if (it.fn) it.fn($i);
        });
        $list.append($i);
      });
      if (!shown) $list.append($('<div class="pop_empty"></div>').text(opts.empty || "No Results found"));
    }
    draw("");
    if (opts.foot) {
      $('<div class="pop_foot"><div class="pop_item"></div></div>').appendTo($p).find(".pop_item").text(opts.foot.label)
        .on("click", function (e) { e.stopPropagation(); closeMenu(); opts.foot.fn(); });
    }
    $p.find(".pop_search input").on("input", function () { draw(this.value.trim().toLowerCase()); });
    $p.on("mousedown click", function (e) { e.stopPropagation(); });
    $("body").append($p);
    var r = $anchor[0].getBoundingClientRect();
    if (opts.width) $p.css("width", opts.width === "anchor" ? r.width : opts.width);
    var w = $p.outerWidth(), h = $p.outerHeight();
    var left = opts.align === "right" ? r.right - w : r.left;
    var top = r.bottom + 4;
    if (top + h > innerHeight - 6) top = Math.max(6, r.top - h - 4 > 6 ? r.top - h - 4 : innerHeight - h - 6);
    $p.css({ left: Math.max(6, Math.min(left, innerWidth - w - 6)), top: top });
    $p.find(".pop_search input").trigger("focus");
    setTimeout(function () {
      $(document).on("mousedown.fsmpop", closeMenu).on("keydown.fsmpop", function (e) { if (e.key === "Escape") closeMenu(); });
    });
    return $p;
  }

  /* ---------- select widget ---------- */
  // cfg: {options, value, placeholder, search, required, multi, disabled, onChange, foot, empty}
  function select($host, cfg) {
    var value = cfg.multi ? (cfg.value || []).slice() : (cfg.value == null ? null : cfg.value);
    var $s = $('<div class="sel" tabindex="0" role="combobox"></div>');
    if (cfg.required) $s.addClass("req");
    if (cfg.multi) $s.addClass("multi");
    if (cfg.disabled) $s.addClass("disabled");
    function options() { return typeof cfg.options === "function" ? cfg.options() : cfg.options; }
    function draw() {
      $s.empty();
      if (cfg.multi) {
        value.forEach(function (v) {
          var $t = $('<span class="tag"><span></span><i class="bi bi-x"></i></span>');
          $t.find("span").text(v);
          $t.find("i").on("click", function (e) { e.stopPropagation(); value.splice(value.indexOf(v), 1); draw(); changed(); });
          $s.append($t);
        });
      } else {
        var empty = value === null || value === "";
        $('<span class="val"></span>').toggleClass("ph", empty).text(empty ? (cfg.placeholder || "Select") : value).appendTo($s);
      }
      $s.append('<i class="caret bi bi-caret-down-fill"></i>');
    }
    function changed() { if (cfg.onChange) cfg.onChange(value); }
    function open() {
      if (cfg.disabled) return;
      var items = options().map(function (o) {
        return {
          label: o,
          on: cfg.multi ? value.indexOf(o) >= 0 : o === value,
          fn: function () {
            if (cfg.multi) {
              var i = value.indexOf(o);
              if (i < 0) value.push(o); else value.splice(i, 1);
            } else value = o === "-None-" ? "" : o;
            draw(); changed();
          }
        };
      });
      menu($s, items, { search: cfg.search, width: "anchor", foot: cfg.foot, empty: cfg.empty });
      $s.addClass("open");
    }
    $s.on("click", open).on("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
    draw();
    $host.empty().append($s);
    return {
      $el: $s,
      get: function () { return cfg.multi ? value.slice() : (value == null ? "" : value); },
      set: function (v) { value = cfg.multi ? v.slice() : v; draw(); }
    };
  }

  /* ---------- modal ---------- */
  function modal(body, okLabel, opts) {
    opts = opts || {};
    closeMenu();
    var $w = $('<div class="modal_wrap"><div class="modal' + (opts.wide ? " wide" : "") + '"><div class="modal_body"></div><div class="modal_foot"><button type="button" class="btn m_cancel">Cancel</button><button type="button" class="btn green m_ok"></button></div></div></div>');
    $w.find(".modal_body").html(body);
    $w.find(".m_ok").text(okLabel);
    $w.find(".m_cancel").on("click", function () { $w.remove(); });
    $("body").append($w);
    return { $el: $w, close: function () { $w.remove(); }, ok: function (fn) { $w.find(".m_ok").on("click", fn); return this; } };
  }
  function confirmBox(title, text, okLabel, fn) {
    var m = modal("<h3>" + esc(title) + "</h3><p>" + esc(text) + "</p>", okLabel);
    m.ok(function () { m.close(); fn(); });
    return m;
  }

  /* ---------- drawer ---------- */
  function drawer(title) {
    closeMenu();
    $(".drawer_wrap").remove();
    var $w = $('<div class="drawer_wrap"><div class="drawer"><div class="drawer_head"><h2></h2><div class="head_extra"></div><button type="button" class="x" aria-label="Close"><i class="bi bi-x-lg"></i></button></div><div class="drawer_body"></div><div class="drawer_foot"><button type="button" class="btn d_cancel">Cancel</button><button type="button" class="btn green d_save">Save</button></div></div></div>');
    $w.find("h2").text(title);
    function close() { closeMenu(); $w.remove(); }
    $w.find(".x, .d_cancel").on("click", close);
    $("body").append($w);
    return { $el: $w, $body: $w.find(".drawer_body"), $extra: $w.find(".head_extra"), $save: $w.find(".d_save"), $foot: $w.find(".drawer_foot"), close: close };
  }

  /* ---------- shell ---------- */
  function renderShell(active) {
    var html = '<aside class="sidebar"><div class="side_logo"><i class="logo_icon"></i><span>Zoho FSM</span></div><nav class="side_menu">';
    MENU.forEach(function (g) {
      var cur = g[0] === "Catalog & Pricing";
      html += '<div class="side_group' + (cur ? " open current" : "") + '" title="' + esc(g[0]) + '"><i class="ico18" style="background-position:' + g[1][0] + "px " + g[1][1] + 'px"></i><span class="side_label">' + esc(g[0]) + "</span>" + (g[2].length ? '<i class="side_arrow"></i>' : "") + '</div><div class="side_sub">';
      g[2].forEach(function (s) {
        html += '<a class="side_item' + (s[0] === active ? " active" : "") + '" href="' + s[3] + '"><i class="ico16" style="background-position:' + (s[0] === active ? s[4] : s[1]) + "px " + (s[0] === active ? s[5] : s[2]) + 'px"></i><span>' + esc(s[0]) + "</span></a>";
      });
      html += "</div>";
    });
    html += '</nav><button type="button" class="side_toggle" aria-label="Collapse sidebar"><i></i></button></aside>';
    html += '<header class="topbar"><div class="crumb"></div><div class="top_right"><span class="top_plan">Premium Trial</span><span class="top_div"></span>' +
      '<button type="button" class="top_btn" id="btn_quick" aria-label="Quick create"><i class="i_plus"></i></button><button type="button" class="top_btn" id="btn_settings" aria-label="Settings"><i class="i_gear"></i></button><button type="button" class="top_btn" id="btn_bell" aria-label="Notifications"><i class="i_bell"></i></button>' +
      '<span id="btn_user">' + avatar() + "</span></div></header>";
    $("body").prepend(html);
    crumb(active);

    // the sidebar shrinks to icons on narrow windows; the user's own choice is kept for wide ones
    var narrow = window.matchMedia("(max-width: 900px)");
    function sideSize() {
      $("body").toggleClass("side_small", narrow.matches || localStorage.getItem("fsm_side_small") === "1");
    }
    sideSize();
    if (narrow.addEventListener) narrow.addEventListener("change", sideSize);
    $(".side_toggle").on("click", function () {
      $("body").toggleClass("side_small");
      if (!narrow.matches) localStorage.setItem("fsm_side_small", $("body").hasClass("side_small") ? "1" : "0");
    });
    $(".side_menu").on("click", ".side_group", function () {
      var $g = $(this);
      if (!$g.next(".side_sub").children().length) return;
      if ($("body").hasClass("side_small")) {
        $("body").removeClass("side_small");
        if (!narrow.matches) localStorage.setItem("fsm_side_small", "0");
        $(".side_group").removeClass("open");
        $g.addClass("open");
        return;
      }
      var was = $g.hasClass("open");
      $(".side_group").removeClass("open");
      $g.toggleClass("open", !was);
    });
    $("#btn_settings").on("click", openSetup);
    $("#btn_quick").on("click", function () {
      var $b = $(this);
      menu($b, [
        { label: "Service", fn: function () { goCreate("Service"); } },
        { label: "Part", fn: function () { goCreate("Goods"); } }
      ], { align: "right", title: "SERVICE AND PART" });
    });
    $("#btn_bell").on("click", notifications);
    $("#btn_user").on("click", profile);
  }
  // Setup lives in Web/Settings, its back arrow returns to the page that opened it
  function openSetup() {
    sessionStorage.setItem("fsm_setup_back", location.href);
    location.href = "../../../Web/Settings/Setup/setup.html";
  }
  function goCreate(type) {
    var url = "../../../ERP/Catalog%20and%20Pricing/Services%20and%20Parts/services_and_parts.html";
    if (window.FSM.createItem) window.FSM.createItem(type);
    else { sessionStorage.setItem("fsm_create", type); location.href = url; }
  }
  function crumb(current, link) {
    var $c = $(".crumb").empty();
    $c.append('<span class="c_root">Catalog &amp; Pricing</span><i class="c_sep"></i>');
    if (link) $('<a></a>').attr("href", link).text(current).appendTo($c);
    else $("<span></span>").text(current).appendTo($c);
  }

  function panel(html) {
    closeMenu();
    var $w = $('<div class="panel_wrap"><div class="panel"></div></div>');
    $w.find(".panel").html(html);
    $w.on("mousedown", function (e) { if (e.target === this) $w.remove(); });
    $w.on("click", ".x", function () { $w.remove(); });
    $("body").append($w);
    return $w;
  }
  function notifications() {
    var $p = panel('<div class="p_head">Notifications<button type="button" class="x" aria-label="Close"><i class="bi bi-x-lg"></i></button></div>' +
      '<div class="p_search"><input class="inp" placeholder="Search Notifications"></div><div class="p_chips">' +
      ["All", "Mentions", "Appointments", "Estimates", "WhatsApp"].map(function (c, i) { return '<button type="button"' + (i ? "" : ' class="on"') + ">" + c + "</button>"; }).join("") +
      '</div><div class="p_empty"><i class="bi bi-bell"></i><b>No Notifications Available</b>There are no notifications to display. Please check back later.</div>');
    if (window.Notification && Notification.permission === "denied") $p.find(".p_head").after('<div class="p_warn">You\'ve blocked notifications from our site, please enable in your browser settings.</div>');
    $p.on("click", ".p_chips button", function () { $(this).addClass("on").siblings().removeClass("on"); });
  }
  function profile() {
    var $p = panel('<div class="p_head u_head"><button type="button" class="x" aria-label="Close"><i class="bi bi-x-lg"></i></button>' + avatar("lg") +
      '<span class="name">' + esc(user.full_name) + '</span><span class="uid">User Id: ' + esc(user.id) + '</span>' +
      '<div class="u_btns"><button type="button" class="btn clear" id="btn_signout">Sign Out</button></div></div>' +
      '<div class="u_card"><h4>' + esc(user.business_name || "My Business") + "</h4>" + esc(user.email) + "</div>" +
      '<div class="u_card"><h4>Subscription <span class="pill_active">PremiumTrial</span></h4><small>Premium edition trial</small></div>' +
      '<div class="u_foot">Get Zoho FSM mobile application</div>');
    $p.on("click", "#btn_signout", function () {
      $.post(SIGNOUT_URL).always(function () { location.replace(SIGNIN_PAGE); });
    });
  }

  function init(active, ready) {
    api("me", {}, { get: true }).then(function (res) {
      user = res.user;
      renderShell(active);
      $("body").removeClass("hide_until_ready");
      ready();
    }, function () { $("body").removeClass("hide_until_ready"); });
  }

  /* ---------- criteria ---------- */
  var OPERATORS = ["contains", "doesn't contains", "is", "isn't", "starts with", "ends with", "is empty", "is not empty"];
  function match(actual, op, wanted) {
    var a = String(actual == null ? "" : actual).toLowerCase(), w = String(wanted == null ? "" : wanted).trim().toLowerCase();
    switch (op) {
      case "contains": return a.indexOf(w) >= 0;
      case "doesn't contains": return a.indexOf(w) < 0;
      case "is": return a === w;
      case "isn't": return a !== w;
      case "starts with": return a.indexOf(w) === 0;
      case "ends with": return w === "" || a.slice(-w.length) === w;
      case "is empty": return a === "";
      case "is not empty": return a !== "";
    }
    return true;
  }

  /* ---------- list view ---------- */
  // cfg: {key, title, rows, columns, allColumns, id, views(), view, createHtml, bindCreate, filterFields, simple, open, remove, createView}
  function list($host, cfg) {
    var storeKey = "fsm_list_" + cfg.key;
    var prefs = {};
    try { prefs = JSON.parse(localStorage.getItem(storeKey)) || {}; } catch (e) { prefs = {}; }
    function save() { localStorage.setItem(storeKey, JSON.stringify(prefs)); }
    var byKey = {};
    cfg.columns.forEach(function (c) { byKey[c.key] = c; });
    var first = cfg.columns[0].key;
    function defaults() { return cfg.columns.filter(function (c) { return !c.hidden; }).map(function (c) { return c.key; }); }
    if (!prefs.cols || !prefs.cols.length) prefs.cols = defaults();
    prefs.cols = prefs.cols.filter(function (k) { return byKey[k]; });
    if (prefs.cols.indexOf(first) < 0) prefs.cols.unshift(first);
    if (!prefs.pinned) prefs.pinned = [first];
    if (!prefs.widths) prefs.widths = {};
    if (!prefs.per) prefs.per = 10;

    var view = null, page = 1, selected = {}, sort = null, showTotal = false;
    var criteria = [];
    var advanced = false, filterClosed = false;
    var simpleVals = {}, advVals = {};

    function views() { return cfg.views(); }
    function setView(label) {
      view = views().filter(function (v) { return v.label === label; })[0] || views().filter(function (v) { return v.label === cfg.view; })[0] || views()[0];
      prefs.view = view.label; save();
      page = 1; selected = {};
    }
    setView(prefs.view || cfg.view);

    function visibleCols() {
      var keys = view.columns && view.columns.length ? view.columns.filter(function (k) { return byKey[k]; }) : prefs.cols;
      var pins = keys.filter(function (k) { return prefs.pinned.indexOf(k) >= 0; });
      return pins.concat(keys.filter(function (k) { return pins.indexOf(k) < 0; }));
    }
    function rows() {
      var out = cfg.rows().filter(function (r) {
        if (!view.test(r)) return false;
        return criteria.every(function (c) {
          var v = byKey[c.key].val(r);
          if (c.any) return c.any.indexOf(v) >= 0;
          return match(v, c.op, c.value);
        });
      });
      if (sort) {
        var col = byKey[sort.key], get = col.sortVal || col.val;
        out.sort(function (a, b) {
          var x = get(a), y = get(b);
          var d = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" });
          return sort.dir * d;
        });
      }
      return out;
    }

    $host.html('<div class="list"><div class="list_top"></div><div class="list_body"><div class="filter"></div><div class="grid"><div class="grid_scroll"></div><button type="button" class="grid_gear" aria-label="Table settings"><i class="bi bi-sliders"></i></button><div class="grid_foot"></div></div></div></div>');
    var $top = $host.find(".list_top"), $filter = $host.find(".filter"), $scroll = $host.find(".grid_scroll"), $foot = $host.find(".grid_foot");

    function selectedIds() { return Object.keys(selected); }
    function drawTop() {
      $top.empty();
      var n = selectedIds().length;
      if (n) {
        $top.append('<div class="sel_info"><span>' + n + ' Records Selected</span><span class="top_div"></span><button type="button" class="link clear_sel">Clear Selection</button></div><div class="right"><button type="button" class="btn red bulk_del">Delete</button><button type="button" class="icon_btn help" aria-label="Help"><i class="bi bi-question-lg"></i></button></div>');
        $top.find(".clear_sel").on("click", function () { selected = {}; draw(); });
        $top.find(".bulk_del").on("click", function () {
          confirmBox("Confirm Delete", n > 1 ? "Are you sure to delete these records?" : "Are you sure to delete this record?", "Delete", function () {
            cfg.remove(selectedIds()).then(function () { selected = {}; draw(); });
          });
        });
      } else {
        $top.append('<button type="button" class="view_btn"><span></span><i class="bi bi-chevron-down"></i></button><div class="right">' + cfg.createHtml + '<button type="button" class="icon_btn help" aria-label="Help"><i class="bi bi-question-lg"></i></button></div>');
        $top.find(".view_btn span").text(view.label);
        $top.find(".view_btn").on("click", function () {
          var items = views().map(function (v) {
            return { label: v.label, on: v.label === view.label, del: v.id ? function () {
              confirmBox("Confirm Delete", "Are you sure to delete this custom view?", "Delete", function () { cfg.removeView(v.id); });
            } : null, fn: function () { setView(v.label); draw(); } };
          });
          menu($(this), items, { search: true, width: 250, title: "DEFAULT VIEWS", foot: cfg.createView ? { label: "+ Create Custom View", fn: cfg.createView } : null });
        });
        cfg.bindCreate($top);
      }
      $top.find(".help").on("click", help);
    }

    function drawFilter() {
      $filter.toggleClass("closed", filterClosed);
      $filter.html('<div class="filter_head"><button type="button" class="f_toggle" aria-label="Toggle filter"><i class="bi bi-chevron-left"></i></button><span></span></div><div class="filter_scroll"></div>');
      $filter.find(".filter_head span").text("Filter " + cfg.title);
      $filter.find(".f_toggle").on("click", function () { filterClosed = !filterClosed; $filter.toggleClass("closed", filterClosed); });
      var $b = $filter.find(".filter_scroll");
      if (!advanced) {
        cfg.simple.forEach(function (k) {
          var c = byKey[k], $f = $('<div class="f_field"><label></label><div></div></div>');
          $f.find("label").text(c.label);
          if (c.options) {
            select($f.find("div"), { options: c.options, multi: !c.single, placeholder: "", value: simpleVals[k] || (c.single ? "" : []), onChange: function (v) { simpleVals[k] = v; applySimple(); } });
          } else {
            $('<input class="inp" placeholder="Type here">').val(simpleVals[k] || "").on("input", function () { simpleVals[k] = this.value; applySimple(); }).appendTo($f.find("div"));
          }
          $b.append($f);
        });
        $('<span class="f_switch">Switch to Advanced Filter &raquo;</span>').appendTo($b).on("click", function () { advanced = true; simpleVals = {}; criteria = []; drawFilter(); draw(); });
      } else {
        var $s = $('<input class="inp f_search" placeholder="Search" style="width:100%">').appendTo($b);
        var $list = $("<div></div>").appendTo($b);
        cfg.filterFields.forEach(function (k) {
          var c = byKey[k], $f = $('<div class="f_item"><label class="f_check"><input type="checkbox"><span></span></label><div class="f_sub" hidden><div class="f_op"></div><div class="f_val"></div></div></div>');
          $f.attr("data-label", c.label.toLowerCase());
          $f.find(".f_check span").text(c.label);
          function on() {
            var bool = c.single;
            advVals[k] = advVals[k] || { op: bool ? "is" : "contains", value: bool ? c.options[0] : "" };
            var a = advVals[k], $val = $f.find(".f_val").empty();
            function drawVal() {
              $val.empty();
              if (bool) select($val, { options: c.options, value: a.value, onChange: function (v) { a.value = v; } });
              else if (a.op.indexOf("empty") < 0) $('<input class="inp" placeholder="Type here">').val(a.value).on("input", function () { a.value = this.value; }).appendTo($val);
            }
            select($f.find(".f_op"), { options: bool ? ["is", "isn't"] : OPERATORS, value: a.op, onChange: function (v) { a.op = v; drawVal(); } });
            drawVal();
            $f.find(".f_sub").prop("hidden", false);
          }
          $f.find("input[type=checkbox]").prop("checked", !!advVals[k]).on("change", function () {
            if (this.checked) on(); else { delete advVals[k]; $f.find(".f_sub").prop("hidden", true); }
            drawFoot();
          });
          if (advVals[k]) on();
          $list.append($f);
        });
        $s.on("input", function () {
          var t = this.value.trim().toLowerCase();
          $list.children().each(function () { $(this).toggle($(this).attr("data-label").indexOf(t) >= 0); });
        });
        $('<span class="f_switch" style="display:inline-block;margin-top:12px">Switch to Simple Filter &raquo;</span>').appendTo($b).on("click", function () { advanced = false; advVals = {}; criteria = []; drawFilter(); draw(); });
        drawFoot();
      }
    }
    function drawFoot() {
      $filter.find(".filter_foot").remove();
      if (!advanced || !Object.keys(advVals).length) return;
      $('<div class="filter_foot"><button type="button" class="btn f_clear">Clear</button><button type="button" class="btn green f_apply">Apply Filter</button></div>').appendTo($filter);
      $filter.find(".f_clear").on("click", function () { advVals = {}; criteria = []; drawFilter(); page = 1; draw(); });
      $filter.find(".f_apply").on("click", function () {
        var bad = false;
        criteria = Object.keys(advVals).map(function (k) {
          var a = advVals[k];
          if (a.op.indexOf("empty") < 0 && !String(a.value).trim()) bad = true;
          return { key: k, op: a.op, value: a.value };
        });
        if (bad) { criteria = []; toast("Please enter a value for the selected fields", true); return; }
        page = 1; selected = {}; draw();
      });
    }
    function applySimple() {
      criteria = [];
      cfg.simple.forEach(function (k) {
        var v = simpleVals[k];
        if (Array.isArray(v)) { if (v.length) criteria.push({ key: k, any: v }); }
        else if (v && String(v).trim()) criteria.push({ key: k, op: byKey[k].options ? "is" : "contains", value: v });
      });
      page = 1; selected = {}; draw();
    }

    function drawGrid() {
      var all = rows();
      var pages = Math.max(1, Math.ceil(all.length / prefs.per));
      if (page > pages) page = pages;
      var slice = all.slice((page - 1) * prefs.per, page * prefs.per);
      var cols = visibleCols();
      var $t = $('<table><colgroup></colgroup><thead><tr></tr></thead><tbody></tbody></table>').toggleClass("wrap", !!prefs.wrap);
      var width = 31, left = 31, lefts = {};
      $t.find("colgroup").append('<col style="width:31px">');
      cols.forEach(function (k) {
        var w = prefs.widths[k] || 150;
        $t.find("colgroup").append($("<col>").attr("data-key", k).css("width", w));
        if (prefs.pinned.indexOf(k) >= 0) { lefts[k] = left; left += w; }
        width += w;
      });
      $t.find("colgroup").append('<col style="width:40px">');
      $t.css("width", width + 40);
      var $hr = $t.find("thead tr").append('<th class="chk"><input type="checkbox" class="chk_all" aria-label="Select all"></th>');
      cols.forEach(function (k) {
        var pin = k in lefts;
        var $th = $('<th><div class="th_in"><span class="th_label"></span>' + (pin ? '<i class="bi bi-pin-angle"></i>' : "") + (sort && sort.key === k ? '<i class="bi bi-arrow-' + (sort.dir > 0 ? "up" : "down") + '"></i>' : "") + '<button type="button" class="th_more" aria-label="Column options"><i class="bi bi-three-dots-vertical"></i></button></div><span class="resize"></span></th>');
        $th.find(".th_label").text(byKey[k].label);
        if (pin) $th.addClass("pinned").css("left", lefts[k]);
        $th.find(".th_more").on("click", function () {
          var $b = $(this);
          menu($b, [
            { label: "Sort", keep: true, html: 'Sort<i class="more bi bi-chevron-right"></i>', fn: function () {
              setTimeout(function () {
                menu($b, [
                  { label: "Ascending", on: sort && sort.key === k && sort.dir > 0, fn: function () { sort = { key: k, dir: 1 }; draw(); } },
                  { label: "Descending", on: sort && sort.key === k && sort.dir < 0, fn: function () { sort = { key: k, dir: -1 }; draw(); } }
                ]);
              });
            } },
            { label: pin ? "Unpin" : "Pin", fn: function () {
              if (pin) prefs.pinned.splice(prefs.pinned.indexOf(k), 1); else prefs.pinned.push(k);
              save(); draw();
            } }
          ]);
        });
        $th.find(".resize").on("mousedown", function (e) {
          e.preventDefault();
          var x0 = e.clientX, w0 = prefs.widths[k] || 150;
          $(document).on("mousemove.fsmcol", function (ev) {
            var w = Math.max(80, w0 + ev.clientX - x0);
            prefs.widths[k] = w;
            $t.find('col[data-key="' + k + '"]').css("width", w);
          }).one("mouseup", function () { $(document).off("mousemove.fsmcol"); save(); drawGrid(); });
        });
        $hr.append($th);
      });
      $hr.append("<th></th>");
      var $tb = $t.find("tbody");
      slice.forEach(function (r) {
        var id = String(r[cfg.id]);
        var $tr = $("<tr></tr>").toggleClass("selected", !!selected[id]);
        var $c = $('<td class="chk"><input type="checkbox" aria-label="Select row"></td>');
        $c.find("input").prop("checked", !!selected[id]);
        $c.on("click", function (e) {
          e.stopPropagation();
          if (selected[id]) delete selected[id]; else selected[id] = true;
          draw();
        });
        $tr.append($c);
        cols.forEach(function (k) {
          var col = byKey[k], $td = $("<td></td>");
          if (col.html) $td.html(col.html(r)); else $td.text(col.val(r)).attr("title", col.val(r));
          if (k === first) $td.addClass("first");
          if (k in lefts) $td.addClass("pinned").css("left", lefts[k]);
          $tr.append($td);
        });
        $tr.append("<td></td>").on("click", function () { cfg.open(r); });
        $tb.append($tr);
      });
      $t.find(".chk_all").prop("checked", slice.length > 0 && slice.every(function (r) { return selected[r[cfg.id]]; })).on("change", function () {
        var on = this.checked;
        slice.forEach(function (r) { if (on) selected[r[cfg.id]] = true; else delete selected[r[cfg.id]]; });
        draw();
      });
      $scroll.empty().append($t);
      if (!slice.length) $scroll.append('<div class="grid_none">No Records Found</div>');

      $foot.html('<span class="total">Total records : <b></b></span><div class="pager"><button type="button" class="prev" aria-label="Previous page"><i class="bi bi-chevron-left"></i></button><span class="num"></span><button type="button" class="next" aria-label="Next page"><i class="bi bi-chevron-right"></i></button></div><button type="button" class="per_btn"><span></span><i class="bi bi-chevron-down"></i></button>');
      $foot.find(".total b").text(showTotal ? all.length : "###").on("click", function () { showTotal = true; drawGrid(); });
      $foot.find(".num").text(page);
      $foot.find(".prev").prop("disabled", page <= 1).on("click", function () { page--; drawGrid(); });
      $foot.find(".next").prop("disabled", page >= pages).on("click", function () { page++; drawGrid(); });
      $foot.find(".per_btn span").text(prefs.per + " Records per page");
      $foot.find(".per_btn").on("click", function () {
        menu($(this), [10, 20, 30, 40, 50, 100].map(function (n) {
          return { label: n + " Records per page", on: n === prefs.per, fn: function () { prefs.per = n; page = 1; save(); drawGrid(); } };
        }), { align: "right" });
      });
    }

    function manageColumns($anchor) {
      var order = prefs.cols.concat(cfg.columns.map(function (c) { return c.key; }).filter(function (k) { return prefs.cols.indexOf(k) < 0; }));
      var m = modal('<h3>Manage Column</h3><div class="pop_search"><i class="bi bi-search"></i><input type="text" placeholder="Search"></div><div class="col_list" style="max-height:320px;overflow:auto"></div>', "Apply");
      var $l = m.$el.find(".col_list"), drag = null;
      order.forEach(function (k) {
        var $i = $('<label class="f_check" draggable="true"><i class="bi bi-grip-vertical"></i><input type="checkbox"><span></span></label>').attr("data-key", k);
        $i.find("span").text(byKey[k].label);
        $i.find("input").prop("checked", prefs.cols.indexOf(k) >= 0).prop("disabled", k === first);
        if (k === first) { $i.attr("draggable", "false").append('<i class="bi bi-pin-angle"></i>'); }
        $i.on("dragstart", function () { drag = this; }).on("dragover", function (e) {
          e.preventDefault();
          if (!drag || drag === this || $(this).data("key") === first) return;
          if ($(drag).index() < $(this).index()) $(this).after(drag); else $(this).before(drag);
        });
        $l.append($i);
      });
      m.$el.find(".pop_search input").on("input", function () {
        var t = this.value.trim().toLowerCase();
        $l.children().each(function () { $(this).css("display", $(this).text().toLowerCase().indexOf(t) >= 0 ? "" : "none"); });
      });
      m.ok(function () {
        prefs.cols = $l.children().filter(function () { return $(this).find("input").prop("checked"); }).map(function () { return $(this).attr("data-key"); }).get();
        save(); m.close(); draw();
      });
    }
    $host.find(".grid_gear").on("click", function () {
      var $b = $(this);
      menu($b, [
        { label: "Manage Column", fn: function () { manageColumns($b); } },
        { label: "Reset Column Size", fn: function () { prefs.widths = {}; save(); drawGrid(); } },
        { label: prefs.wrap ? "Clip Text" : "Wrap Text", fn: function () { prefs.wrap = !prefs.wrap; save(); drawGrid(); } }
      ], { align: "right" });
    });

    function draw() { closeMenu(); drawTop(); drawGrid(); }
    drawFilter();
    draw();
    return { draw: draw, setView: function (label) { setView(label); draw(); } };
  }

  return {
    init: init, api: api, toast: toast, help: help, menu: menu, closeMenu: closeMenu, select: select, modal: modal, confirm: confirmBox, drawer: drawer,
    list: list, crumb: crumb, esc: esc, money: money, symbol: symbol, fmtDate: fmtDate, fmtDay: fmtDay, fmtTime: fmtTime, duration: duration, avatar: avatar,
    parseDate: parseDate, match: match, OPERATORS: OPERATORS,
    user: function () { return user; },
    useUser: function (u) { user = u; },
    notifications: notifications, profile: profile, panel: panel,
    UNITS: ["-None-", "Box", "Carton", "Dozen", "Each", "Hours", "Impressions", "Lb", "M", "Pack", "Pages", "Pieces", "Quantity", "Reams", "Sheet", "Spiral Binder", "Sq Ft"]
  };
})(jQuery);

// Catalog & Pricing > Services And Parts
(function ($) {
  "use strict";
  var F = window.FSM, esc = F.esc;
  var $page = $("#page");
  var TITLE = "Services And Parts";
  var data = { items: [], views: [], jobSheets: [] };
  var listApi = null, current = null, tab = "Timeline", overflowTab = "Job Sheets";

  function typeLabel(t) { return t === "Service" ? "Service" : "Part"; }
  function owner() { return F.user().full_name; }
  function person() { return '<span class="person">' + F.avatar("sm") + "<span>" + esc(owner()) + "</span></span>"; }
  function load() {
    return F.api("items", {}, { get: true }).then(function (res) {
      data = { items: res.items, views: res.views, jobSheets: res.jobSheets };
    });
  }
  function loadItem(id) {
    return F.api("item", { id: id }, { get: true }).then(function (res) { current = res; return res; });
  }

  /* ---------- list / empty state ---------- */
  function col(key, label, val, extra) { return $.extend({ key: key, label: label, val: val }, extra || {}); }
  function text(k) { return function (r) { return r[k] || ""; }; }
  var COLUMNS = [
    col("name", "Name", text("name")),
    col("type", "Type", text("type"), { options: ["Goods", "Service"] }),
    col("description", "Description", text("description")),
    col("unit", "Unit", text("unit")),
    col("unit_price", "Unit Price", function (r) { return F.money(r.unit_price); }, { sortVal: function (r) { return Number(r.unit_price); } }),
    col("sku", "SKU", text("sku")),
    col("owner", "Product Owner", owner, { html: person }),
    col("created_at", "Created Time", function (r) { return F.fmtDate(r.created_at); }, { sortVal: text("created_at") }),
    col("created_by", "Created By", owner, { hidden: true, html: person }),
    col("modified_by", "Modified By", owner, { hidden: true, html: person }),
    col("modified_at", "Modified Time", function (r) { return F.fmtDate(r.modified_at); }, { hidden: true, sortVal: text("modified_at") }),
    col("qty_mode", "Quantity Calculation Mode", text("qty_mode"), { hidden: true }),
    col("duration", "Duration", function (r) { return r.type === "Service" ? F.duration(r.duration_min) : ""; }, { hidden: true, sortVal: function (r) { return Number(r.duration_min); } }),
    col("zbilling", "ZBilling Id", function () { return ""; }, { hidden: true })
  ];
  function colByLabel(label) { return COLUMNS.filter(function (c) { return c.label === label; })[0]; }

  function views() {
    var all = function () { return true; };
    var is = function (t) { return function (r) { return r.type === t; }; };
    var out = [
      { label: "All Services And Parts", test: all },
      { label: "All Parts", test: is("Goods") },
      { label: "All Services", test: is("Service") },
      { label: "Inactive Services And Parts", test: function () { return false; } },
      { label: "My Services And Parts", test: all },
      { label: "My Parts", test: is("Goods") },
      { label: "My Services", test: is("Service") }
    ];
    data.views.forEach(function (v) {
      var crit = JSON.parse(v.criteria || "[]");
      out.push({
        id: v.view_id, label: v.name, columns: JSON.parse(v.columns_json || "[]"),
        test: function (r) {
          return crit.every(function (c) {
            var cc = COLUMNS.filter(function (x) { return x.key === c.key; })[0];
            return !cc || F.match(cc.val(r), c.op, c.value);
          });
        }
      });
    });
    return out;
  }

  function createMenu($anchor) {
    F.menu($anchor, [
      { label: "Service", fn: function () { itemForm("create", "Service"); } },
      { label: "Parts", fn: function () { itemForm("create", "Goods"); } }
    ], { align: "right" });
  }

  function showList() {
    current = null;
    F.crumb(TITLE);
    document.title = TITLE + " - Zoho FSM";
    if (!data.items.length && !data.views.length) {
      listApi = null;
      $page.html('<div class="empty"><button type="button" class="link help_link">Help <i class="bi bi-question-circle"></i></button><div class="empty_box"><img src="../../../Assets/CataloguePricing/services-and-parts-empty.svg" alt=""><div class="empty_text"><h1>Services And Parts</h1><p>Define the various services your business offers and maintain an inventory of parts and materials required for field service jobs. The module also helps manage their pricing, SKUs, and provides insights into the popularity of specific services based on service history.</p><div class="empty_actions"><span class="split"><button type="button" class="btn green e_create">Create Service And Part</button><button type="button" class="btn green e_caret" aria-label="More create options"><i class="bi bi-caret-down-fill"></i></button></span><button type="button" class="btn e_import">Import Data</button></div></div></div></div>');
      $page.find(".e_create, .e_caret").on("click", function () { createMenu($(this).closest(".split")); });
      $page.find(".e_import").on("click", function () { location.hash = "#/import"; });
      $page.find(".help_link").on("click", F.help);
      return;
    }
    listApi = F.list($page, {
      key: "items", title: TITLE, id: "item_id", columns: COLUMNS, view: "All Services And Parts",
      rows: function () { return data.items; }, views: views,
      simple: ["name", "type", "sku"],
      filterFields: ["name", "type", "sku", "created_by", "created_at", "modified_by", "modified_at", "owner", "unit", "unit_price", "zbilling"],
      createHtml: '<span class="split"><button type="button" class="btn green l_create">Create</button><button type="button" class="btn green l_caret" aria-label="More create options"><i class="bi bi-caret-down-fill"></i></button></span><button type="button" class="icon_btn l_more" aria-label="More"><i class="bi bi-three-dots-vertical"></i></button>',
      bindCreate: function ($top) {
        $top.find(".l_create, .l_caret").on("click", function () { createMenu($(this).closest(".split")); });
        $top.find(".l_more").on("click", function () {
          F.menu($(this), [{ label: "Import Data", fn: function () { location.hash = "#/import"; } }], { align: "right" });
        });
      },
      open: function (r) { location.hash = "#/view/" + r.item_id; },
      remove: function (ids) {
        return F.api("item_delete", { ids: ids }).then(function () {
          return load().then(function () {
            F.toast(ids.length > 1 ? "Records deleted successfully." : "Record deleted successfully.");
            if (!data.items.length && !data.views.length) showList();
          });
        });
      },
      createView: customViewChooser,
      removeView: function (id) {
        F.api("view_delete", { view_id: id }).then(load).then(function () { F.toast("Custom view deleted successfully."); showList(); });
      }
    });
  }

  /* ---------- custom views ---------- */
  function customViewChooser() {
    var m = F.modal('<h3>Create Custom View</h3><p>Choose the below option to create the custom view</p>' +
      '<label class="f_check"><input type="radio" name="cv" value="scratch" checked> Create from Scratch</label>' +
      '<label class="f_check"><input type="radio" name="cv" value="clone"> Clone from Existing</label><div class="cv_from" hidden></div>', "Create");
    var from = "All Services And Parts";
    F.select(m.$el.find(".cv_from"), { options: views().map(function (v) { return v.label; }), value: from, search: true, onChange: function (v) { from = v; } });
    m.$el.on("change", "input[name=cv]", function () { m.$el.find(".cv_from").prop("hidden", this.value !== "clone"); });
    m.ok(function () {
      var clone = m.$el.find("input[name=cv]:checked").val() === "clone";
      m.close();
      customViewForm(clone ? views().filter(function (v) { return v.label === from; })[0] : null);
    });
  }

  function customViewForm(src) {
    var d = F.drawer("Create Custom View");
    var saved = src && src.id ? data.views.filter(function (v) { return v.view_id === src.id; })[0] : null;
    var crit = saved ? JSON.parse(saved.criteria) : [];
    if (src && !saved) {
      if (/Parts$/.test(src.label) && !/Services And Parts/.test(src.label)) crit = [{ key: "type", op: "is", value: "Goods" }];
      else if (/Services$/.test(src.label)) crit = [{ key: "type", op: "is", value: "Service" }];
    }
    if (!crit.length) crit = [{ key: "", op: "contains", value: "" }];
    var chosen = saved && JSON.parse(saved.columns_json).length ? JSON.parse(saved.columns_json) : ["name"];
    d.$body.html('<div class="row"><label>Name</label><div class="field"><input class="inp req cv_name" placeholder="Type here" maxlength="150"><div class="err" hidden></div></div></div>' +
      '<div class="sec_title">Criteria</div><div class="cv_crit"></div>' +
      '<div class="sec_title">Choose Columns <i class="bi bi-info-circle" title="Select the columns to be shown in this view"></i></div>' +
      '<div style="display:flex;gap:16px"><div class="box" style="flex:1"><b style="font-weight:500">Available Columns</b><div class="pop_search" style="margin-top:8px"><i class="bi bi-search"></i><input type="text" placeholder="Search"></div><div class="cv_avail" style="max-height:240px;overflow:auto"></div></div><div class="box" style="flex:1"><b style="font-weight:500">Selected Columns</b><div class="cv_sel" style="margin-top:8px;max-height:280px;overflow:auto"></div></div></div>');
    if (saved) d.$body.find(".cv_name").val(saved.name + " Copy");
    var fields = COLUMNS.map(function (c) { return c.label; });
    function drawCrit() {
      var $c = d.$body.find(".cv_crit").empty();
      crit.forEach(function (c, i) {
        var $r = $('<div style="display:flex;gap:8px;align-items:center;margin-bottom:10px"><span style="width:18px;color:var(--muted)"></span><div class="a"></div><div class="b"></div><div class="c" style="flex:1"></div><button type="button" class="icon_btn add" aria-label="Add criteria"><i class="bi bi-plus-lg"></i></button><button type="button" class="icon_btn del" aria-label="Remove criteria"><i class="bi bi-dash-lg"></i></button></div>');
        $r.children("span").text(i + 1);
        var cc = COLUMNS.filter(function (x) { return x.key === c.key; })[0];
        F.select($r.find(".a"), { options: fields, value: cc ? cc.label : null, placeholder: "Select a field", search: true, onChange: function (v) { c.key = colByLabel(v).key; drawCrit(); } }).$el.css("width", 230);
        if (c.key) {
          F.select($r.find(".b"), { options: F.OPERATORS, value: c.op, onChange: function (v) { c.op = v; drawCrit(); } }).$el.css("width", 160);
          if (c.op.indexOf("empty") < 0) $('<input class="inp" placeholder="Type here" style="width:100%;height:34px">').val(c.value).on("input", function () { c.value = this.value; }).appendTo($r.find(".c"));
        }
        $r.find(".add").on("click", function () { crit.splice(i + 1, 0, { key: "", op: "contains", value: "" }); drawCrit(); });
        $r.find(".del").prop("hidden", crit.length < 2).on("click", function () { crit.splice(i, 1); drawCrit(); });
        $c.append($r);
      });
    }
    function drawCols() {
      var term = (d.$body.find(".pop_search input").val() || "").toLowerCase();
      var $a = d.$body.find(".cv_avail").empty(), $s = d.$body.find(".cv_sel").empty();
      COLUMNS.forEach(function (c) {
        if (chosen.indexOf(c.key) >= 0 || c.label.toLowerCase().indexOf(term) < 0) return;
        $('<div class="pop_item"></div>').text(c.label).appendTo($a).on("click", function () { chosen.push(c.key); drawCols(); });
      });
      chosen.forEach(function (k) {
        var c = COLUMNS.filter(function (x) { return x.key === k; })[0];
        if (!c) return;
        var $i = $('<div class="pop_item"><span></span></div>');
        $i.find("span").text(c.label);
        if (k !== "name") $('<i class="del bi bi-x-lg" style="visibility:visible"></i>').appendTo($i).on("click", function () { chosen.splice(chosen.indexOf(k), 1); drawCols(); });
        $s.append($i);
      });
    }
    d.$body.find(".pop_search input").on("input", drawCols);
    drawCrit(); drawCols();
    d.$save.on("click", function () {
      var name = d.$body.find(".cv_name").val().trim(), $e = d.$body.find(".err").prop("hidden", true);
      if (!name) { $e.text("Name is mandatory").prop("hidden", false); return; }
      if (views().some(function (v) { return v.label.toLowerCase() === name.toLowerCase(); })) { $e.text("A view with this name already exists").prop("hidden", false); return; }
      var clean = crit.filter(function (c) { return c.key; });
      if (clean.some(function (c) { return c.op.indexOf("empty") < 0 && !String(c.value).trim(); })) { F.toast("Please enter a value for each criteria", true); return; }
      F.api("view_save", { name: name, criteria: clean, columns: chosen }).then(load).then(function () {
        d.close();
        F.toast("Custom view created successfully.");
        showList();
        listApi.setView(name);
      });
    });
  }

  /* ---------- create / edit / clone ---------- */
  function durationField($host, minutes) {
    $host.html('<div class="dur"><div class="part"><div class="h"></div><em>Hr</em></div><div class="part"><div class="m"></div><em>Min</em></div></div>');
    function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(String(i)); return a; }
    var h = F.select($host.find(".h"), { options: range(24), value: minutes ? String(Math.floor(minutes / 60)) : null, placeholder: " " });
    var m = F.select($host.find(".m"), { options: range(60), value: minutes ? String(minutes % 60) : null, placeholder: " " });
    return function () { return (Number(h.get()) || 0) * 60 + (Number(m.get()) || 0); };
  }

  function itemForm(mode, type, src) {
    var titles = { create: "Create Service And Part", edit: "Edit Service And Part", clone: "Clone Service And Part" };
    var d = F.drawer(titles[mode]);
    var v = src ? src.item : {};
    if (src) type = v.type;
    var vals = { name: v.name || "", description: v.description || "", unit: v.unit || "", qty_mode: v.qty_mode || "Manual", unit_price: src ? Number(v.unit_price) : 0, sku: v.sku || "", duration_min: Number(v.duration_min) || 0 };
    var tasks = src ? src.tasks.map(function (t) { return { name: t.name, description: t.description || "", duration_min: Number(t.duration_min) }; }) : [];
    var sheets = src ? src.jobSheets.map(function (j) { return { id: j.job_sheet_id, name: j.name }; }) : [];
    var getters = {};

    F.select(d.$extra, { options: ["Services", "Parts"], value: type === "Service" ? "Services" : "Parts", disabled: mode !== "create", onChange: function (t) {
      collect(); type = t === "Services" ? "Service" : "Goods"; draw();
    } });

    function collect() {
      var $b = d.$body;
      vals.name = $b.find(".f_name").val();
      vals.description = $b.find(".f_desc").val();
      vals.unit_price = $b.find(".f_price").val();
      vals.sku = $b.find(".f_sku").val();
      if (getters.unit) vals.unit = getters.unit.get();
      if (getters.mode) vals.qty_mode = getters.mode.get();
      if (getters.duration) vals.duration_min = getters.duration();
      tasks.forEach(function (t) { t.duration_min = t.get ? t.get() : t.duration_min; });
    }
    function row(label, cls, inner) {
      return '<div class="row"><label>' + label + '</label><div class="field"><div class="' + cls + '">' + (inner || "") + '</div><div class="err" hidden></div></div></div>';
    }
    function draw() {
      var service = type === "Service";
      var html = "";
      html += '<div class="sec_title">' + (service ? "Service" : "Part") + " Details</div>";
      html += row("Name", "w_name", '<input class="inp req f_name" maxlength="255">');
      html += row("Description", "w_desc", '<textarea class="inp f_desc"></textarea>');
      html += row("Unit", "w_unit");
      if (service) html += row("Quantity Calculation Mode", "w_mode");
      html += row("Unit Price", "w_price", '<input class="inp req f_price" inputmode="decimal">');
      html += row("SKU", "w_sku", '<input class="inp f_sku" maxlength="100">');
      if (service) {
        html += row("Duration", "w_dur");
        html += '<div class="sec_title">Service Tasks <i class="q bi bi-question-circle" title="Service Tasks are subtasks or steps that needs to be done by the field technician or crew in order to complete the service successfully."></i></div><div class="box tasks"></div>';
        html += '<div class="sec_title">Job Sheets <i class="q bi bi-question-circle" title="Job sheets are custom forms designed to capture data in the field."></i></div><div class="box sheets"></div>';
      }
      d.$body.html(html);
      var $b = d.$body;
      $b.find(".f_name").val(vals.name);
      $b.find(".f_desc").val(vals.description);
      $b.find(".f_price").val(vals.unit_price);
      $b.find(".f_sku").val(vals.sku);
      getters = {};
      getters.unit = F.select($b.find(".w_unit"), { options: F.UNITS, value: vals.unit || null, search: true });
      if (service) {
        getters.mode = F.select($b.find(".w_mode"), { options: ["-None-", "Manual", "Auto (Timesheet based)"], value: vals.qty_mode, required: true });
        getters.duration = durationField($b.find(".w_dur"), vals.duration_min);
        drawTasks(); drawSheets();
      }
    }
    function drawTasks() {
      var $t = d.$body.find(".tasks").empty();
      if (tasks.length) {
        var $tbl = $('<table class="task_tbl"><thead><tr><th>Service Task Name</th><th>Description</th><th>Duration</th><th></th></tr></thead><tbody></tbody></table>');
        tasks.forEach(function (t, i) {
          var $tr = $('<tr><td><input class="inp req tn" maxlength="255"></td><td><input class="inp td"></td><td class="tt"></td><td><button type="button" class="rm" aria-label="Remove line"><i class="bi bi-dash-circle"></i></button></td></tr>');
          $tr.find(".tn").val(t.name).toggleClass("bad", !!t.bad).on("input", function () { t.name = this.value; t.bad = false; $(this).removeClass("bad"); });
          $tr.find(".td").val(t.description).on("input", function () { t.description = this.value; });
          t.get = durationField($tr.find(".tt"), t.duration_min);
          $tr.find(".rm").on("click", function () { keep(); tasks.splice(i, 1); drawTasks(); });
          $tbl.find("tbody").append($tr);
        });
        $t.append($tbl);
      }
      $('<button type="button" class="link"><i class="bi bi-plus-lg"></i> New Line</button>').appendTo($t).on("click", function () {
        keep(); tasks.push({ name: "", description: "", duration_min: 0 }); drawTasks();
      });
    }
    function keep() { tasks.forEach(function (t) { if (t.get) t.duration_min = t.get(); }); }
    function drawSheets() {
      var $s = d.$body.find(".sheets").empty();
      sheets.forEach(function (s, i) {
        var $l = $('<div class="js_line"><div></div><button type="button" class="rm" aria-label="Remove job sheet"><i class="bi bi-dash-circle"></i></button></div>');
        F.select($l.children("div"), {
          options: function () { return data.jobSheets.map(function (j) { return j.name; }); },
          value: s.name || null, placeholder: "Select Job Sheet", search: true,
          foot: { label: "+ New", fn: function () { newJobSheet(function (j) { s.id = j.job_sheet_id; s.name = j.name; drawSheets(); }); } },
          onChange: function (n) { s.name = n; s.id = data.jobSheets.filter(function (j) { return j.name === n; })[0].job_sheet_id; }
        });
        $l.find(".rm").on("click", function () { sheets.splice(i, 1); drawSheets(); });
        $s.append($l);
      });
      $('<button type="button" class="link"><i class="bi bi-plus-lg"></i> New Line</button>').appendTo($s).on("click", function () {
        sheets.push({ id: null, name: "" }); drawSheets();
      });
    }
    draw();

    d.$save.on("click", function () {
      collect();
      var service = type === "Service", ok = true, $b = d.$body;
      $b.find(".err").prop("hidden", true);
      function bad(cls, msg) { $b.find(cls).next(".err").text(msg).prop("hidden", false); if (ok) $b.find(cls)[0].scrollIntoView({ block: "center" }); ok = false; }
      if (!vals.name.trim()) bad(".w_name", "Name is mandatory");
      if (service && !vals.qty_mode) bad(".w_mode", "Quantity Calculation Mode is mandatory");
      var price = String(vals.unit_price).trim();
      if (price === "") bad(".w_price", "Unit Price is mandatory");
      else if (isNaN(price) || Number(price) < 0) bad(".w_price", "Please enter a valid amount");
      if (service) {
        var emptyTask = false;
        tasks.forEach(function (t) { t.bad = !t.name.trim(); emptyTask = emptyTask || t.bad; });
        if (emptyTask) { keep(); drawTasks(); ok = false; }
      }
      if (!ok) return;
      var payload = { id: mode === "edit" ? v.item_id : 0, type: type, name: vals.name, description: vals.description, unit: vals.unit, qty_mode: vals.qty_mode, unit_price: price, sku: vals.sku, duration_min: vals.duration_min,
        tasks: tasks.map(function (t) { return { name: t.name, description: t.description, duration_min: t.duration_min }; }),
        job_sheets: sheets.filter(function (s) { return s.id; }).map(function (s) { return s.id; }) };
      d.$save.prop("disabled", true);
      F.api("item_save", payload).then(function (res) {
        d.close();
        var word = typeLabel(type);
        F.toast(word + (mode === "edit" ? " updated successfully." : " created successfully."));
        load().then(function () {
          if (location.hash === "#/view/" + res.id) route(); else { tab = "Timeline"; location.hash = "#/view/" + res.id; }
        });
      }, function () { d.$save.prop("disabled", false); });
    });
  }

  function newJobSheet(done) {
    var m = F.modal('<h3>New Job Sheet</h3><input class="inp req" placeholder="Job Sheet Name" maxlength="150">', "Save");
    m.$el.find("input").trigger("focus");
    m.ok(function () {
      var name = m.$el.find("input").val().trim();
      if (!name) { m.$el.find("input").addClass("bad"); return; }
      F.api("jobsheet_create", { name: name }).then(function (res) {
        data.jobSheets.push({ job_sheet_id: res.job_sheet_id, name: res.name });
        m.close();
        done(res);
      });
    });
  }

  /* ---------- detail page ---------- */
  function kv(icon, label, value) {
    return '<div class="kv"><div class="k"><i class="bi ' + icon + '"></i>' + label + '</div><div class="v">' + value + "</div></div>";
  }
  function card(title, inner) {
    return '<div class="card">' + (title ? "<h4>" + title + '<i class="bi bi-caret-down-fill"></i></h4>' : "") + '<div class="card_in">' + inner + "</div></div>";
  }
  function showDetail() {
    var it = current.item, service = it.type === "Service", u = F.user();
    F.crumb(TITLE, "#/");
    document.title = it.name + " - Zoho FSM";
    var who = function (when) { return '<span class="nm">' + esc(u.full_name) + "</span><small>on " + F.fmtDate(when) + "</small>"; };
    var left = "";
    if (service) left += card("Duration", kv("bi-clock", "Duration", F.duration(it.duration_min)) + (it.description ? kv("bi-text-left", "Description", esc(it.description)) : ""));
    var price = kv("bi-tag", "Unit Price", esc(F.money(it.unit_price)));
    if (service) price += kv("bi-calculator", "Quantity Calculation Mode", esc(it.qty_mode));
    if (it.unit) price += kv("bi-box", "Unit", esc(it.unit));
    if (it.sku) price += kv("bi-upc", "SKU", esc(it.sku));
    if (!service && it.description) price += kv("bi-text-left", "Description", esc(it.description));
    left += card("Pricing Information", price);
    left += card("Invoice Information", '<div class="unlinked">Record not linked yet</div>');
    left += card("", kv("bi-person", "Owner", '<span class="nm">' + esc(u.full_name) + "</span><small>" + esc(u.email) + "</small>") + kv("bi-person-plus", "Created By", who(it.created_at)) + kv("bi-person-gear", "Modified By", who(it.modified_at)));

    $page.html('<div class="det"><div class="det_head"><div style="min-width:0"><div class="det_name"></div><div class="det_chips"><span><i class="bi ' + (service ? "bi-tools" : "bi-box-seam") + '"></i>' + it.type + "</span><span>" + esc(F.money(it.unit_price)) + '</span><span><i class="bi bi-award"></i>' + esc(u.full_name) + '</span></div></div><span class="split"><button type="button" class="btn green d_edit">Edit</button><button type="button" class="btn green d_more" aria-label="More actions"><i class="bi bi-caret-down-fill"></i></button></span></div>' +
      '<div class="det_body"><div class="det_left">' + left + '</div><div class="det_right"><div class="tabs"></div><div class="tab_body"></div></div></div></div>');
    $page.find(".det_name").text(it.name);
    $page.find(".card h4").on("click", function () { $(this).parent().toggleClass("shut"); });
    $page.find(".d_edit").on("click", function () { itemForm("edit", it.type, current); });
    $page.find(".d_more").on("click", function () {
      F.menu($(this).parent(), [
        { label: "Change Owner", fn: changeOwner },
        { label: "Clone", fn: function () { itemForm("clone", it.type, current); } },
        { label: "Delete", fn: function () {
          F.confirm("Confirm Delete", "Are you sure to delete this record?", "Delete", function () {
            F.api("item_delete", { ids: [it.item_id] }).then(load).then(function () {
              F.toast(typeLabel(it.type) + " deleted successfully.");
              location.hash = "#/";
            });
          });
        } },
        { label: "Merge Service And Part", fn: function () { location.hash = "#/merge/" + it.item_id; } }
      ], { align: "right" });
    });
    drawTabs();
  }

  function changeOwner() {
    var val = owner();
    var m = F.modal('<h3><i class="bi bi-person-gear" style="color:var(--green);margin-right:8px"></i>Change Owner</h3><div class="co"></div>', "Change");
    var s = F.select(m.$el.find(".co"), { options: [val], value: val, required: true, search: true });
    m.ok(function () {
      if (!s.get()) { F.toast("Owner is mandatory", true); return; }
      m.close();
      F.toast(s.get() + " is already the owner of this record.");
    });
  }

  function refresh() {
    return loadItem(current.item.item_id).then(function () { drawTabs(); });
  }
  function drawTabs() {
    var service = current.item.type === "Service";
    var names = service ? ["Timeline", "Notes", "Attachments", overflowTab === "Job Sheets" ? "Service tasks" : (tab === "Service tasks" ? "Service tasks" : overflowTab)] : ["Timeline", "Notes", "Attachments", "Related list"];
    var rest = service ? ["Service tasks", "Job Sheets", "Related List"].filter(function (n) { return n !== names[3]; }) : [];
    if (names.indexOf(tab) < 0 && rest.indexOf(tab) < 0) tab = "Timeline";
    if (rest.indexOf(tab) >= 0) { names[3] = tab; rest = ["Service tasks", "Job Sheets", "Related List"].filter(function (n) { return n !== tab; }); }
    var $t = $page.find(".tabs").empty();
    names.forEach(function (n) {
      $('<button type="button" class="tab"></button>').text(n).toggleClass("on", n === tab).appendTo($t).on("click", function () { tab = n; drawTabs(); });
    });
    if (rest.length) {
      $('<button type="button" class="tab" aria-label="More tabs"><i class="bi bi-three-dots"></i></button>').appendTo($t).on("click", function () {
        F.menu($(this), rest.map(function (n) { return { label: n, fn: function () { tab = n; drawTabs(); } }; }));
      });
    }
    var $b = $page.find(".tab_body").empty().removeClass("tl");
    ({ "Timeline": timelineTab, "Notes": notesTab, "Attachments": attachmentsTab, "Service tasks": tasksTab, "Job Sheets": sheetsTab, "Related list": relatedTab, "Related List": relatedTab })[tab]($b);
  }

  var tlRange = "All Time";
  function timelineTab($b) {
    var service = current.item.type === "Service";
    $b.addClass("tl").html('<div class="tab_top"><p class="desc">All the actions and events related to this ' + typeLabel(current.item.type) + ' are recorded in a chronological order.</p><div class="right"><button type="button" class="dd g upd">Show all updates <i class="bi bi-caret-down-fill"></i></button><button type="button" class="dd rng"><span></span> <i class="bi bi-caret-down-fill"></i></button></div></div><div class="tl_list"></div>');
    function draw() {
      $b.find(".rng span").text(tlRange);
      var days = { "Last 7 days": 7, "Last 30 days": 30, "Last 4 months": 122, "Last 12 months": 365 }[tlRange];
      var events = current.timeline.filter(function (e) { return !days || Date.now() - F.parseDate(e.created_at) <= days * 864e5; });
      var $l = $b.find(".tl_list").empty(), last = null;
      if (!events.length) $l.append('<div class="none">No Records Found</div>');
      events.forEach(function (e) {
        var day = F.fmtDay(e.created_at);
        if (day !== last) {
          $('<div class="tl_day"></div>').text((day === F.fmtDay(nowString()) ? "Today - " : "") + day).appendTo($l);
          last = day;
        }
        var $r = $('<div class="tl_row"><i class="bi"></i><div><div class="m"></div><div class="w"></div></div></div>');
        $r.find("i").addClass(/created/.test(e.message) ? "bi-plus-lg" : "bi-pencil");
        $r.find(".m").text(e.message);
        $r.find(".w").text(F.fmtTime(e.created_at) + " . " + owner());
        $l.append($r);
      });
    }
    $b.find(".upd").on("click", function () {
      F.menu($(this), [{ label: "Show all updates", on: true, html: '<input type="radio" checked> Show all updates' }], { title: "Filter" });
    });
    $b.find(".rng").on("click", function () {
      F.menu($(this), ["All Time", "Last 7 days", "Last 30 days", "Last 4 months", "Last 12 months"].map(function (r) {
        return { label: r, on: r === tlRange, fn: function () { tlRange = r; draw(); } };
      }), { align: "right" });
    });
    draw();
  }
  function nowString() {
    var d = new Date();
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }

  function downloadLink(f) {
    return $('<a class="file_chip"><i class="bi bi-paperclip"></i><span></span></a>').attr("href", "services_and_parts.php?action=download&id=" + f.attachment_id).find("span").text(f.file_name).end();
  }
  function blank($b, title, text, label, fn) {
    $('<div class="blank"><div class="art"></div><h3></h3><p></p><button type="button" class="btn green"></button></div>')
      .find("h3").text(title).end().find("p").text(text).end().find("button").text(label).on("click", fn).end().appendTo($b);
  }

  function notesTab($b) {
    var id = current.item.item_id;
    if (!current.notes.length) {
      blank($b, "Notes", "Add additional information you want to include regarding the task at hand. Include attachments that provide context for understanding the specifics of the service request. Document decisions, changes, and communications ensuring everyone is on the same page.", "Add Notes", function () { noteModal(); });
      return;
    }
    var term = "", date = "All", users = "All";
    $b.html('<div class="note_tools"><button type="button" class="icon_btn s" aria-label="Search notes"><i class="bi bi-search"></i></button><input class="inp" placeholder="Search" hidden><button type="button" class="dd dt"><span>Date</span> <i class="bi bi-caret-down-fill"></i></button><button type="button" class="dd us"><span>Users</span> <i class="bi bi-caret-down-fill"></i></button><button type="button" class="btn green add">Add Note</button></div><div class="notes"></div>');
    function draw() {
      var days = { "Today": 1, "Last 7 days": 7, "Last 30 days": 30 }[date];
      var $l = $b.find(".notes").empty();
      var list = current.notes.filter(function (n) {
        if (term && (n.title + " " + n.body).toLowerCase().indexOf(term) < 0) return false;
        return !days || Date.now() - F.parseDate(n.created_at) <= days * 864e5;
      });
      if (!list.length) $l.append('<div class="none">No Records Found</div>');
      list.forEach(function (n) {
        var $n = $('<div class="note">' + F.avatar() + '<div class="body"><div class="t"></div><div class="b"></div><div class="note_files"></div><div class="meta"><span><i class="bi bi-person"></i>' + esc(owner()) + '</span><span><i class="bi bi-calendar3"></i>' + F.fmtDate(n.created_at) + '</span><span>Services And Parts</span></div></div><div class="acts"><button type="button" class="ed" aria-label="Edit note"><i class="bi bi-pencil"></i></button><button type="button" class="rmv" aria-label="Delete note"><i class="bi bi-trash"></i></button><button type="button" class="pin" aria-label="Pin note"><i class="bi bi-pin-angle"></i></button></div></div>');
        $n.toggleClass("pinned", n.pinned == 1);
        $n.find(".t").text(n.title).toggle(!!n.title);
        $n.find(".b").text(n.body);
        current.files.filter(function (f) { return f.note_id == n.note_id; }).forEach(function (f) { $n.find(".note_files").append(downloadLink(f)); });
        $n.find(".ed").on("click", function () { noteModal(n); });
        $n.find(".rmv").on("click", function () {
          F.confirm("Confirm Delete", "Are you sure to delete this note?", "Delete", function () {
            F.api("note_delete", { note_id: n.note_id }).then(function () { F.toast("Note deleted successfully."); refresh(); });
          });
        });
        $n.find(".pin").on("click", function () { F.api("note_pin", { note_id: n.note_id }).then(refresh); });
        $l.append($n);
      });
    }
    $b.find(".s").on("click", function () { $(this).hide(); $b.find(".note_tools .inp").prop("hidden", false).trigger("focus"); });
    $b.find(".note_tools .inp").on("input", function () { term = this.value.trim().toLowerCase(); draw(); });
    $b.find(".dt").on("click", function () {
      var $d = $(this);
      F.menu($d, ["All", "Today", "Last 7 days", "Last 30 days"].map(function (o) {
        return { label: o, on: o === date, fn: function () { date = o; $d.find("span").text(o === "All" ? "Date" : o); draw(); } };
      }));
    });
    $b.find(".us").on("click", function () {
      var $d = $(this);
      F.menu($d, ["All", owner()].map(function (o) {
        return { label: o, on: o === users, fn: function () { users = o; $d.find("span").text(o === "All" ? "Users" : o); draw(); } };
      }), { search: true });
    });
    $b.find(".add").on("click", function () { noteModal(); });
    draw();
  }

  function noteModal(note) {
    var files = [], recorder = null;
    var m = F.modal('<h3>' + (note ? "Edit Note" : "Add Note") + '</h3><div class="note_form"><input class="inp title" placeholder="Title" maxlength="255" hidden style="width:100%"><textarea placeholder="Add a note..."></textarea><button type="button" class="link add_title"><i class="bi bi-plus-lg"></i> Add Title</button><h5>Attachments</h5><div class="drop">Drag file here or <button type="button" class="link browse">browse</button> to upload<input type="file" multiple hidden></div><button type="button" class="rec"><i class="bi bi-mic"></i><span>Record</span></button><div class="pending_files"></div></div>', "Save", { wide: true });
    var $f = m.$el.find(".note_form");
    if (note) {
      $f.find("textarea").val(note.body);
      if (note.title) { $f.find(".title").val(note.title).prop("hidden", false); $f.find(".add_title").hide(); }
    }
    $f.find("textarea").trigger("focus");
    function drawFiles() {
      var $p = $f.find(".pending_files").empty();
      files.forEach(function (file, i) {
        var $c = $('<span class="file_chip"><i class="bi bi-paperclip"></i><span></span><button type="button" aria-label="Remove file"><i class="bi bi-x"></i></button></span>');
        $c.find("span").text(file.name);
        $c.find("button").on("click", function () { files.splice(i, 1); drawFiles(); });
        $p.append($c);
      });
    }
    function add(list) { files = files.concat(Array.prototype.slice.call(list)); drawFiles(); }
    function stopRec() { if (recorder && recorder.state !== "inactive") recorder.stop(); }
    $f.find(".add_title").on("click", function () { $(this).hide(); $f.find(".title").prop("hidden", false).trigger("focus"); });
    $f.find(".browse").on("click", function () { $f.find("input[type=file]")[0].click(); });
    $f.find("input[type=file]").on("change", function () { add(this.files); this.value = ""; });
    $f.find(".drop").on("dragover", function (e) { e.preventDefault(); $(this).addClass("over"); })
      .on("dragleave", function () { $(this).removeClass("over"); })
      .on("drop", function (e) { e.preventDefault(); $(this).removeClass("over"); add(e.originalEvent.dataTransfer.files); });
    $f.find(".rec").on("click", function () {
      var $r = $(this);
      if (recorder && recorder.state === "recording") { stopRec(); return; }
      if (!navigator.mediaDevices || !window.MediaRecorder) { F.toast("Recording is not supported in this browser", true); return; }
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        var chunks = [];
        recorder = new MediaRecorder(stream);
        recorder.ondataavailable = function (e) { chunks.push(e.data); };
        recorder.onstop = function () {
          stream.getTracks().forEach(function (t) { t.stop(); });
          files.push(new File(chunks, "Recording " + (files.length + 1) + ".webm", { type: "audio/webm" }));
          drawFiles();
          $r.removeClass("on").find("span").text("Record");
        };
        recorder.start();
        $r.addClass("on").find("span").text("Stop recording");
      }, function () { F.toast("Microphone access was not allowed", true); });
    });
    m.$el.find(".m_cancel").on("click", stopRec);
    m.ok(function () {
      if (recorder && recorder.state === "recording") { F.toast("Stop the recording before saving", true); return; }
      var body = $f.find("textarea").val().trim();
      if (!body && !files.length) { F.toast("Note cannot be empty", true); return; }
      F.api("note_save", { id: current.item.item_id, note_id: note ? note.note_id : 0, title: $f.find(".title").val(), body: body }, { files: files }).then(function () {
        m.close();
        F.toast(note ? "Note updated successfully." : "Note created successfully.");
        refresh();
      });
    });
  }

  function upload(list) {
    if (!list.length) return;
    F.api("file_upload", { id: current.item.item_id }, { files: Array.prototype.slice.call(list) }).then(function () {
      F.toast("Attachment added successfully.");
      refresh();
    });
  }
  function pickFiles() {
    $('<input type="file" multiple>').on("change", function () { upload(this.files); }).trigger("click");
  }
  function attachmentsTab($b) {
    if (!current.files.length) {
      blank($b, "Attachments", "View, upload, and manage all attachments related to this record in one place. Collaborate by adding notes and reviewing all attached files directly within this Record.", "Add Attachment", pickFiles);
      return;
    }
    $b.html('<div class="tab_top"><div class="right"><button type="button" class="btn green add">Add Attachment</button></div></div><table class="tab_tbl"><thead><tr><th>File Name</th><th>Size</th><th>Attached On</th><th></th></tr></thead><tbody></tbody></table>');
    current.files.forEach(function (f) {
      var $tr = $('<tr><td></td><td></td><td></td><td><div class="acts"><button type="button" aria-label="Delete file"><i class="bi bi-trash"></i></button></div></td></tr>');
      $tr.children().eq(0).append(downloadLink(f));
      $tr.children().eq(1).text(f.size < 1024 ? f.size + " B" : f.size < 1048576 ? (f.size / 1024).toFixed(1) + " KB" : (f.size / 1048576).toFixed(1) + " MB");
      $tr.children().eq(2).text(F.fmtDate(f.created_at));
      $tr.find(".acts button").on("click", function () {
        F.confirm("Confirm Delete", "Are you sure to delete this attachment?", "Delete", function () {
          F.api("file_delete", { attachment_id: f.attachment_id }).then(function () { F.toast("Attachment deleted successfully."); refresh(); });
        });
      });
      $b.find("tbody").append($tr);
    });
    $b.find(".add").on("click", pickFiles);
  }

  function tasksTab($b) {
    $b.html('<div class="tab_top"><p>Service Tasks are subtasks or steps that needs to be done by the field technician or crew in order to complete the service successfully.</p><div class="right"><button type="button" class="btn green add"><i class="bi bi-plus-lg"></i> Add Service Task</button></div></div>');
    if (!current.tasks.length) $b.append('<div class="none">No Records Found</div>');
    else {
      var $t = $('<table class="tab_tbl"><thead><tr><th>Service Task Name</th><th>Description</th><th>Duration</th></tr></thead><tbody></tbody></table>');
      current.tasks.forEach(function (t) {
        var $tr = $("<tr><td></td><td></td><td></td></tr>");
        $tr.children().eq(0).text(t.name);
        $tr.children().eq(1).text(t.description || "");
        $tr.children().eq(2).text(F.duration(t.duration_min));
        $t.find("tbody").append($tr);
      });
      $b.append($t);
    }
    $b.find(".add").on("click", function () {
      var m = F.modal('<h3>Add Service Task</h3><div class="f_field"><label>Service Task Name</label><input class="inp req n" maxlength="255"></div><div class="f_field"><label>Description</label><textarea class="inp d"></textarea></div><div class="f_field"><label>Duration</label><div class="t"></div></div>', "Save", { wide: true });
      var get = durationField(m.$el.find(".t"), 0);
      m.$el.find(".dur").css("width", "100%");
      m.$el.find(".n").trigger("focus");
      m.ok(function () {
        var name = m.$el.find(".n").val().trim();
        if (!name) { m.$el.find(".n").addClass("bad"); return; }
        F.api("task_add", { id: current.item.item_id, name: name, description: m.$el.find(".d").val(), duration_min: get() }).then(function () {
          m.close(); F.toast("Service Task added successfully."); refresh();
        });
      });
    });
  }

  function sheetsTab($b) {
    $b.html('<div class="tab_top"><p>Job sheets are custom forms designed to capture data in the field. By associating a job sheet with a service, an instance of the job sheet will be automatically linked to the appointment when the service is added to it.</p><div class="right"><button type="button" class="btn green add"><i class="bi bi-plus-lg"></i> Associate Job Sheet</button></div></div>');
    if (!current.jobSheets.length) $b.append('<div class="none">No Records Found</div>');
    else {
      var $t = $('<table class="tab_tbl"><thead><tr><th>Job Sheet Name</th><th></th></tr></thead><tbody></tbody></table>');
      current.jobSheets.forEach(function (j) {
        var $tr = $('<tr><td></td><td><div class="acts"><button type="button" aria-label="Dissociate job sheet"><i class="bi bi-x-lg"></i></button></div></td></tr>');
        $tr.children().eq(0).text(j.name);
        $tr.find("button").on("click", function () {
          F.api("jobsheet_unlink", { id: current.item.item_id, job_sheet_id: j.job_sheet_id }).then(function () { F.toast("Job sheet dissociated."); refresh(); });
        });
        $t.find("tbody").append($tr);
      });
      $b.append($t);
    }
    $b.find(".add").on("click", function () {
      function link(id) {
        F.api("jobsheet_link", { id: current.item.item_id, job_sheet_id: id }).then(function () { F.toast("Job sheet associated successfully."); refresh(); });
      }
      var linked = current.jobSheets.map(function (j) { return String(j.job_sheet_id); });
      F.menu($(this), data.jobSheets.filter(function (j) { return linked.indexOf(String(j.job_sheet_id)) < 0; }).map(function (j) {
        return { label: j.name, fn: function () { link(j.job_sheet_id); } };
      }), { search: true, align: "right", width: 250, foot: { label: "+ New", fn: function () { newJobSheet(function (j) { link(j.job_sheet_id); }); } } });
    });
  }

  function relatedTab($b) {
    var groups = current.item.type === "Service"
      ? [["Work Orders"], ["Estimates"], ["Tasks", "Create"], ["Reminders", "Create"]]
      : [["Assets"], ["Work Orders"], ["Estimates"], ["Tasks", "Create"]];
    groups.forEach(function (g) {
      var $r = $('<div class="rel"><div class="rel_head"><span></span></div><div class="none">No Records Found</div></div>');
      $r.find("span").text(g[0]);
      $b.append($r);
    });
  }

  /* ---------- merge ---------- */
  function showMerge() {
    var master = current.item, chosen = [], checked = {};
    F.crumb(TITLE, "#/");
    var fields = [["name", "Name"], ["type", "Type"], ["description", "Description"], ["unit", "Unit"], ["unit_price", "Unit Price"], ["sku", "SKU"], ["owner", "Product Owner"], ["created_at", "Created Time"]];
    function show(r, k) {
      if (k === "owner") return owner();
      if (k === "unit_price") return F.money(r.unit_price);
      if (k === "created_at") return F.fmtDate(r.created_at);
      return r[k] || "";
    }
    function head(extra) { return "<thead><tr>" + (extra || "") + fields.map(function (f) { return "<th>" + f[1] + "</th>"; }).join("") + "</tr></thead>"; }
    function cells(r) { return fields.map(function (f) { return "<td>" + esc(show(r, f[0])) + "</td>"; }).join(""); }
    $page.html('<div class="full"><div class="full_head"><h2>Merge Service And Part</h2><div class="right"><button type="button" class="link help_link">Help <i class="bi bi-question-circle"></i></button></div></div><div class="full_body"></div><div class="full_foot"><button type="button" class="btn cancel">Cancel</button><button type="button" class="btn green next">Next</button></div></div>');
    var $b = $page.find(".full_body"), step = 1, pick = {};
    function step1() {
      step = 1;
      $page.find(".next").text("Next");
      $b.html('<h3>Master Record</h3><div class="mtbl_wrap"><table class="mtbl">' + head() + "<tbody><tr>" + cells(master) + '</tr></tbody></table></div><h3>Records to be merged</h3><p class="lead">The duplicate records matching your criteria are listed below. Choose the records (up to five) that you want to merge with the master record. The addresses, notes, and other related lists of the chosen records will be transferred to the master record. The master record will retain the Created By value.</p><div class="add_rec"><span>Add Record</span><span class="search_box"><input class="inp" placeholder="Search By Name"><i class="bi bi-search"></i></span></div><div class="mtbl_wrap"><table class="mtbl rows">' + head('<th class="c"></th>') + "<tbody></tbody></table></div>");
      var $in = $b.find(".search_box .inp");
      function search() {
        var term = $in.val().trim().toLowerCase();
        if (!term) { F.closeMenu(); return; }
        var ids = chosen.map(function (c) { return c.item_id; });
        var found = data.items.filter(function (r) {
          return r.type === master.type && r.item_id != master.item_id && ids.indexOf(r.item_id) < 0 && r.name.toLowerCase().indexOf(term) >= 0;
        });
        F.menu($in, found.map(function (r) {
          return { label: r.name, fn: function () {
            if (chosen.length >= 5) { F.toast("You can merge up to five records", true); return; }
            chosen.push(r); checked[r.item_id] = true; $in.val(""); rowsDraw();
          } };
        }), { width: "anchor", empty: 'No results found for "' + $in.val().trim() + '"' });
        $in.trigger("focus");
      }
      $in.on("input", search);
      rowsDraw();
    }
    function rowsDraw() {
      var $tb = $b.find(".rows tbody").empty();
      if (!chosen.length) { $tb.append('<tr><td class="none" colspan="' + (fields.length + 1) + '">No Records Found</td></tr>'); return; }
      chosen.forEach(function (r) {
        var $tr = $('<tr><td class="c"><input type="checkbox"></td>' + cells(r) + "</tr>");
        $tr.find("input").prop("checked", !!checked[r.item_id]).on("change", function () { checked[r.item_id] = this.checked; });
        $tb.append($tr);
      });
    }
    function step2(records) {
      step = 2;
      pick = {};
      $page.find(".next").text("Merge");
      var all = [master].concat(records);
      var html = '<h3>Choose the values to keep</h3><p class="lead">Select the value of each field that the master record should have after the merge. The other records will be removed.</p><div class="mtbl_wrap"><table class="mtbl"><thead><tr><th>Field</th>' + all.map(function (r, i) { return "<th>" + (i ? "Record " + i : "Master Record") + "</th>"; }).join("") + "</tr></thead><tbody>";
      fields.filter(function (f) { return ["name", "description", "unit", "unit_price", "sku"].indexOf(f[0]) >= 0; }).forEach(function (f) {
        pick[f[0]] = master.item_id;
        html += "<tr><td>" + f[1] + "</td>" + all.map(function (r, i) {
          return '<td><label><input type="radio" name="' + f[0] + '" value="' + r.item_id + '"' + (i ? "" : " checked") + "> " + esc(show(r, f[0]) || "-") + "</label></td>";
        }).join("") + "</tr>";
      });
      $b.html(html + "</tbody></table></div>");
      $b.find("input[type=radio]").on("change", function () { pick[this.name] = this.value; });
    }
    step1();
    $page.find(".help_link").on("click", F.help);
    $page.find(".cancel").on("click", function () {
      if (step === 2) { step1(); return; }
      location.hash = "#/view/" + master.item_id;
    });
    $page.find(".next").on("click", function () {
      var records = chosen.filter(function (r) { return checked[r.item_id]; });
      if (!records.length) { F.toast("Choose at least one record to merge", true); return; }
      if (step === 1) { step2(records); return; }
      F.api("item_merge", { master: master.item_id, ids: records.map(function (r) { return r.item_id; }), values: pick }).then(load).then(function () {
        F.toast("Records merged successfully.");
        location.hash = "#/view/" + master.item_id;
      });
    });
  }

  /* ---------- import ---------- */
  function parseCsv(txt) {
    var rows = [], row = [], cell = "", q = false;
    txt = txt.replace(/^﻿/, "");
    for (var i = 0; i < txt.length; i++) {
      var c = txt[i];
      if (q) {
        if (c === '"' && txt[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && txt[i + 1] === "\n") i++;
        row.push(cell); cell = ""; rows.push(row); row = [];
      } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return x.trim() !== ""; }); });
  }

  function showImport() {
    current = null;
    F.crumb(TITLE, "#/");
    var file = null, rows = null, step = 1, map = {};
    var FIELDS = [["name", "Name", true], ["type", "Type", true], ["description", "Description"], ["unit", "Unit"], ["unit_price", "Unit Price"], ["sku", "SKU"]];
    $page.html('<div class="full"><div class="full_head"><h2>Import Data</h2><div class="right"><button type="button" class="btn cancel">Cancel</button><button type="button" class="btn green next" disabled>Next</button></div></div><div class="full_body"><div class="steps"><span data-s="1"><b>1</b>Upload your file</span><i class="bi bi-chevron-right"></i><span data-s="2"><b>2</b>Map Your Data</span><i class="bi bi-chevron-right"></i><span data-s="3"><b>3</b>Completed</span></div><div class="imp_body"></div></div></div>');
    var $b = $page.find(".imp_body");
    function mark() {
      $page.find(".steps span").removeClass("on").filter('[data-s="' + step + '"]').addClass("on");
      $page.find(".next").text(step === 2 ? "Import" : "Next").toggle(step < 3).prop("disabled", step === 1 && !rows);
      $page.find(".cancel").toggle(step < 3);
    }
    function take(f) {
      if (!f) return;
      if (!/\.csv$/i.test(f.name)) { F.toast("Only .csv files are supported", true); return; }
      if (f.size > 5 * 1024 * 1024) { F.toast("File size should not exceed 5MB", true); return; }
      f.text().then(function (t) {
        var parsed = parseCsv(t);
        if (parsed.length < 2) { F.toast("The file has no records to import", true); return; }
        file = f; rows = parsed;
        upload1();
      });
    }
    function upload1() {
      step = 1;
      $b.html('<div class="imp"><div class="imp_cards"><div class="imp_card main_card"><h4>Services And Parts</h4><p>Upload the file you wish to import as Services And Parts</p><button type="button" class="btn green choose">Choose File</button><input type="file" accept=".csv" hidden><small></small></div></div><div class="imp_info"><h4>Import Data</h4>Import your Services And Parts from a file into Zoho FSM.<h4>File Format Supported</h4>.csv<h4>File Size Limit</h4>5MB. Import upto 50000 records in a single import.<h4>Sample File</h4><button type="button" class="link sample">Download sample file</button><h4>Import Tips</h4><b style="font-weight:500">Mandatory Fields</b><ul><li>Import cannot be done without mapping the mandatory field.</li><li>The records will be skipped during import if the mandatory fields are blank in the import file.</li></ul></div></div>');
      $b.find(".main_card small").text(file ? file.name + " (" + (rows.length - 1) + " records)" : "Drag and drop your file here");
      $b.find(".choose").on("click", function () { $b.find("input[type=file]")[0].click(); });
      $b.find("input[type=file]").on("change", function () { take(this.files[0]); });
      $b.find(".main_card").on("dragover", function (e) { e.preventDefault(); $(this).addClass("over"); })
        .on("dragleave", function () { $(this).removeClass("over"); })
        .on("drop", function (e) { e.preventDefault(); $(this).removeClass("over"); take(e.originalEvent.dataTransfer.files[0]); });
      $b.find(".sample").on("click", function () {
        var csv = "Name,Type,Description,Unit,Unit Price,SKU\n";
        var a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
        a.download = "services_and_parts_sample.csv";
        a.click();
        URL.revokeObjectURL(a.href);
      });
      mark();
    }
    function mapStep() {
      step = 2;
      var headers = rows[0].map(function (h) { return h.trim(); });
      $b.html('<table class="map_tbl"><thead><tr><th>Field in Services And Parts</th><th>Column in your file</th></tr></thead><tbody></tbody></table>');
      FIELDS.forEach(function (f) {
        var auto = headers.filter(function (h) { return h.toLowerCase() === f[1].toLowerCase(); })[0] || null;
        if (!(f[0] in map)) map[f[0]] = auto;
        var $tr = $("<tr><td>" + f[1] + (f[2] ? ' <span class="star">*</span>' : "") + "</td><td></td></tr>");
        F.select($tr.children().eq(1), { options: ["-None-"].concat(headers.filter(function (h) { return h; })), value: map[f[0]], search: true, required: !!f[2], onChange: function (v) { map[f[0]] = v; } });
        $b.find("tbody").append($tr);
      });
      mark();
    }
    function run() {
      var missing = FIELDS.filter(function (f) { return f[2] && !map[f[0]]; });
      if (missing.length) { F.toast("Map the mandatory field: " + missing[0][1], true); return; }
      var headers = rows[0].map(function (h) { return h.trim(); });
      var payload = rows.slice(1).map(function (r) {
        var o = {};
        FIELDS.forEach(function (f) { o[f[0]] = map[f[0]] ? (r[headers.indexOf(map[f[0]])] || "").trim() : ""; });
        return o;
      });
      F.api("item_import", { rows: payload }).then(function (res) {
        load().then(function () {
          step = 3;
          $b.html('<div class="done_box"><i class="bi bi-check-circle-fill"></i><h3>Import completed</h3><p></p><button type="button" class="btn green go">View Services And Parts</button></div>');
          $b.find("p").text(res.added + " record(s) imported, " + res.skipped + " skipped.");
          $b.find(".go").on("click", function () { location.hash = "#/"; });
          mark();
        });
      });
    }
    upload1();
    $page.find(".next").on("click", function () { if (step === 1) mapStep(); else run(); });
    $page.find(".cancel").on("click", function () {
      F.confirm("Exit Data Import?", "Uploaded files will be permanently deleted and data import will be discarded. Do you want to exit?", "Yes, Exit", function () { location.hash = "#/"; });
    });
  }

  /* ---------- routing ---------- */
  function route() {
    F.closeMenu();
    $(".drawer_wrap, .modal_wrap").remove();
    var m = /^#\/(view|merge)\/(\d+)$/.exec(location.hash);
    if (m) {
      loadItem(m[2]).then(function () { if (m[1] === "merge") showMerge(); else showDetail(); }, function () { location.hash = "#/"; });
    } else if (location.hash === "#/import") showImport();
    else showList();
  }

  F.init(TITLE, function () {
    load().then(function () {
      $(window).on("hashchange", route);
      route();
      F.createItem = function (type) { itemForm("create", type); };
      var pending = sessionStorage.getItem("fsm_create");
      if (pending) { sessionStorage.removeItem("fsm_create"); itemForm("create", pending); }
    });
  });
})(jQuery);

});
