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

// option lists of the Setup pages, same entries and order as Zoho FSM
window.SETTINGS_DATA = (function () {
  "use strict";

  var COUNTRIES = "Afghanistan|Aland Islands|Albania|Algeria|American Samoa|Andorra|Angola|Anguilla|Antarctica|Antigua and Barbuda|Argentina|Armenia|Aruba|Ashmore and Cartier Islands|Australia|Austria|Azerbaijan|Bahamas|Bahrain|Bangladesh|Barbados|Belarus|Belgium|Belize|Benin|Bermuda|Bhutan|Bolivia|Bosnia|Bosnia and Herzegovina|Botswana|Bouvet Island|Brazil|British Indian Ocean Territory|British Virgin Islands|Brunei|Bulgaria|Burkina Faso|Burundi|Cambodia|Cameroon|Canada|Cape Verde|Cayman Islands|Central African Republic|Chad|Chile|China|Christmas Island|Clipperton Island|Cocos Islands|Colombia|Comoros|Congo|Cook Islands|Coral Sea Islands|Costa Rica|Croatia|Cuba|Curacao|Cyprus|Czech Republic|DR Congo|Denmark|Djibouti|Dominica|Dominican Republic|Ecuador|Egypt|El Salvador|Equatorial Guinea|Eritrea|Estonia|Ethiopia|Falkland Islands|Faroe Islands|Fiji|Finland|France|French Guiana|French Polynesia|French Southern Territories|Gabon|Gambia|Georgia|Germany|Ghana|Gibraltar|Greece|Greenland|Grenada|Guadeloupe|Guam|Guatemala|Guernsey|Guinea|Guinea-Bissau|Guyana|Haiti|Heard Island and McDonald Islands|High Seas|Honduras|Hong Kong|Hungary|Iceland|India|Indonesia|Iran|Iraq|Ireland|Isle of Man|Israel|Italy|Côte d'Ivoire|Jamaica|Japan|Jersey|Jordan|Kazakhstan|Kenya|Kiribati|Kosova Republic|Kuwait|Kyrgyzstan|Laos|Latvia|Lebanon|Lesotho|Liberia|Libya|Liechtenstein|Lithuania|Luxembourg|Macau|Macedonia|Madagascar|Malawi|Malaysia|Maldives|Mali|Malta|Marshall Islands|Martinique|Mauritania|Mauritius|Mayotte|Mexico|Micronesia|Moldova|Monaco|Mongolia|Montenegro|Montserrat|Morocco|Mozambique|Myanmar|Namibia|Nauru|Nepal|Netherlands|Netherlands Antilles|New Caledonia|New Zealand|Nicaragua|Niger|Nigeria|Niue|Norfolk Island|North Korea|Northern Mariana Islands|Norway|Oman|Pakistan|Palau|Palestine|Panama|Papua New Guinea|Paraguay|Peru|Philippines|Pitcairn|Poland|Portugal|Puerto Rico|Qatar|Reunion|Romania|Russia|Rwanda|Saint Barthelemy|Saint Kitts and Nevis|Saint Lucia|Saint Martin|Saint Pierre and Miquelon|Saint Vincent and the Grenadines|Samoa|San Marino|Sao Tome and Principe|Saudi Arabia|Senegal|Serbia|Serbia and Montenegro|Seychelles|Sierra Leone|Singapore|Sint Maarten|Slovakia|Slovenia|Solomon Islands|Somalia|Somaliland|South Africa|South Georgia and the South Sandwich Islands|South Korea|South Sudan|Spain|Sri Lanka|Sudan|Suriname|Svalbard and Jan Mayen|Swaziland|Sweden|Switzerland|Syria|Taiwan|Tajikistan|Tanzania|Thailand|Timor Leste|Togo|Tokelau|Tonga|Trinidad and Tobago|Tunisia|Turkey|Turkmenistan|Turks and Caicos Islands|Tuvalu|U.A.E|U.S.A|Uganda|Ukraine|United Arab Emirates|United Kingdom|United States Minor Outlying Islands|Uruguay|Uzbekistan|Vanuatu|Vatican City|Venezuela|Vietnam|Virgin Islands, British|Virgin Islands, U.S.|Wallis and Futuna|Western Sahara|Yemen|Zambia|Zimbabwe".split("|");

  // offset;display name;zone id
  var TZ = "-12:00;GMT-12:00;Etc/GMT+12|-11:00;GMT-11:00;Etc/GMT+11|-11:00;West Samoa Time;MIT|-11:00;West Samoa Time;Pacific/Apia|-11:00;Samoa Standard Time;Pacific/Midway|-11:00;Niue Time;Pacific/Niue|-11:00;Samoa Standard Time;Pacific/Pago_Pago|-11:00;Samoa Standard Time;Pacific/Samoa|-11:00;Samoa Standard Time;US/Samoa|-10:00;Hawaii-Aleutian Daylight Time;America/Adak|-10:00;Hawaii-Aleutian Daylight Time;America/Atka|-10:00;GMT-10:00;Etc/GMT+10|-10:00;Hawaii Standard Time;HST|-10:00;Tokelau Time;Pacific/Fakaofo|-10:00;Hawaii Standard Time;Pacific/Honolulu|-10:00;Hawaii Standard Time;Pacific/Johnston|-10:00;Cook Is. Time;Pacific/Rarotonga|-10:00;Tahiti Time;Pacific/Tahiti|-10:00;Hawaii Standard Time;SystemV/HST10|-10:00;Hawaii-Aleutian Daylight Time;US/Aleutian|-10:00;Hawaii Standard Time;US/Hawaii|-9:30;Marquesas Time;Pacific/Marquesas|-9:00;Alaska Daylight Time;AST|-9:00;Alaska Daylight Time;America/Anchorage|-9:00;Alaska Daylight Time;America/Juneau|-9:00;Alaska Daylight Time;America/Nome|-9:00;Alaska Daylight Time;America/Yakutat|-9:00;GMT-09:00;Etc/GMT+9|-9:00;Gambier Time;Pacific/Gambier|-9:00;Alaska Standard Time;SystemV/YST9|-9:00;Alaska Daylight Time;SystemV/YST9YDT|-9:00;Alaska Daylight Time;US/Alaska|-8:00;Pacific Daylight Time;America/Dawson|-8:00;Pacific Daylight Time;America/Ensenada|-8:00;Pacific Daylight Time;America/Los_Angeles|-8:00;Pacific Daylight Time;America/Tijuana|-8:00;Pacific Daylight Time;America/Vancouver|-8:00;Pacific Daylight Time;America/Whitehorse|-8:00;Pacific Daylight Time;Canada/Pacific|-8:00;Pacific Daylight Time;Canada/Yukon|-8:00;GMT-08:00;Etc/GMT+8|-8:00;Pacific Daylight Time;Mexico/BajaNorte|-8:00;Pacific Daylight Time;PST|-8:00;Pacific Daylight Time;PST8PDT|-8:00;Pitcairn Standard Time;Pacific/Pitcairn|-8:00;Pacific Standard Time;SystemV/PST8|-8:00;Pacific Daylight Time;SystemV/PST8PDT|-8:00;Pacific Daylight Time;US/Pacific|-8:00;Pacific Daylight Time;US/Pacific-New|-7:00;Mountain Daylight Time;America/Boise|-7:00;Mountain Daylight Time;America/Cambridge_Bay|-7:00;Mountain Daylight Time;America/Chihuahua|-7:00;Mountain Standard Time;America/Dawson_Creek|-7:00;Mountain Daylight Time;America/Denver|-7:00;Mountain Daylight Time;America/Edmonton|-7:00;Mountain Standard Time;America/Hermosillo|-7:00;Mountain Daylight Time;America/Inuvik|-7:00;Mountain Daylight Time;America/Mazatlan|-7:00;Mountain Standard Time;America/Phoenix|-7:00;Mountain Daylight Time;America/Shiprock|-7:00;Mountain Daylight Time;America/Yellowknife|-7:00;Mountain Daylight Time;Canada/Mountain|-7:00;GMT-07:00;Etc/GMT+7|-7:00;Mountain Standard Time;MST|-7:00;Mountain Daylight Time;MST7MDT|-7:00;Mountain Daylight Time;Mexico/BajaSur|-7:00;Mountain Daylight Time;Navajo|-7:00;Mountain Standard Time;PNT|-7:00;Mountain Standard Time;SystemV/MST7|-7:00;Mountain Daylight Time;SystemV/MST7MDT|-7:00;Mountain Standard Time;US/Arizona|-7:00;Mountain Daylight Time;US/Mountain|-6:00;Central Standard Time;America/Belize|-6:00;Central Daylight Time;America/Cancun|-6:00;Central Daylight Time;America/Chicago|-6:00;Central Standard Time;America/Costa_Rica|-6:00;Central Standard Time;America/El_Salvador|-6:00;Central Standard Time;America/Guatemala|-6:00;Central Daylight Time;America/Indiana/Knox|-6:00;Central Daylight Time;America/Indiana/Petersburg|-6:00;Central Daylight Time;America/Indiana/Vincennes|-6:00;Eastern Daylight Time;America/Knox_IN|-6:00;Central Standard Time;America/Managua|-6:00;Central Daylight Time;America/Menominee|-6:00;Central Daylight Time;America/Merida|-6:00;Central Daylight Time;America/Mexico_City|-6:00;Central Daylight Time;America/Monterrey|-6:00;Central Daylight Time;America/North_Dakota/Center|-6:00;Central Daylight Time;America/North_Dakota/New_Salem|-6:00;Central Daylight Time;America/Rainy_River|-6:00;Central Daylight Time;America/Rankin_Inlet|-6:00;Central Standard Time;America/Regina|-6:00;Central Standard Time;America/Swift_Current|-6:00;Central Standard Time;America/Tegucigalpa|-6:00;Central Daylight Time;America/Winnipeg|-6:00;Central Daylight Time;CST|-6:00;Central Daylight Time;CST6CDT|-6:00;Central Daylight Time;Canada/Central|-6:00;Central Standard Time;Canada/East-Saskatchewan|-6:00;Central Standard Time;Canada/Saskatchewan|-6:00;Easter Is. Time;Chile/EasterIsland|-6:00;GMT-06:00;Etc/GMT+6|-6:00;Central Daylight Time;Mexico/General|-6:00;Easter Is. Time;Pacific/Easter|-6:00;Galapagos Time;Pacific/Galapagos|-6:00;Central Standard Time;SystemV/CST6|-6:00;Central Daylight Time;SystemV/CST6CDT|-6:00;Central Daylight Time;US/Central|-6:00;Eastern Daylight Time;US/Indiana-Starke|-5:00;Eastern Standard Time;America/Atikokan|-5:00;Colombia Time;America/Bogota|-5:00;Eastern Standard Time;America/Cayman|-5:00;Eastern Standard Time;America/Coral_Harbour|-5:00;Eastern Daylight Time;America/Detroit|-5:00;Acre Time;America/Eirunepe|-5:00;Eastern Daylight Time;America/Fort_Wayne|-5:00;Eastern Daylight Time;America/Grand_Turk|-5:00;Ecuador Time;America/Guayaquil|-5:00;Central Daylight Time;America/Havana|-5:00;Eastern Daylight Time;America/Indiana/Indianapolis|-5:00;Eastern Daylight Time;America/Indiana/Marengo|-5:00;Eastern Daylight Time;America/Indiana/Vevay|-5:00;Eastern Daylight Time;America/Indianapolis|-5:00;Eastern Daylight Time;America/Iqaluit|-5:00;Eastern Standard Time;America/Jamaica|-5:00;Eastern Daylight Time;America/Kentucky/Louisville|-5:00;Eastern Daylight Time;America/Kentucky/Monticello|-5:00;Peru Time;America/Lima|-5:00;Eastern Daylight Time;America/Louisville|-5:00;Eastern Daylight Time;America/Montreal|-5:00;Eastern Daylight Time;America/Nassau|-5:00;Eastern Daylight Time;America/New_York|-5:00;Eastern Daylight Time;America/Nipigon|-5:00;Eastern Standard Time;America/Panama|-5:00;Eastern Daylight Time;America/Pangnirtung|-5:00;Eastern Daylight Time;America/Port-au-Prince|-5:00;Acre Time;America/Porto_Acre|-5:00;Acre Time;America/Rio_Branco|-5:00;Eastern Daylight Time;America/Thunder_Bay|-5:00;Eastern Daylight Time;America/Toronto|-5:00;Acre Time;Brazil/Acre|-5:00;Eastern Daylight Time;Canada/Eastern|-5:00;Central Daylight Time;Cuba|-5:00;Eastern Standard Time;EST|-5:00;Eastern Daylight Time;EST5EDT|-5:00;GMT-05:00;Etc/GMT+5|-5:00;Eastern Daylight Time;IET|-5:00;Eastern Standard Time;Jamaica|-5:00;Eastern Standard Time;SystemV/EST5|-5:00;Eastern Daylight Time;SystemV/EST5EDT|-5:00;Eastern Daylight Time;US/East-Indiana|-5:00;Eastern Daylight Time;US/Eastern|-5:00;Eastern Daylight Time;US/Michigan|-4:00;Atlantic Standard Time;America/Anguilla|-4:00;Atlantic Standard Time;America/Antigua|-4:00;Atlantic Standard Time;America/Aruba|-4:00;Paraguay Time;America/Asuncion|-4:00;Atlantic Standard Time;America/Barbados|-4:00;Atlantic Standard Time;America/Blanc-Sablon|-4:00;Amazon Time;America/Boa_Vista|-4:00;Amazon Time;America/Campo_Grande|-4:00;Venezuela Time;America/Caracas|-4:00;Amazon Time;America/Cuiaba|-4:00;Atlantic Standard Time;America/Curacao|-4:00;Atlantic Standard Time;America/Dominica|-4:00;Atlantic Daylight Time;America/Glace_Bay|-4:00;Atlantic Daylight Time;America/Goose_Bay|-4:00;Atlantic Standard Time;America/Grenada|-4:00;Atlantic Standard Time;America/Guadeloupe|-4:00;Guyana Time;America/Guyana|-4:00;Atlantic Daylight Time;America/Halifax|-4:00;Bolivia Time;America/La_Paz|-4:00;Amazon Time;America/Manaus|-4:00;Atlantic Standard Time;America/Martinique|-4:00;Atlantic Daylight Time;America/Moncton|-4:00;Atlantic Standard Time;America/Montserrat|-4:00;Atlantic Standard Time;America/Port_of_Spain|-4:00;Amazon Time;America/Porto_Velho|-4:00;Atlantic Standard Time;America/Puerto_Rico|-4:00;Chile Time;America/Santiago|-4:00;Atlantic Standard Time;America/Santo_Domingo|-4:00;Atlantic Standard Time;America/St_Kitts|-4:00;Atlantic Standard Time;America/St_Lucia|-4:00;Atlantic Standard Time;America/St_Thomas|-4:00;Atlantic Standard Time;America/St_Vincent|-4:00;Atlantic Daylight Time;America/Thule|-4:00;Atlantic Standard Time;America/Tortola|-4:00;Atlantic Standard Time;America/Virgin|-4:00;Chile Time;Antarctica/Palmer|-4:00;Atlantic Daylight Time;Atlantic/Bermuda|-4:00;Falkland Is. Summer Time;Atlantic/Stanley|-4:00;Amazon Time;Brazil/West|-4:00;Atlantic Daylight Time;Canada/Atlantic|-4:00;Chile Time;Chile/Continental|-4:00;GMT-04:00;Etc/GMT+4|-4:00;Atlantic Standard Time;PRT|-4:00;Atlantic Standard Time;SystemV/AST4|-4:00;Atlantic Daylight Time;SystemV/AST4ADT|-3:30;Newfoundland Daylight Time;America/St_Johns|-3:30;Newfoundland Daylight Time;CNT|-3:30;Newfoundland Daylight Time;Canada/Newfoundland|-3:00;Argentine Time;AGT|-3:00;Brasilia Time;America/Araguaina|-3:00;Argentine Time;America/Argentina/Buenos_Aires|-3:00;Argentine Time;America/Argentina/Catamarca|-3:00;Argentine Time;America/Argentina/ComodRivadavia|-3:00;Argentine Time;America/Argentina/Cordoba|-3:00;Argentine Time;America/Argentina/Jujuy|-3:00;Argentine Time;America/Argentina/La_Rioja|-3:00;Argentine Time;America/Argentina/Mendoza|-3:00;Argentine Time;America/Argentina/Rio_Gallegos|-3:00;Argentine Time;America/Argentina/San_Juan|-3:00;Argentine Time;America/Argentina/Tucuman|-3:00;Argentine Time;America/Argentina/Ushuaia|-3:00;Brasilia Time;America/Bahia|-3:00;Brasilia Time;America/Belem|-3:00;Argentine Time;America/Buenos_Aires|-3:00;Argentine Time;America/Catamarca|-3:00;French Guiana Time;America/Cayenne|-3:00;Argentine Time;America/Cordoba|-3:00;Brasilia Time;America/Fortaleza|-3:00;Western Greenland Summer Time;America/Godthab|-3:00;Argentine Time;America/Jujuy|-3:00;Brasilia Time;America/Maceio|-3:00;Argentine Time;America/Mendoza|-3:00;Pierre & Miquelon Daylight Time;America/Miquelon|-3:00;Uruguay Time;America/Montevideo|-3:00;Suriname Time;America/Paramaribo|-3:00;Brasilia Time;America/Recife|-3:00;Argentine Time;America/Rosario|-3:00;Brasilia Time;America/Sao_Paulo|-3:00;Rothera Time;Antarctica/Rothera|-3:00;Brasilia Time;BET|-3:00;Brasilia Time;Brazil/East|-3:00;GMT-03:00;Etc/GMT+3|-2:00;Fernando de Noronha Time;America/Noronha|-2:00;South Georgia Standard Time;Atlantic/South_Georgia|-2:00;Fernando de Noronha Time;Brazil/DeNoronha|-2:00;GMT-02:00;Etc/GMT+2|-1:00;Eastern Greenland Summer Time;America/Scoresbysund|-1:00;Azores Summer Time;Atlantic/Azores|-1:00;Cape Verde Time;Atlantic/Cape_Verde|-1:00;GMT-01:00;Etc/GMT+1|0:00;Greenwich Mean Time;Africa/Abidjan|0:00;Greenwich Mean Time;Africa/Accra|0:00;Greenwich Mean Time;Africa/Bamako|0:00;Greenwich Mean Time;Africa/Banjul|0:00;Greenwich Mean Time;Africa/Bissau|0:00;Western European Time;Africa/Casablanca|0:00;Greenwich Mean Time;Africa/Conakry|0:00;Greenwich Mean Time;Africa/Dakar|0:00;Western European Time;Africa/El_Aaiun|0:00;Greenwich Mean Time;Africa/Freetown|0:00;Greenwich Mean Time;Africa/Lome|0:00;Greenwich Mean Time;Africa/Monrovia|0:00;Greenwich Mean Time;Africa/Nouakchott|0:00;Greenwich Mean Time;Africa/Ouagadougou|0:00;Greenwich Mean Time;Africa/Sao_Tome|0:00;Greenwich Mean Time;Africa/Timbuktu|0:00;Greenwich Mean Time;America/Danmarkshavn|0:00;Western European Summer Time;Atlantic/Canary|0:00;Western European Summer Time;Atlantic/Faeroe|0:00;Western European Summer Time;Atlantic/Madeira|0:00;Greenwich Mean Time;Atlantic/Reykjavik|0:00;Greenwich Mean Time;Atlantic/St_Helena|0:00;Irish Summer Time;Eire|0:00;GMT+00:00;Etc/GMT|0:00;GMT+00:00;Etc/GMT+0|0:00;GMT+00:00;Etc/GMT-0|0:00;GMT+00:00;Etc/GMT0|0:00;Greenwich Mean Time;Etc/Greenwich|0:00;Coordinated Universal Time;Etc/UCT|0:00;Coordinated Universal Time;Etc/UTC|0:00;Coordinated Universal Time;Etc/Universal|0:00;Coordinated Universal Time;Etc/Zulu|0:00;British Summer Time;Europe/Belfast|0:00;Irish Summer Time;Europe/Dublin|0:00;British Summer Time;Europe/Guernsey|0:00;British Summer Time;Europe/Isle_of_Man|0:00;British Summer Time;Europe/Jersey|0:00;Western European Summer Time;Europe/Lisbon|0:00;British Summer Time;Europe/London|0:00;British Summer Time;GB|0:00;British Summer Time;GB-Eire|0:00;Greenwich Mean Time;GMT|0:00;GMT+00:00;GMT0|0:00;Greenwich Mean Time;Greenwich|0:00;Greenwich Mean Time;Iceland|0:00;Western European Summer Time;Portugal|0:00;Coordinated Universal Time;UCT|0:00;Coordinated Universal Time;UTC|0:00;Coordinated Universal Time;Universal|0:00;Western European Summer Time;WET|0:00;Coordinated Universal Time;Zulu|1:00;Central European Time;Africa/Algiers|1:00;Western African Time;Africa/Bangui|1:00;Western African Time;Africa/Brazzaville|1:00;Central European Summer Time;Africa/Ceuta|1:00;Western African Time;Africa/Douala|1:00;Western African Time;Africa/Kinshasa|1:00;Western African Time;Africa/Lagos|1:00;Western African Time;Africa/Libreville|1:00;Western African Time;Africa/Luanda|1:00;Western African Time;Africa/Malabo|1:00;Western African Time;Africa/Ndjamena|1:00;Western African Time;Africa/Niamey|1:00;Western African Time;Africa/Porto-Novo|1:00;Central European Summer Time;Africa/Tunis|1:00;Western African Summer Time;Africa/Windhoek|1:00;Central European Summer Time;Arctic/Longyearbyen|1:00;Central European Summer Time;Atlantic/Jan_Mayen|1:00;Central European Summer Time;CET|1:00;Central European Summer Time;ECT|1:00;GMT+01:00;Etc/GMT-1|1:00;Central European Summer Time;Europe/Amsterdam|1:00;Central European Summer Time;Europe/Andorra|1:00;Central European Summer Time;Europe/Belgrade|1:00;Central European Summer Time;Europe/Berlin|1:00;Central European Summer Time;Europe/Bratislava|1:00;Central European Summer Time;Europe/Brussels|1:00;Central European Summer Time;Europe/Budapest|1:00;Central European Summer Time;Europe/Copenhagen|1:00;Central European Summer Time;Europe/Gibraltar|1:00;Central European Summer Time;Europe/Ljubljana|1:00;Central European Summer Time;Europe/Luxembourg|1:00;Central European Summer Time;Europe/Madrid|1:00;Central European Summer Time;Europe/Malta|1:00;Central European Summer Time;Europe/Monaco|1:00;Central European Summer Time;Europe/Oslo|1:00;Central European Summer Time;Europe/Paris|1:00;Central European Summer Time;Europe/Podgorica|1:00;Central European Summer Time;Europe/Prague|1:00;Central European Summer Time;Europe/Rome|1:00;Central European Summer Time;Europe/San_Marino|1:00;Central European Summer Time;Europe/Sarajevo|1:00;Central European Summer Time;Europe/Skopje|1:00;Central European Summer Time;Europe/Stockholm|1:00;Central European Summer Time;Europe/Tirane|1:00;Central European Summer Time;Europe/Vaduz|1:00;Central European Summer Time;Europe/Vatican|1:00;Central European Summer Time;Europe/Vienna|1:00;Central European Summer Time;Europe/Warsaw|1:00;Central European Summer Time;Europe/Zagreb|1:00;Central European Summer Time;Europe/Zurich|1:00;Middle Europe Summer Time;MET|1:00;Central European Summer Time;Poland|2:00;Eastern European Summer Time;ART|2:00;Central African Time;Africa/Blantyre|2:00;Central African Time;Africa/Bujumbura|2:00;Eastern European Summer Time;Africa/Cairo|2:00;Central African Time;Africa/Gaborone|2:00;Central African Time;Africa/Harare|2:00;South Africa Standard Time;Africa/Johannesburg|2:00;Central African Time;Africa/Kigali|2:00;Central African Time;Africa/Lubumbashi|2:00;Central African Time;Africa/Lusaka|2:00;Central African Time;Africa/Maputo|2:00;South Africa Standard Time;Africa/Maseru|2:00;South Africa Standard Time;Africa/Mbabane|2:00;Eastern European Time;Africa/Tripoli|2:00;Eastern European Summer Time;Asia/Amman|2:00;Eastern European Summer Time;Asia/Beirut|2:00;Eastern European Summer Time;Asia/Damascus|2:00;Eastern European Summer Time;Asia/Gaza|2:00;Eastern European Summer Time;Asia/Istanbul|2:00;Israel Standard Time;Asia/Jerusalem|2:00;Eastern European Summer Time;Asia/Nicosia|2:00;Israel Standard Time;Asia/Tel_Aviv|2:00;Central African Time;CAT|2:00;Eastern European Summer Time;EET|2:00;Eastern European Summer Time;Egypt|2:00;GMT+02:00;Etc/GMT-2|2:00;Eastern European Summer Time;Europe/Athens|2:00;Eastern European Summer Time;Europe/Bucharest|2:00;Eastern European Summer Time;Europe/Chisinau|2:00;Eastern European Summer Time;Europe/Helsinki|2:00;Eastern European Summer Time;Europe/Istanbul|2:00;Eastern European Summer Time;Europe/Kaliningrad|2:00;Eastern European Summer Time;Europe/Kiev|2:00;Eastern European Summer Time;Europe/Mariehamn|2:00;Eastern European Summer Time;Europe/Minsk|2:00;Eastern European Summer Time;Europe/Nicosia|2:00;Eastern European Summer Time;Europe/Riga|2:00;Eastern European Summer Time;Europe/Simferopol|2:00;Eastern European Summer Time;Europe/Sofia|2:00;Eastern European Summer Time;Europe/Tallinn|2:00;Eastern European Summer Time;Europe/Tiraspol|2:00;Eastern European Summer Time;Europe/Uzhgorod|2:00;Eastern European Summer Time;Europe/Vilnius|2:00;Eastern European Summer Time;Europe/Zaporozhye|2:00;Israel Standard Time;Israel|2:00;Eastern European Time;Libya|2:00;Eastern European Summer Time;Turkey|3:00;Eastern African Time;Africa/Addis_Ababa|3:00;Eastern African Time;Africa/Asmera|3:00;Eastern African Time;Africa/Dar_es_Salaam|3:00;Eastern African Time;Africa/Djibouti|3:00;Eastern African Time;Africa/Kampala|3:00;Eastern African Time;Africa/Khartoum|3:00;Eastern African Time;Africa/Mogadishu|3:00;Eastern African Time;Africa/Nairobi|3:00;Syowa Time;Antarctica/Syowa|3:00;Arabia Standard Time;Asia/Aden|3:00;Arabia Daylight Time;Asia/Baghdad|3:00;Arabia Standard Time;Asia/Bahrain|3:00;Arabia Standard Time;Asia/Kuwait|3:00;Arabia Standard Time;Asia/Qatar|3:00;Arabia Standard Time;Asia/Riyadh|3:00;Eastern African Time;EAT|3:00;GMT+03:00;Etc/GMT-3|3:00;Moscow Daylight Time;Europe/Moscow|3:00;Volgograd Summer Time;Europe/Volgograd|3:00;Eastern African Time;Indian/Antananarivo|3:00;Eastern African Time;Indian/Comoro|3:00;Eastern African Time;Indian/Mayotte|3:00;Moscow Daylight Time;W-SU|3:30;Iran Standard Time;Asia/Tehran|3:30;Iran Standard Time;Iran|4:00;Azerbaijan Summer Time;Asia/Baku|4:00;Gulf Standard Time;Asia/Dubai|4:00;Gulf Standard Time;Asia/Muscat|4:00;Georgia Time;Asia/Tbilisi|4:00;Armenia Summer Time;Asia/Yerevan|4:00;GMT+04:00;Etc/GMT-4|4:00;Samara Summer Time;Europe/Samara|4:00;Seychelles Time;Indian/Mahe|4:00;Mauritius Time;Indian/Mauritius|4:00;Reunion Time;Indian/Reunion|4:00;Armenia Summer Time;NET|4:30;Afghanistan Time;Asia/Kabul|5:00;Aqtau Time;Asia/Aqtau|5:00;Aqtobe Time;Asia/Aqtobe|5:00;Turkmenistan Time;Asia/Ashgabat|5:00;Turkmenistan Time;Asia/Ashkhabad|5:00;Tajikistan Time;Asia/Dushanbe|5:00;Pakistan Time;Asia/Karachi|5:00;Oral Time;Asia/Oral|5:00;Uzbekistan Time;Asia/Samarkand|5:00;Uzbekistan Time;Asia/Tashkent|5:00;Yekaterinburg Summer Time;Asia/Yekaterinburg|5:00;GMT+05:00;Etc/GMT-5|5:00;French Southern & Antarctic Lands Time;Indian/Kerguelen|5:00;Maldives Time;Indian/Maldives|5:00;Pakistan Time;PLT|5:30;India Standard Time;Asia/Calcutta|5:30;Sri Lanka Time;Asia/Colombo|5:30;India Standard Time;Asia/Kolkata|5:30;India Standard Time;IST|5:45;Nepal Time;Asia/Katmandu|6:00;Mawson Time;Antarctica/Mawson|6:00;Vostok Time;Antarctica/Vostok|6:00;Alma-Ata Time;Asia/Almaty|6:00;Kirgizstan Time;Asia/Bishkek|6:00;Bangladesh Time;Asia/Dacca|6:00;Bangladesh Time;Asia/Dhaka|6:00;Novosibirsk Summer Time;Asia/Novosibirsk|6:00;Omsk Summer Time;Asia/Omsk|6:00;Qyzylorda Time;Asia/Qyzylorda|6:00;Bhutan Time;Asia/Thimbu|6:00;Bhutan Time;Asia/Thimphu|6:00;Bangladesh Time;BST|6:00;GMT+06:00;Etc/GMT-6|6:00;Indian Ocean Territory Time;Indian/Chagos|6:30;Myanmar Time;Asia/Rangoon|6:30;Cocos Islands Time;Indian/Cocos|7:00;Davis Time;Antarctica/Davis|7:00;Indochina Time;Asia/Bangkok|7:00;Hovd Summer Time;Asia/Hovd|7:00;West Indonesia Time;Asia/Jakarta|7:00;Krasnoyarsk Summer Time;Asia/Krasnoyarsk|7:00;Indochina Time;Asia/Phnom_Penh|7:00;West Indonesia Time;Asia/Pontianak|7:00;Indochina Time;Asia/Saigon|7:00;Indochina Time;Asia/Vientiane|7:00;GMT+07:00;Etc/GMT-7|7:00;Christmas Island Time;Indian/Christmas|7:00;Indochina Time;VST|8:00;Western Standard Time (Australia);Antarctica/Casey|8:00;Brunei Time;Asia/Brunei|8:00;China Standard Time;Asia/Chongqing|8:00;China Standard Time;Asia/Harbin|8:00;Hong Kong Time;Asia/Hong_Kong|8:00;Irkutsk Summer Time;Asia/Irkutsk|8:00;China Standard Time;Asia/Kashgar|8:00;Malaysia Time;Asia/Kuala_Lumpur|8:00;Malaysia Time;Asia/Kuching|8:00;China Standard Time;Asia/Macao|8:00;Central Indonesia Time;Asia/Makassar|8:00;Philippines Time;Asia/Manila|8:00;China Standard Time;Asia/Shanghai|8:00;Singapore Time;Asia/Singapore|8:00;China Standard Time;Asia/Taipei|8:00;Central Indonesia Time;Asia/Ujung_Pandang|8:00;Ulaanbaatar Summer Time;Asia/Ulaanbaatar|8:00;Ulaanbaatar Summer Time;Asia/Ulan_Bator|8:00;China Standard Time;Asia/Urumqi|8:00;Western Standard Time (Australia);Australia/Perth|8:00;Western Standard Time (Australia);Australia/West|8:00;China Standard Time;CTT|8:00;GMT+08:00;Etc/GMT-8|8:00;China Standard Time;PRC|8:00;Singapore Time;Singapore|9:00;Choibalsan Summer Time;Asia/Choibalsan|9:00;East Timor Time;Asia/Dili|9:00;East Indonesia Time;Asia/Jayapura|9:00;Korea Standard Time;Asia/Pyongyang|9:00;Korea Standard Time;Asia/Seoul|9:00;Japan Standard Time;Asia/Tokyo|9:00;Yaktsk Summer Time;Asia/Yakutsk|9:00;GMT+09:00;Etc/GMT-9|9:00;Japan Standard Time;JST|9:00;Japan Standard Time;Japan|9:00;Palau Time;Pacific/Palau|9:00;Korea Standard Time;ROK|9:30;Central Standard Time (Northern Territory);ACT|9:30;Central Standard Time (South Australia);Australia/Adelaide|9:30;Central Standard Time (South Australia/New South Wales);Australia/Broken_Hill|9:30;Central Standard Time (Northern Territory);Australia/Darwin|9:30;Central Standard Time (Northern Territory);Australia/North|9:30;Central Standard Time (South Australia);Australia/South|9:30;Central Standard Time (South Australia/New South Wales);Australia/Yancowinna|10:00;Eastern Standard Time (New South Wales);AET|10:00;Dumont-d Urville Time;Antarctica/DumontDUrville|10:00;Sakhalin Summer Time;Asia/Sakhalin|10:00;Vladivostok Summer Time;Asia/Vladivostok|10:00;Eastern Standard Time (New South Wales);Australia/ACT|10:00;Eastern Standard Time (Queensland);Australia/Brisbane|10:00;Eastern Standard Time (New South Wales);Australia/Canberra|10:00;Eastern Standard Time (New South Wales);Australia/Currie|10:00;Eastern Standard Time (Tasmania);Australia/Hobart|10:00;Eastern Standard Time (Queensland);Australia/Lindeman|10:00;Eastern Standard Time (Victoria);Australia/Melbourne|10:00;Eastern Standard Time (New South Wales);Australia/NSW|10:00;Eastern Standard Time (Queensland);Australia/Queensland|10:00;Eastern Standard Time (New South Wales);Australia/Sydney|10:00;Eastern Standard Time (Tasmania);Australia/Tasmania|10:00;Eastern Standard Time (Victoria);Australia/Victoria|10:00;GMT+10:00;Etc/GMT-10|10:00;Chamorro Standard Time;Pacific/Guam|10:00;Papua New Guinea Time;Pacific/Port_Moresby|10:00;Chamorro Standard Time;Pacific/Saipan|10:00;Truk Time;Pacific/Truk|10:00;Yap Time;Pacific/Yap|10:30;Load Howe Standard Time;Australia/LHI|10:30;Load Howe Standard Time;Australia/Lord_Howe|11:00;Magadan Summer Time;Asia/Magadan|11:00;GMT+11:00;Etc/GMT-11|11:00;Vanuatu Time;Pacific/Efate|11:00;Solomon Is. Time;Pacific/Guadalcanal|11:00;Kosrae Time;Pacific/Kosrae|11:00;New Caledonia Time;Pacific/Noumea|11:00;Ponape Time;Pacific/Ponape|11:00;Solomon Is. Time;SST|11:30;Norfolk Time;Pacific/Norfolk|12:00;New Zealand Standard Time;Antarctica/McMurdo|12:00;New Zealand Standard Time;Antarctica/South_Pole|12:00;Anadyr Summer Time;Asia/Anadyr|12:00;Petropavlovsk-Kamchatski Summer Time;Asia/Kamchatka|12:00;GMT+12:00;Etc/GMT-12|12:00;Marshall Islands Time;Kwajalein|12:00;New Zealand Standard Time;NST|12:00;New Zealand Standard Time;NZ|12:00;New Zealand Standard Time;Pacific/Auckland|12:00;Fiji Time;Pacific/Fiji|12:00;Tuvalu Time;Pacific/Funafuti|12:00;Marshall Islands Time;Pacific/Kwajalein|12:00;Marshall Islands Time;Pacific/Majuro|12:00;Nauru Time;Pacific/Nauru|12:00;Gilbert Is. Time;Pacific/Tarawa|12:00;Wake Time;Pacific/Wake|12:00;Wallis & Futuna Time;Pacific/Wallis|12:45;Chatham Standard Time;NZ-CHAT|12:45;Chatham Standard Time;Pacific/Chatham|13:00;GMT+13:00;Etc/GMT-13|13:00;Phoenix Is. Time;Pacific/Enderbury|13:00;Tonga Time;Pacific/Tongatapu|14:00;GMT+14:00;Etc/GMT-14|14:00;Line Is. Time;Pacific/Kiritimati";
  var TIMEZONES = TZ.split("|").map(function (s) {
    var p = s.split(";");
    return { id: p[2], label: "(GMT " + p[0] + ") " + p[1] + " (" + p[2] + ")" };
  });

  // Zoho's currency names with their ISO codes
  var CUR = "Afghan Afghani=AFN|Albanian Lek=ALL|Algerian Dinar=DZD|Angolan Kwanza=AOA|Argentine Peso=ARS|Armenian Dram=AMD|Aruban Florin=AWG|Australian Dollar=AUD|Azerbaijani New Manat=AZN|Bahamian Dollar=BSD|Bahraini Dinar=BHD|Bangladeshi Taka=BDT|Barbadian Dollar=BBD|Belarusian Ruble=BYR|Belarusian Ruble=BYN|Belize Dollar=BZD|Bermudan Dollar=BMD|Bhutanese Ngultrum=BTN|Bolivian Boliviano=BOB|Bosnia-Herzegovina Convertible Mark=BAM|Botswanan Pula=BWP|Brazilian Real=BRL|British Pound Sterling=GBP|Brunei Dollar=BND|Bulgarian Lev=BGN|Burundian Franc=BIF|Cambodian Riel=KHR|Canadian Dollar=CAD|Cape Verdean Escudo=CVE|Cayman Islands Dollar=KYD|CFA Franc BCEAO=XOF|CFA Franc BEAC=XAF|CFP Franc=XPF|Chilean Peso=CLP|Chinese Yuan=CNY|Colombian Peso=COP|Comorian Franc=KMF|Congolese Franc=CDF|Costa Rican Colón=CRC|Croatian Kuna=HRK|Cuban Convertible Peso=CUC|Cuban Peso=CUP|Czech Republic Koruna=CZK|Danish Krone=DKK|Djiboutian Franc=DJF|Dominican Peso=DOP|East Caribbean Dollar=XCD|Caribbean Guilder=XCG|Egyptian Pound=EGP|Eritrean Nakfa=ERN|Ethiopian Birr=ETB|Euro=EUR|Falkland Islands Pound=FKP|Fijian Dollar=FJD|Gambian Dalasi=GMD|Georgian Lari=GEL|Ghanaian Cedi=GHS|Gibraltar Pound=GIP|Guatemalan Quetzal=GTQ|Guinean Franc=GNF|Guyanaese Dollar=GYD|Haitian Gourde=HTG|Honduran Lempira=HNL|Hong Kong Dollar=HKD|Hungarian Forint=HUF|Icelandic Króna=ISK|Indonesian Rupiah=IDR|Iranian Rial=IRR|Iraqi Dinar=IQD|Israeli New Sheqel=ILS|Jamaican Dollar=JMD|Japanese Yen=JPY|Jordanian Dinar=JOD|Kazakhstani Tenge=KZT|Kenyan Shilling=KES|Kuwaiti Dinar=KWD|Kyrgystani Som=KGS|Laotian Kip=LAK|Latvian Lats=LVL|Lebanese Pound=LBP|Lesotho Loti=LSL|Liberian Dollar=LRD|Libyan Dinar=LYD|Lithuanian Litas=LTL|Macanese Pataca=MOP|Macedonian Denar=MKD|Malagasy Ariary=MGA|Malawian Kwacha=MWK|Malaysian Ringgit=MYR|Maldivian Rufiyaa=MVR|Mauritanian Ouguiya=MRO|Mauritanian Ouguiya=MRU|Mauritian Rupee=MUR|Mexican Peso=MXN|Moldovan Leu=MDL|Mongolian Tugrik=MNT|Moroccan Dirham=MAD|Mozambican Escudo=MZE|Mozambican Metical=MZN|Myanma Kyat=MMK|Namibian Dollar=NAD|Nepalese Rupee=NPR|Netherlands Antillean Guilder=ANG|New Taiwan Dollar=TWD|New Zealand Dollar=NZD|Nicaraguan Córdoba=NIO|Nigerian Naira=NGN|North Korean Won=KPW|Norwegian Krone=NOK|Omani Rial=OMR|Pakistani Rupee=PKR|Panamanian Balboa=PAB|Papua New Guinean Kina=PGK|Paraguayan Guarani=PYG|Peruvian Nuevo Sol=PEN|Philippine Peso=PHP|Polish Zloty=PLN|Qatari Rial=QAR|Romanian New Leu=RON|Russian Ruble=RUB|Rwandan Franc=RWF|Saint Helena Pound=SHP|Salvadoran Colón=SVC|Samoan Tala=WST|São Tomé and Príncipe Dobra=STN|Saudi Riyal=SAR|Serbian Dinar=RSD|Seychellois Rupee=SCR|Sierra Leonean Leone=SLE|Singapore Dollar=SGD|Solomon Islands Dollar=SBD|Somali Shilling=SOS|South African Rand=ZAR|South Korean Won=KRW|Sri Lankan Rupee=LKR|Sudanese Pound=SDG|Surinamese Dollar=SRD|Swazi Lilangeni=SZL|Swedish Krona=SEK|Swiss Franc=CHF|Syrian Pound=SYP|Tajikistani Somoni=TJS|Tanzanian Shilling=TZS|Thai Baht=THB|Tongan Paʻanga=TOP|Trinidad and Tobago Dollar=TTD|Tunisian Dinar=TND|Turkish Lira=TRY|Turkmenistani Manat=TMT|Ugandan Shilling=UGX|Ukrainian Hryvnia=UAH|Unidad de Fomento=CLF|United Arab Emirates Dirham=AED|Uruguayan Peso=UYU|US Dollar=USD|Uzbekistan Som=UZS|Venezuelan Bolivar Digital=VED|Vanuatu Vatu=VUV|Venezuelan Bolívar=VEF|Vietnamese Dong=VND|Yemeni Rial=YER|Zambian Kwacha=ZMK|Zambian Kwacha=ZMW|Zimbabwean Dollar=ZWL|Zimbabwe Gold=ZWG|Venezuelan Bolívar Soberano=VES|Mexican Unidad de Inversion=MXV";
  var CURRENCIES = CUR.split("|").map(function (s) { var p = s.split("="); return { name: p[0], code: p[1] }; });
  var INR = { name: "Indian Rupee", code: "INR" };

  function currencySymbol(code) {
    try {
      var parts = new Intl.NumberFormat("en", { style: "currency", currency: code, currencyDisplay: "narrowSymbol" }).formatToParts(0);
      for (var i = 0; i < parts.length; i++) if (parts[i].type === "currency") return parts[i].value;
    } catch (e) { /* unknown code */ }
    return code;
  }

  return {
    COUNTRIES: COUNTRIES,
    TIMEZONES: TIMEZONES,
    CURRENCIES: CURRENCIES,
    ALL_CURRENCIES: CURRENCIES.concat([INR]),
    currencySymbol: currencySymbol,
    DATE_FORMATS: ["MM-dd-yy", "MM/dd/yy", "MM.dd.yy", "dd-MM-yy", "dd/MM/yy", "dd.MM.yy", "yy-MM-dd", "yy/MM/dd", "yy.MM.dd", "MM-dd-yyyy", "MM/dd/yyyy", "MM.dd.yyyy", "dd-MM-yyyy", "dd/MM/yyyy", "dd.MM.yyyy", "yyyy-MM-dd", "yyyy/MM/dd", "yyyy.MM.dd", "dd MMM yyyy", "dd MMMM yyyy", "MMMM dd, yyyy", "EEE, MMMM dd, yyyy", "EEEEEE, MMMM dd, yyyy", "MMM dd, yyyy", "yyyy MM dd", "yyyy年MM月dd日"],
    TIME_FORMATS: ["24 Hours", "12 Hours"],
    DISTANCE_UNITS: ["Kilometres", "Miles"],
    INDUSTRIES: {
      Residential: ["Roofing", "Garage Door", "Chimney Sweep", "General Contracting", "Swimming pool", "Pest control", "Escalator and Lift", "Garbage and waste collection", "Solar installation and maintenance", "Home services", "Landscaping and Lawn", "Handyman", "Window cleaning", "Pressure washing", "Carpet cleaning", "Plumbing", "HVAC", "Electrical Contracting", "Handyman Services", "Mechanical Contracting", "Security System Installation", "Asset Maintenance", "Painting", "Property Rental"],
      Commercial: ["HVAC and Refrigeration", "Commercial cleaning & janitorial", "Facility Maintenance", "Commercial Electrical Works", "Plumbing & Piping Services", "Elevator and Escalator", "Fire Protection and Sprinkler", "Security and CCTV", "Pest Management", "Grounds & Landscaping", "Roofing & Waterproofing", "IT & Network Infrastructure", "Mechanical Contracting", "Building Automation & Control", "Solar Installation & Maintenance", "Commercial Glass & Door Services", "Signage Installation & Maintenance", "Parking Lot and Pavement Maintenance", "Lighting Installation & Maintenance", "Commercial Painting Services", "Asset & Equipment Maintenance", "Water Treatment Services", "Waste Management & Disposal"]
    },
    WEEKDAYS: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
    MONTHS: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    PROFILES: ["Administrator"],
    FISCAL_FORMATS: [
      { id: "4-4-5", title: "4 Quarters per year, 13 weeks per Quarter", lines: ["In each quarter,", "Period 1 has 4 weeks", "Period 2 has 4 weeks", "Period 3 has 5 weeks"], weeks: [4, 4, 5, 4, 4, 5, 4, 4, 5, 4, 4, 5] },
      { id: "4-5-4", title: "4 Quarters per year, 13 weeks per Quarter", lines: ["In each quarter,", "Period 1 has 4 weeks", "Period 2 has 5 weeks", "Period 3 has 4 weeks"], weeks: [4, 5, 4, 4, 5, 4, 4, 5, 4, 4, 5, 4] },
      { id: "5-4-4", title: "4 Quarters per year, 13 weeks per Quarter", lines: ["In each quarter,", "Period 1 has 5 weeks", "Period 2 has 4 weeks", "Period 3 has 4 weeks"], weeks: [5, 4, 4, 5, 4, 4, 5, 4, 4, 5, 4, 4] },
      { id: "3-3-3-4", title: "4 Quarters per year, 13 periods per year, 4 weeks per period", lines: ["Quarter 1 has 3 periods", "Quarter 2 has 3 periods", "Quarter 3 has 3 periods", "Quarter 4 has 4 periods"], quarters: [3, 3, 3, 4] },
      { id: "3-3-4-3", title: "4 Quarters per year, 13 periods per year, 4 weeks per period", lines: ["Quarter 1 has 3 periods", "Quarter 2 has 3 periods", "Quarter 3 has 4 periods", "Quarter 4 has 3 periods"], quarters: [3, 3, 4, 3] },
      { id: "3-4-3-3", title: "4 Quarters per year, 13 periods per year, 4 weeks per period", lines: ["Quarter 1 has 3 periods", "Quarter 2 has 4 periods", "Quarter 3 has 3 periods", "Quarter 4 has 3 periods"], quarters: [3, 4, 3, 3] },
      { id: "4-3-3-3", title: "4 Quarters per year, 13 periods per year, 4 weeks per period", lines: ["Quarter 1 has 4 periods", "Quarter 2 has 3 periods", "Quarter 3 has 3 periods", "Quarter 4 has 3 periods"], quarters: [4, 3, 3, 3] }
    ]
  };
})();

// Shared layout of the Setup pages: top bar, Setup Home panel, drawer and form helpers.
window.SETUP = (function ($, F, D) {
  "use strict";

  var HOME = "../Setup/setup.html";
  var DEFAULT_BACK = "../../../ERP/Catalog%20and%20Pricing/Services%20and%20Parts/services_and_parts.html";
  var MENU = [
    ["General", [
      ["Organization Details", "../Organization/organization.html"],
      ["Currency", "../Currency/currency.html"],
      ["Service Locations", "../ServiceLocations/service_locations.html"]
    ]]
  ];

  function esc(s) { return F.esc(s); }

  // the page that opened Setup, the back arrow goes there
  function backUrl() {
    var u = sessionStorage.getItem("fsm_setup_back");
    try {
      var url = new URL(u, location.href);
      if (url.origin === location.origin && url.pathname.indexOf("/ERP/") >= 0) return url.href;
    } catch (e) { /* no stored page */ }
    return DEFAULT_BACK;
  }

  function topbar() {
    var user = F.user();
    return '<header class="set_top">' +
      (document.body.classList.contains("set_index") ? '<a class="round_back" id="set_back" href="' + esc(backUrl()) + '" aria-label="Back"><i class="bi bi-arrow-left"></i></a>' : "") +
      '<div class="top_right"><span class="top_plan">Premium Trial</span><span class="top_div"></span>' +
      '<button type="button" class="top_btn" id="btn_quick" aria-label="Quick create"><i class="i_plus"></i></button>' +
      '<a class="top_btn on" href="' + HOME + '" aria-label="Setup"><i class="i_gear"></i></a>' +
      '<button type="button" class="top_btn" id="btn_bell" aria-label="Notifications"><i class="i_bell"></i></button>' +
      '<span id="btn_user">' + F.avatar() + "</span></div></header>";
  }

  function side(active) {
    var html = '<aside class="set_side"><div class="ss_head"><a class="round_back" href="' + esc(backUrl()) + '" aria-label="Back"><i class="bi bi-arrow-left"></i></a><a class="title" href="' + HOME + '">Setup Home</a></div>' +
      '<div class="ss_search"><i class="bi bi-search"></i><input type="text" placeholder="Search" aria-label="Search settings"></div><nav class="ss_nav">';
    MENU.forEach(function (g) {
      html += '<div class="ss_group open" data-group="' + esc(g[0]) + '"><i class="bi bi-caret-down-fill"></i><span>' + esc(g[0]) + '</span></div><div class="ss_items">';
      g[1].forEach(function (it) {
        html += '<a class="ss_item' + (it[0] === active ? " active" : "") + '" href="' + it[1] + '">' + esc(it[0]) + "</a>";
      });
      html += "</div>";
    });
    return html + '<div class="ss_none" hidden>No results found</div></nav></aside>';
  }

  function bindChrome() {
    $(".ss_nav").on("click", ".ss_group", function () { $(this).toggleClass("open"); });
    $(".ss_search input").on("input", function () {
      var term = this.value.trim().toLowerCase(), any = false;
      $(".ss_group").each(function () {
        var $g = $(this), $items = $g.next(".ss_items"), hit = 0;
        $items.children().each(function () {
          var show = !term || $(this).text().toLowerCase().indexOf(term) >= 0 || $g.text().toLowerCase().indexOf(term) >= 0;
          $(this).toggle(show);
          if (show) hit++;
        });
        $g.toggle(hit > 0).toggleClass("open", hit > 0 || !term);
        if (hit) any = true;
      });
      $(".ss_none").prop("hidden", any);
    });
    $("#btn_bell").on("click", F.notifications);
    $("#btn_user").on("click", F.profile);
    $("#btn_quick").on("click", function () {
      var $b = $(this);
      var go = function (type) {
        sessionStorage.setItem("fsm_create", type);
        location.href = "../../../ERP/Catalog%20and%20Pricing/Services%20and%20Parts/services_and_parts.html";
      };
      F.menu($b, [
        { label: "Service", fn: function () { go("Service"); } },
        { label: "Part", fn: function () { go("Goods"); } }
      ], { align: "right", title: "SERVICE AND PART" });
    });
  }

  // active: name of the Setup Home item, or null for the Setup index page
  function init(active, ready) {
    F.api("me", {}, { get: true }).then(function (res) {
      F.useUser(res.user);
      var html = topbar();
      if (active) html = side(active) + html;
      $("body").prepend(html);
      bindChrome();
      // the page shows once its own data is loaded
      $.when(ready(res.user)).always(function () { $("body").removeClass("hide_until_ready"); });
    }, function () { $("body").removeClass("hide_until_ready"); });
  }

  /* ---------- form helpers ---------- */
  // half width drawer like Zoho's Setup drawers; returns F.drawer handle
  function drawer(title, saveLabel) {
    var d = F.drawer(title);
    d.$el.addClass("set_drawer");
    if (saveLabel) d.$save.text(saveLabel);
    d.$el.on("mousedown", function (e) { if (e.target === this) d.close(); });
    return d;
  }
  function row(label, inner, cls) {
    return '<div class="drow' + (cls ? " " + cls : "") + '"><label>' + esc(label) + '</label><div class="field">' + inner + "</div></div>";
  }
  function clearErrors($scope) {
    $scope.find(".err").remove();
    $scope.find(".bad").removeClass("bad");
  }
  function showError($field, msg) {
    var $f = $field.closest(".field");
    $f.find(".err").remove();
    $field.addClass("bad");
    $('<div class="err"></div>').text(msg).appendTo($f);
  }
  // a select widget whose value is shown with a label but stored as a key
  function keyedSelect($host, opts) {
    var labels = opts.items.map(function (i) { return i.label; });
    var byLabel = {};
    opts.items.forEach(function (i) { byLabel[i.label] = i.value; });
    var cur = opts.items.filter(function (i) { return i.value === opts.value; })[0];
    var s = F.select($host, $.extend({}, opts, { options: labels, value: cur ? cur.label : null }));
    return {
      $el: s.$el,
      get: function () { var l = s.get(); return l ? byLabel[l] : ""; },
      set: function (v) { var c = opts.items.filter(function (i) { return i.value === v; })[0]; s.set(c ? c.label : null); }
    };
  }
  // drawers and forms warn before leaving with unsaved changes
  function snapshot($scope) {
    return JSON.stringify($scope.find("input, textarea").map(function () {
      return this.type === "checkbox" || this.type === "radio" ? this.checked : this.value;
    }).get()) + $scope.find(".sel .val").text();
  }

  function timeSlots() {
    var out = [];
    for (var m = 0; m < 24 * 60; m += 30) {
      var h = Math.floor(m / 60), mm = m % 60;
      out.push(("0" + (h % 12 || 12)).slice(-2) + ":" + ("0" + mm).slice(-2) + (h < 12 ? " AM" : " PM"));
    }
    return out;
  }
  function tzLabel(id) {
    var t = D.TIMEZONES.filter(function (z) { return z.id === id; })[0];
    return t ? t.label : id || "";
  }

  return {
    init: init, drawer: drawer, row: row, clearErrors: clearErrors, showError: showError, keyedSelect: keyedSelect,
    snapshot: snapshot, timeSlots: timeSlots, tzLabel: tzLabel, esc: esc, HOME: HOME
  };
})(jQuery, FSM, SETTINGS_DATA);

// Setup > General > Organization Details (tabs: Organization Details, Fiscal Year)
(function ($, F, S, D) {
  "use strict";

  var HELP = "https://www.zoho.com/fsm/help/";
  var DEFAULT_PROFILES = ["Administrator (Default)", "Dispatcher (Default)"];
  var HOURS_LABEL = { "24x7": "24 Hours X 7 days", "24x5": "24 Hours X 5 days", custom: "Custom Hours" };
  var data = null;

  function esc(s) { return F.esc(s); }
  function dash(v) { return v ? esc(v) : "--"; }

  function load() {
    return F.api("org", {}, { get: true }).then(function (res) { data = res; }, function (res) {
      if (res && res.no_business) location.replace("../../../Web/GettingStarted/Welcome/welcome.html");
    });
  }
  function tab() { return location.hash === "#fiscal" ? "fiscal" : "details"; }

  function render() {
    var t = tab();
    document.title = (t === "fiscal" ? "Fiscal Year" : "Organization Details") + " - Zoho FSM";
    $("#page").html('<div class="set_card"><nav class="set_tabs"><a href="#details" class="' + (t === "details" ? "on" : "") + '">Organization Details</a><a href="#fiscal" class="' + (t === "fiscal" ? "on" : "") + '">Fiscal Year</a></nav><div class="tab_body" style="flex:1;min-height:0;display:flex;flex-direction:column"></div></div>');
    if (t === "fiscal") fiscalView(); else detailsView();
  }

  /* ================= Organization Details ================= */
  function addressLines(b, s) {
    var lines = [];
    if (s.street) lines.push(s.street);
    var cityLine = [s.city, [b.state, s.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    if (cityLine) lines.push(cityLine);
    if (b.country) lines.push(b.country);
    return lines;
  }
  function kv(k, v, raw) { return '<div class="kv"><span class="k">' + esc(k) + '</span><span class="v">' + (raw === undefined ? dash(v) : raw) + "</span></div>"; }
  function section(key, title, body, extra) {
    return '<div class="org_sec" data-sec="' + key + '"><div class="org_sec_head"><span class="tg"><i class="bi bi-caret-down-fill"></i>' + esc(title) + "</span>" + (extra || "") + '</div><div class="org_sec_body">' + body + "</div></div>";
  }
  function hoursSummary(s) {
    if (!s.hours) return "";
    var h = s.hours, out = kv("Business Hours", HOURS_LABEL[s.hours_type]);
    out += kv("Week Starts On", s.week_start);
    if (s.hours_type !== "24x7") out += kv("Business Days", h.days.join(", "));
    if (s.hours_type === "custom") {
      if (s.timing_mode === "same") out += kv("Business Timing", h.start + " - " + h.end);
      else out += kv("Business Timing", "", h.days.map(function (d) { return esc(d + ": " + h.per_day[d].start + " - " + h.per_day[d].end); }).join("<br>"));
    }
    return out;
  }

  function detailsView() {
    var b = data.business, s = data.settings, cur = data.currency;
    var industry = b.industry_type ? b.industry_type + " (" + b.industry + ")" : "";
    var addr = addressLines(b, s);
    var profiles = DEFAULT_PROFILES.map(function (p) { return '<span class="chip">' + esc(p) + "</span>"; }).concat(s.profiles.map(function (p) {
      return '<span class="chip">' + esc(p) + '<button type="button" class="rm_profile" data-p="' + esc(p) + '" aria-label="Remove ' + esc(p) + '"><i class="bi bi-x-lg"></i></button></span>';
    })).join("");

    var html = '<div class="org_head"><div class="logo_box' + (s.has_logo ? " has" : "") + '" title="' + (s.has_logo ? esc(s.logo_name) : "Add Logo") + '">' +
      (s.has_logo ? '<img alt="Organization logo" src="../settings.php?action=logo&t=' + Date.now() + '"><div class="lb_tools"><button type="button" id="logo_change" aria-label="Change logo"><i class="bi bi-pencil"></i></button><button type="button" id="logo_delete" aria-label="Delete logo"><i class="bi bi-trash"></i></button></div>'
        : '<i class="bi bi-buildings bld"></i><span class="add">Add Logo</span>') +
      '</div><input type="file" id="logo_file" accept=".jpg,.jpeg,.png,.gif,.bmp" hidden>' +
      '<div class="org_title"><h2>Organization Profile</h2><p>Summary of your Organization. You can set up your organization details, address and locale preferences over here, which will reflect in the documents like estimates, Service Reports and invoices.</p></div>' +
      '<div class="org_actions"><a class="help_q" href="' + HELP + '" target="_blank" rel="noopener"><i class="bi bi-question-circle"></i>Help</a><button type="button" class="btn green set_btn" id="org_edit">Edit</button></div></div>';

    html += '<div class="set_scroll"><div class="org_body">' +
      section("basic", "Basic Information", kv("Company Name", b.business_name) + kv("Industry", industry) + kv("Website", s.website) + kv("Phone", s.phone) + kv("Mobile", s.mobile) + kv("Fax", s.fax)) +
      section("location", "Location Information", addr.length ? kv("Address", "", addr.map(esc).join("<br>")) : '<div class="kv"><span class="k">Address</span><span class="v none">No Location Information</span></div>') +
      section("pref", "Preference", kv("Currency", cur.name + " - " + cur.code) + kv("Time Zone", S.tzLabel(b.timezone)) + kv("Date Format", s.date_format) + kv("Time Format", s.time_format) + kv("Distance Unit", s.distance_unit)) +
      section("hours", "Business Hours Details", hoursSummary(s), '<button type="button" class="link" id="hours_cfg">Configure</button>') +
      section("profiles", "Profiles", '<p class="org_note">The time zone switching option allows users to switch to a different time zone temporarily. Add the profiles whose users you want to provide access to the time zone switching option.</p><div class="chips">' + profiles + "</div>",
        s.profiles.length < D.PROFILES.length ? '<button type="button" class="link" id="add_profile">Add Profile</button>' : "") +
      '<div class="org_delete"><button type="button" class="btn danger set_btn" id="org_delete">Delete Zoho FSM Organization</button></div></div></div>';

    var $body = $(".tab_body").html(html);
    $body.find(".org_sec_head .tg").on("click", function () { $(this).closest(".org_sec").toggleClass("closed"); });
    $body.find("#org_edit").on("click", editCompany);
    $body.find("#hours_cfg").on("click", businessHours);
    $body.find("#add_profile").on("click", addProfile);
    $body.find(".rm_profile").on("click", function () {
      var p = $(this).data("p");
      saveProfiles(s.profiles.filter(function (x) { return x !== p; }), "Profile removed");
    });
    $body.find("#org_delete").on("click", deleteOrg);

    var $file = $body.find("#logo_file");
    $body.find(".logo_box").on("click", function (e) { if (!s.has_logo && !$(e.target).closest("button").length) $file.trigger("click"); });
    $body.find("#logo_change").on("click", function () { $file.trigger("click"); });
    $body.find("#logo_delete").on("click", function () {
      F.confirm("Delete Logo", "Are you sure you want to delete the organization logo?", "Delete", function () {
        F.api("logo_delete").then(function () { F.toast("Logo deleted"); refresh(); });
      });
    });
    $file.on("change", function () {
      var f = this.files[0];
      this.value = "";
      if (!f) return;
      if (!/\.(jpe?g|png|gif|bmp)$/i.test(f.name)) { F.toast("Upload a logo of type jpg, jpeg, png, gif or bmp", true); return; }
      if (f.size > 1024 * 1024) { F.toast("Logo size should not exceed 1 MB", true); return; }
      F.api("logo_upload", {}, { files: [f] }).then(function () { F.toast("Logo updated"); refresh(); });
    });
  }

  function refresh() { return load().then(render); }

  /* ---------- Edit Company drawer ---------- */
  function editCompany() {
    var b = data.business, s = data.settings;
    var d = S.drawer("Edit Company");
    var inp = function (name, val, req) { return '<input class="inp' + (req ? " req" : "") + '" name="' + name + '" maxlength="' + (name === "company" ? 150 : name === "website" || name === "street" ? 255 : name === "zip" ? 20 : name === "city" || name === "state" ? 100 : 30) + '" value="' + esc(val || "") + '">'; };
    d.$body.html(
      '<div class="dsec">Basic Information</div>' +
      S.row("Company Name", inp("company", b.business_name, true)) +
      S.row("Industry", '<div class="radios"><label><input type="radio" name="industry" value="Residential"' + (b.industry === "Residential" ? " checked" : "") + '>Residential</label><label><input type="radio" name="industry" value="Commercial"' + (b.industry === "Commercial" ? " checked" : "") + '>Commercial</label></div><div class="sub" id="f_type"></div>') +
      S.row("Website", inp("website", s.website)) + S.row("Phone", inp("phone", s.phone)) + S.row("Mobile", inp("mobile", s.mobile)) + S.row("Fax", inp("fax", s.fax)) +
      '<div class="dsec">Location Information</div>' +
      S.row("Business Location", '<div id="f_country"></div>') + S.row("Street", inp("street", s.street)) + S.row("City", inp("city", s.city)) + S.row("State", inp("state", b.state)) + S.row("Zip Code", inp("zip", s.zip)) +
      '<div class="dsec">Preference</div>' +
      S.row("Time Zone", '<div id="f_tz"></div>') + S.row("Date Format", '<div id="f_date"></div>') + S.row("Time Format", '<div id="f_time"></div>') + S.row("Distance Unit", '<div id="f_dist"></div>')
    );
    var $b = d.$body, typeSel = null;
    function drawType(keep) {
      var ind = $b.find("[name=industry]:checked").val();
      var $h = $b.find("#f_type");
      if (!ind) { $h.empty(); typeSel = null; return; }
      var list = D.INDUSTRIES[ind];
      typeSel = F.select($h, { options: list, value: keep && list.indexOf(b.industry_type) >= 0 ? b.industry_type : null, search: true });
    }
    drawType(true);
    $b.find("[name=industry]").on("change", function () { drawType(false); });
    var country = F.select($b.find("#f_country"), { options: D.COUNTRIES, value: b.country || null, search: true });
    var tz = S.keyedSelect($b.find("#f_tz"), { items: D.TIMEZONES.map(function (z) { return { label: z.label, value: z.id }; }), value: b.timezone, search: true });
    var date = F.select($b.find("#f_date"), { options: D.DATE_FORMATS, value: s.date_format, search: true });
    var time = F.select($b.find("#f_time"), { options: D.TIME_FORMATS, value: s.time_format, search: true });
    var dist = F.select($b.find("#f_dist"), { options: D.DISTANCE_UNITS, value: s.distance_unit, search: true });
    $b.find("[name=company]").trigger("focus");

    d.$save.on("click", function () {
      S.clearErrors($b);
      var v = function (n) { return $.trim($b.find("[name=" + n + "]").val()); };
      var payload = {
        company: v("company"), industry: $b.find("[name=industry]:checked").val() || "", industry_type: typeSel ? typeSel.get() : "",
        website: v("website"), phone: v("phone"), mobile: v("mobile"), fax: v("fax"),
        country: country.get(), street: v("street"), city: v("city"), state: v("state"), zip: v("zip"),
        timezone: tz.get(), date_format: date.get(), time_format: time.get(), distance_unit: dist.get()
      };
      if (!payload.company) { S.showError($b.find("[name=company]"), "Company Name is mandatory"); $b.find("[name=company]").trigger("focus"); return; }
      d.$save.prop("disabled", true);
      F.api("org_save", payload).then(function () {
        d.close(); F.toast("Organization details updated"); refresh();
      }, function (res) {
        d.$save.prop("disabled", false);
        if (res && res.field) {
          var map = { timezone: tz.$el, date_format: date.$el, time_format: time.$el, distance_unit: dist.$el, country: country.$el, industry: $b.find(".radios").first(), industry_type: typeSel ? typeSel.$el : $b.find(".radios").first() };
          var $f = map[res.field] || $b.find("[name=" + res.field + "]");
          if ($f.length) { $(".toast").remove(); S.showError($f, res.message); $f.trigger("focus"); }
        }
      });
    });
  }

  /* ---------- Business Hours drawer ---------- */
  function businessHours() {
    var s = data.settings, h = s.hours || { days: [], start: null, end: null, per_day: {} };
    var slots = S.timeSlots();
    var d = S.drawer("Business Hours");
    d.$body.html('<div class="dsec">Business Hours Details</div>' +
      S.row("Business Hours", '<div class="radios col">' + ["24x7", "24x5", "custom"].map(function (k) {
        return '<label><input type="radio" name="htype" value="' + k + '"' + ((s.hours ? s.hours_type : "24x7") === k ? " checked" : "") + ">" + HOURS_LABEL[k] + "</label>";
      }).join("") + "</div>") +
      S.row("Week Starts On", '<div id="f_week"></div>') +
      '<div id="h_timing"></div><div id="h_days"></div>');
    var $b = d.$body;
    var week = F.select($b.find("#f_week"), { options: D.WEEKDAYS, value: s.week_start || null, placeholder: "Select Weekday", search: true });
    var state = {
      days: h.days.slice(), mode: s.hours ? s.timing_mode : "same",
      start: h.start || "09:00 AM", end: h.end || "06:00 PM", per: $.extend(true, {}, h.per_day)
    };
    var sameSel = {}, perSel = {};
    function type() { return $b.find("[name=htype]:checked").val(); }
    function draw() {
      var t = type();
      var $t = $b.find("#h_timing").empty(), $d = $b.find("#h_days").empty();
      sameSel = {}; perSel = {};
      if (t === "24x7") return;
      if (t === "custom") {
        $t.html(S.row("Business Timing", '<div class="radios col"><label><input type="radio" name="hmode" value="same"' + (state.mode === "same" ? " checked" : "") + '>Same Hours Everyday</label>' +
          (state.mode === "same" ? '<div class="same_times"><div id="t_start"></div><div id="t_end"></div></div>' : "") +
          '<label><input type="radio" name="hmode" value="different"' + (state.mode === "different" ? " checked" : "") + ">Different Hours Everyday</label></div>"));
        if (state.mode === "same") {
          sameSel.start = F.select($t.find("#t_start"), { options: slots, value: state.start, search: true, onChange: function (v) { state.start = v; } });
          sameSel.end = F.select($t.find("#t_end"), { options: slots, value: state.end, search: true, onChange: function (v) { state.end = v; } });
        }
        $t.find("[name=hmode]").on("change", function () { state.mode = this.value; draw(); });
      }
      if (t === "custom" && state.mode === "different") {
        $d.html(S.row("Business Days", '<div class="day_rows">' + D.WEEKDAYS.map(function (day) {
          return '<div class="day_row"><label><input type="checkbox" value="' + day + '"' + (state.days.indexOf(day) >= 0 ? " checked" : "") + ">" + day + '</label><div class="time_pair"><div class="ts" data-day="' + day + '" data-k="start"></div><div class="ts" data-day="' + day + '" data-k="end"></div></div></div>';
        }).join("") + "</div>"));
        $d.find(".ts").each(function () {
          var day = $(this).data("day"), k = $(this).data("k");
          state.per[day] = state.per[day] || { start: "09:00 AM", end: "06:00 PM" };
          perSel[day + k] = F.select($(this), { options: slots, value: state.per[day][k], search: true, onChange: function (v) { state.per[day][k] = v; } });
        });
      } else {
        $d.html(S.row("Business Days", '<div class="days">' + D.WEEKDAYS.map(function (day) {
          return '<label><input type="checkbox" value="' + day + '"' + (state.days.indexOf(day) >= 0 ? " checked" : "") + ">" + day + "</label>";
        }).join("") + "</div>"));
      }
      $d.find("input[type=checkbox]").on("change", function () {
        var day = this.value, i = state.days.indexOf(day);
        if (this.checked && i < 0) state.days.push(day);
        if (!this.checked && i >= 0) state.days.splice(i, 1);
      });
    }
    $b.find("[name=htype]").on("change", draw);
    draw();

    d.$save.on("click", function () {
      S.clearErrors($b);
      var t = type();
      var days = D.WEEKDAYS.filter(function (x) { return state.days.indexOf(x) >= 0; });
      if (t !== "24x7" && !days.length) { S.showError($b.find("#h_days .days, #h_days .day_rows").first(), "Please select the business days"); return; }
      var per = {};
      days.forEach(function (x) { per[x] = state.per[x] || { start: "09:00 AM", end: "06:00 PM" }; });
      d.$save.prop("disabled", true);
      F.api("hours_save", { type: t, week_start: week.get(), mode: state.mode, days: days, start: state.start, end: state.end, per_day: per }).then(function () {
        d.close(); F.toast("Business hours updated"); refresh();
      }, function (res) {
        d.$save.prop("disabled", false);
        if (res && res.field === "start" && sameSel.start) { $(".toast").remove(); S.showError(sameSel.start.$el.closest(".same_times"), res.message); }
        else if (res && res.field === "days") { $(".toast").remove(); S.showError($b.find("#h_days .days, #h_days .day_rows").first(), res.message); }
      });
    });
  }

  /* ---------- Profiles ---------- */
  function saveProfiles(list, msg) {
    return F.api("profiles_save", { profiles: list }).then(function () { F.toast(msg); refresh(); });
  }
  function addProfile() {
    var have = data.settings.profiles;
    var left = D.PROFILES.filter(function (p) { return have.indexOf(p) < 0; });
    var m = F.modal('<h3>Add Profile</h3><p>Select the profiles that should have access to the time zone switching option.</p><div class="field" style="margin-top:12px"><div id="m_prof"></div></div>', "Add", { wide: true });
    var sel = F.select(m.$el.find("#m_prof"), { options: left, multi: true, search: true, onChange: function () { m.$el.find(".err").remove(); } });
    m.ok(function () {
      var picked = sel.get();
      if (!picked.length) { S.showError(sel.$el, "Please select a profile"); return; }
      m.close();
      saveProfiles(have.concat(picked), picked.length > 1 ? "Profiles added" : "Profile added");
    });
  }

  /* ---------- Delete organization ---------- */
  function deleteOrg() {
    var m = F.modal('<h3>Delete Zoho FSM Organization</h3><p>This permanently deletes the organization with its services, parts, price books, currencies, service locations and settings. This cannot be undone.</p><p style="margin-top:10px">Type <b>DELETE</b> to confirm.</p><div class="field" style="margin-top:8px"><input class="inp" id="del_confirm" autocomplete="off"></div>', "Delete", { wide: true });
    m.$el.find(".m_ok").removeClass("green").addClass("danger");
    m.$el.find("#del_confirm").trigger("focus");
    m.ok(function () {
      var $i = m.$el.find("#del_confirm");
      S.clearErrors(m.$el);
      if ($.trim($i.val()) !== "DELETE") { S.showError($i, "Type DELETE to confirm"); return; }
      F.api("org_delete", { confirm: "DELETE" }).then(function () {
        sessionStorage.removeItem("fsm_setup_back");
        location.replace("../../../Web/GettingStarted/Welcome/welcome.html");
      });
    });
  }

  /* ================= Fiscal Year ================= */
  function fmtShort(d) { return F.fmtDay(d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate()); }
  function formatById(id) { return D.FISCAL_FORMATS.filter(function (f) { return f.id === id; })[0] || D.FISCAL_FORMATS[0]; }
  // weeks per period of a custom fiscal year (12 or 13 periods)
  function periodWeeks(f) {
    if (f.weeks) return f.weeks;
    var out = [];
    f.quarters.forEach(function (n) { for (var i = 0; i < n; i++) out.push(4); });
    return out;
  }
  function quarterOf(f, index) {
    var sizes = f.quarters || [3, 3, 3, 3], acc = 0;
    for (var q = 0; q < sizes.length; q++) { acc += sizes[q]; if (index < acc) return { q: q + 1, p: index - (acc - sizes[q]) + 1 }; }
    return { q: 4, p: 1 };
  }
  // the custom fiscal year that is running today
  function fiscalStart(day, month) {
    var m = D.MONTHS.indexOf(month), now = new Date(), y = now.getFullYear();
    var start = new Date(y, m, day);
    if (start > now) start = new Date(y - 1, m, day);
    return start;
  }
  function periods(cfg) {
    var f = formatById(cfg.format), weeks = periodWeeks(f), start = fiscalStart(cfg.day, cfg.month), out = [], cur = new Date(start);
    weeks.forEach(function (w, i) {
      var s = new Date(cur), e = new Date(cur);
      e.setDate(e.getDate() + w * 7 - 1);
      out.push({ n: i + 1, start: s, end: e, qp: quarterOf(f, i) });
      cur.setDate(cur.getDate() + w * 7);
    });
    var year = cfg.display === "end" ? out[out.length - 1].end.getFullYear() : start.getFullYear();
    return { list: out, year: year };
  }
  function periodName(p, cfg, year) {
    return cfg.period === "Number by Quarter" ? "Q" + p.qp.q + " P" + p.qp.p + " " + year : "P" + p.n + " " + year;
  }

  function fiscalView() {
    var s = data.settings;
    var rows = '<div class="r"><span class="k">Fiscal Year Type</span>' + (s.fiscal_type === "custom" ? "Custom Fiscal Year" : "Standard Fiscal Year") + "</div>";
    if (s.fiscal_type === "custom") {
      rows += '<div class="r"><span class="k">Format</span>' + esc(s.fiscal_format) + "</div>" +
        '<div class="r"><span class="k">Start Date</span>' + esc(s.fiscal_start_day + " " + s.fiscal_start_month) + "</div>" +
        '<div class="r"><span class="k">Display Fiscal Year</span>' + (s.fiscal_display === "end" ? "Ending Year" : "Starting Year") + "</div>" +
        '<div class="r"><span class="k">Period display option</span>' + esc(s.fiscal_period_display) + "</div>";
    } else {
      rows += '<div class="r"><span class="k">Fiscal Year begins in</span>' + esc(s.fiscal_month) + "</div>";
    }
    rows += '<div class="r"><span class="k">Set by</span>' + (s.fiscal_set_by ? esc(s.fiscal_set_by) + " (" + esc(F.fmtDay(s.fiscal_set_at)) + ")" : "-") + "</div>";
    $(".tab_body").html('<div class="set_scroll"><div class="fy"><h3>Fiscal Year</h3><div class="fy_top"><p>A defined accounting period can be set to measure financial performance and reporting.</p><button type="button" class="btn green set_btn" id="fy_manage">Manage Fiscal Year</button></div><div class="fy_box">' + rows + "</div></div></div>");
    $("#fy_manage").on("click", fiscalForm);
  }

  function fiscalForm() {
    var s = data.settings;
    var cfg = {
      type: s.fiscal_type, month: s.fiscal_month, format: s.fiscal_format, day: +s.fiscal_start_day, startMonth: s.fiscal_start_month,
      display: s.fiscal_display, period: s.fiscal_period_display, surplus: +s.fiscal_surplus === 1
    };
    var initial = JSON.stringify(cfg);
    var $tb = $(".tab_body").html('<div class="fy_form"><div class="set_scroll"><div class="fy_form_head"><h3>Manage Fiscal Year</h3><button type="button" class="btn green set_btn" id="fy_cal" hidden>Preview in Calendar</button></div><div id="fy_fields"></div></div>' +
      '<div class="fy_foot"><button type="button" class="btn green set_btn" id="fy_save" disabled>Save</button><button type="button" class="btn set_btn" id="fy_cancel">Cancel</button></div></div>');
    function changed() { $("#fy_save").prop("disabled", JSON.stringify(cfg) === initial); }
    function maxDay() { return new Date(2023, D.MONTHS.indexOf(cfg.startMonth) + 1, 0).getDate(); }
    function draw() {
      var html = '<div class="frow"><span class="lbl">Fiscal Year Type</span><div class="field"><div class="radios"><label><input type="radio" name="fytype" value="standard"' + (cfg.type === "standard" ? " checked" : "") + '>Standard Fiscal Year</label><label><input type="radio" name="fytype" value="custom"' + (cfg.type === "custom" ? " checked" : "") + ">Custom Fiscal Year</label></div></div></div>";
      if (cfg.type === "standard") {
        html += '<div class="frow"><label>Fiscal Year begins in</label><div class="field"><div id="fy_month"></div></div></div>';
      } else {
        var f = formatById(cfg.format), pr = periods({ format: cfg.format, day: cfg.day, month: cfg.startMonth, display: cfg.display, period: cfg.period });
        var names = pr.list.map(function (p) { return periodName(p, cfg, pr.year); }), lines = [], i = 0;
        (f.quarters || [3, 3, 3, 3]).forEach(function (n) { lines.push(names.slice(i, i + n).join(", ")); i += n; });
        html += '<div class="frow"><label>Format</label><div class="field"><div id="fy_format"></div><div class="fy_desc"><b>' + esc(f.title) + "</b>" + f.lines.map(esc).join("<br>") + "</div></div></div>" +
          '<div class="frow"><label>Start Date</label><div class="field"><div class="two"><div id="fy_day"></div><div id="fy_smonth"></div></div></div></div>' +
          '<div class="fy_sec">Display Options</div>' +
          '<div class="frow"><span class="lbl">Display Fiscal Year Based on Q-YYYY</span><div class="field"><div class="radios"><label><input type="radio" name="fydisp" value="start"' + (cfg.display === "start" ? " checked" : "") + '>Starting Year</label><label><input type="radio" name="fydisp" value="end"' + (cfg.display === "end" ? " checked" : "") + ">Ending Year</label></div></div></div>" +
          '<div class="frow"><label>Period display option</label><div class="field"><div id="fy_period"></div><div class="fy_desc"><b>Preview</b>' + lines.map(esc).join("<br>") + "</div></div></div>" +
          '<div class="frow"><span class="lbl">Surplus week add-on option</span><div class="field"><p class="fy_note">Since each fiscal year in ' + esc(cfg.format) + " format will include only 364days, left out day in each year can be accumulated in 6th year and added as an extra week in any quarter or period.</p>" +
          '<label class="check_line"><input type="checkbox" id="fy_surplus"' + (cfg.surplus ? " checked" : "") + ">Add Surplus Week</label></div></div>";
      }
      var $f = $("#fy_fields").html(html);
      $("#fy_cal").prop("hidden", cfg.type !== "custom");
      $f.find("[name=fytype]").on("change", function () { cfg.type = this.value; draw(); changed(); });
      if (cfg.type === "standard") {
        F.select($f.find("#fy_month"), { options: D.MONTHS, value: cfg.month, search: true, onChange: function (v) { cfg.month = v; changed(); } });
      } else {
        F.select($f.find("#fy_format"), { options: D.FISCAL_FORMATS.map(function (x) { return x.id; }), value: cfg.format, search: true, onChange: function (v) { cfg.format = v; draw(); changed(); } });
        var days = [];
        for (var n = 1; n <= maxDay(); n++) days.push(String(n));
        F.select($f.find("#fy_day"), { options: days, value: String(cfg.day), search: true, onChange: function (v) { cfg.day = +v; draw(); changed(); } });
        F.select($f.find("#fy_smonth"), { options: D.MONTHS, value: cfg.startMonth, search: true, onChange: function (v) { cfg.startMonth = v; if (cfg.day > maxDay()) cfg.day = maxDay(); draw(); changed(); } });
        $f.find("[name=fydisp]").on("change", function () { cfg.display = this.value; draw(); changed(); });
        F.select($f.find("#fy_period"), { options: ["Number by Year", "Number by Quarter"], value: cfg.period, search: true, onChange: function (v) { cfg.period = v; draw(); changed(); } });
        $f.find("#fy_surplus").on("change", function () { cfg.surplus = this.checked; changed(); });
      }
    }
    draw();
    $("#fy_cancel").on("click", fiscalView);
    $("#fy_cal").on("click", function () {
      var pr = periods({ format: cfg.format, day: cfg.day, month: cfg.startMonth, display: cfg.display, period: cfg.period }), lastQ = 0, rows = "";
      pr.list.forEach(function (p) {
        if (p.qp.q !== lastQ) { lastQ = p.qp.q; rows += '<tr class="q"><td colspan="3">Quarter ' + p.qp.q + "</td></tr>"; }
        rows += "<tr><td>" + esc(periodName(p, cfg, pr.year)) + "</td><td>" + esc(fmtShort(p.start)) + "</td><td>" + esc(fmtShort(p.end)) + "</td></tr>";
      });
      var m = F.modal('<h3>Preview in Calendar</h3><p style="margin-bottom:12px">Fiscal year ' + pr.year + " in " + esc(cfg.format) + ' format</p><div class="cal_list"><table><thead><tr><th>Period</th><th>Start Date</th><th>End Date</th></tr></thead><tbody>' + rows + "</tbody></table></div>", "Close", { wide: true });
      m.$el.find(".m_cancel").remove();
      m.ok(function () { m.close(); });
    });
    $("#fy_save").on("click", function () {
      var $b = $(this).prop("disabled", true);
      var payload = cfg.type === "standard" ? { type: "standard", month: cfg.month } :
        { type: "custom", format: cfg.format, day: cfg.day, start_month: cfg.startMonth, display: cfg.display, period: cfg.period, surplus: cfg.surplus };
      F.api("fiscal_save", payload).then(function () {
        F.toast("Fiscal year updated");
        load().then(fiscalView);
      }, function () { $b.prop("disabled", false); });
    });
  }

  S.init("Organization Details", function () {
    return load().then(function () {
      render();
      $(window).on("hashchange", render);
    });
  });
})(jQuery, FSM, SETUP, SETTINGS_DATA);

});
