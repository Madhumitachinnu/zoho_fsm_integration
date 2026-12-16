// Catalog & Pricing > Price Books
(function ($) {
  "use strict";
  var F = window.FSM, esc = F.esc;
  var $page = $("#page");
  var TITLE = "Price Books";
  var data = { books: [], items: [] };
  var listApi = null, listShown = false, tab = "Overview";
  var ROUNDING = ["No Rounding", "Nearest Whole Number", "0.99", "0.50", "0.49", "Decimal Places"];
  var PER_PAGE = 10;

  function load() {
    return F.api("books", {}, { get: true }).then(function (res) { data = { books: res.books, items: res.items }; });
  }
  function person() { return '<span class="person">' + F.avatar("sm") + "<span>" + esc(F.user().full_name) + "</span></span>"; }
  function owner() { return F.user().full_name; }
  function col(key, label, val, extra) { return $.extend({ key: key, label: label, val: val }, extra || {}); }
  var COLUMNS = [
    col("name", "Price Book Name", function (r) { return r.name; }),
    col("is_active", "Is Active", function (r) { return r.is_active == 1 ? "Selected" : "Not Selected"; }, {
      options: ["Selected", "Not Selected"], single: true,
      html: function (r) { return r.is_active == 1 ? '<span class="pill_active">Active</span>' : '<span class="pill_inactive">Inactive</span>'; }
    }),
    col("type", "Price Book Type", function (r) { return r.type; }),
    col("created_by", "Created By", owner, { html: person }),
    col("created_at", "Created Time", function (r) { return F.fmtDate(r.created_at); }, { sortVal: function (r) { return r.created_at; } }),
    col("currency", "Currency", function () { return F.user().currency || "INR"; }, { hidden: true }),
    col("modified_by", "Modified By", owner, { hidden: true, html: person }),
    col("modified_at", "Modified Time", function (r) { return F.fmtDate(r.modified_at); }, { hidden: true, sortVal: function (r) { return r.modified_at; } }),
    col("owner", "PriceBooks Owner", owner, { hidden: true, html: person }),
    col("scheme", "Pricing Scheme", function (r) { return r.type === "Individual Items" ? r.pricing_scheme : ""; }, { hidden: true }),
    col("description", "Description", function (r) { return r.description || ""; }, { hidden: true })
  ];

  function views() {
    return [
      { label: "Active Price Books", test: function (r) { return r.is_active == 1; } },
      { label: "All Price Books", test: function () { return true; } },
      { label: "Inactive Price Books", test: function (r) { return r.is_active != 1; } }
    ];
  }

  function showList() {
    F.crumb(TITLE);
    listShown = true;
    if (!data.books.length) {
      listApi = null;
      $page.html('<div class="empty"><button type="button" class="link help_link">Help <i class="bi bi-question-circle"></i></button><div class="empty_box"><img src="../../../Assets/CataloguePricing/price-books-empty.svg" alt=""><div class="empty_text"><h1>Price Books</h1><p>Easily manage pricing for your services and parts. Apply global markups or markdowns, or set custom prices for individual items. Price Books help you maintain consistency, control margins, and speed up billing across all your field operations.</p><div class="empty_actions"><button type="button" class="btn green e_create">Create Price Book</button></div></div></div></div>');
      $page.find(".e_create").on("click", function () { bookForm(null); });
      $page.find(".help_link").on("click", function () { F.notBuilt("Help"); });
      return;
    }
    if (listApi) { listApi.draw(); return; }
    listApi = F.list($page, {
      key: "books", title: TITLE, id: "price_book_id", columns: COLUMNS, view: "All Price Books",
      rows: function () { return data.books; }, views: views,
      simple: ["name", "is_active"],
      filterFields: ["is_active", "name", "created_by", "created_at", "currency", "modified_by", "modified_at", "type", "owner", "scheme"],
      createHtml: '<button type="button" class="btn green l_create">Create</button>',
      bindCreate: function ($top) { $top.find(".l_create").on("click", function () { bookForm(null); }); },
      open: function (r) { tab = "Overview"; location.hash = "#/view/" + r.price_book_id; },
      remove: function (ids) {
        return F.api("book_delete", { ids: ids }).then(function () {
          return load().then(function () {
            F.toast(ids.length > 1 ? "Records deleted successfully." : "Record deleted successfully.");
            if (!data.books.length) showList();
          });
        });
      }
    });
  }

  /* ---------- create / edit ---------- */
  function bookForm(src) {
    var b = src ? src.book : {};
    var d = F.drawer(src ? "Edit Price Book" : "Create Price Book");
    var type = b.type || "All Items";
    var scheme = b.pricing_scheme || "Unit Pricing";
    var discount = b.include_discount == 1;
    var dir = b.percent_type || "Markup";
    var round = src && b.type === "All Items" ? b.round_off : "";
    var places = String(b.decimal_places || 1);
    // one group per product; unit pricing uses the first range only
    var groups = [], page = 1;
    function range(r) {
      return { start: r && r.start_qty != null ? String(Number(r.start_qty)) : "", end: r && r.end_qty != null ? String(Number(r.end_qty)) : "", rate: r ? String(Number(r.custom_rate)) : "", discount: r ? String(Number(r.discount)) : "" };
    }
    if (src) src.rows.forEach(function (r) {
      var g = groups.filter(function (x) { return x.id == r.item_id; })[0];
      if (!g) { g = { id: r.item_id, ranges: [] }; groups.push(g); }
      g.ranges.push(range(r));
    });

    d.$body.addClass("pb_form").html('<div class="sec_title">Price Books Information</div>' +
      '<div class="row"><label>Price Book Name</label><div class="field"><input class="inp req f_name" maxlength="255"><div class="err e_name" hidden></div></div></div>' +
      '<div class="row"><label>Description</label><div class="field"><textarea class="inp f_desc"></textarea></div></div>' +
      '<div class="row"><label>Price Book Type</label><div class="field wide"><div class="type_cards"><button type="button" class="type_card" data-t="All Items"><b>All Items</b><small>Mark up or mark down the rates of all items</small><i class="bi bi-check-circle-fill"></i></button><button type="button" class="type_card" data-t="Individual Items"><b>Individual Items</b><small>Customize the rate of each item</small><i class="bi bi-check-circle-fill"></i></button></div></div></div>' +
      '<div class="variant"></div>');
    var $b = d.$body, $v = $b.find(".variant");
    $b.find(".f_name").val(b.name || "");
    $b.find(".f_desc").val(b.description || "");
    var pct = src && b.type === "All Items" ? String(Number(b.percentage)) : "";
    function drawType() {
      $b.find(".type_card").each(function () { $(this).toggleClass("on", $(this).data("t") === type); });
      if (type === "All Items") drawAll(); else drawIndividual();
    }
    $b.find(".type_card").on("click", function () { type = $(this).data("t"); drawType(); });

    function drawAll() {
      $v.html('<div class="row"><label>Percentage</label><div class="field"><div class="pct"><div class="dir"></div><input class="f_pct" inputmode="decimal"><em>%</em></div><div class="err e_pct" hidden></div></div></div>' +
        '<div class="row"><label>Round Off To</label><div class="field"><div class="w_round"></div><div class="err e_round" hidden></div><div class="examples"><button type="button" class="link view_ex">View Examples</button></div></div></div>' +
        '<div class="row places"><label>Decimal Places</label><div class="field"><div class="w_places"></div></div></div>');
      F.select($v.find(".dir"), { options: ["Markup", "Markdown"], value: dir, onChange: function (x) { dir = x; } });
      $v.find(".f_pct").val(pct).on("input", function () { pct = this.value; });
      F.select($v.find(".w_round"), { options: ROUNDING, value: round || null, search: true, required: true, onChange: function (x) { round = x; $v.find(".places").toggle(x === "Decimal Places"); } });
      F.select($v.find(".w_places"), { options: ["1", "2", "3", "4", "5", "6"], value: places, required: true, onChange: function (x) { places = x; } });
      $v.find(".places").toggle(round === "Decimal Places");
      $v.find(".view_ex").on("click", function () {
        var rows = [["Never Mind", "1000.678", "1000.678"], ["Nearest Whole No", "1000.678", "1001"], ["0.99", "1000.678", "1000.99"], ["0.50", "1000.678", "1000.50"], ["0.49", "1000.678", "1000.49"], ["Decimal Places", "--", "--"]];
        var $p = F.menu($(this), [{ label: "", keep: true, html: '<table class="ex_tbl"><caption>Rounding Examples</caption><thead><tr><th>Round Off No</th><th>Input Value</th><th>Round Value</th></tr></thead><tbody>' + rows.map(function (r) { return "<tr><td>" + r.join("</td><td>") + "</td></tr>"; }).join("") + "</tbody></table>" }]);
        $p.find(".pop_item").css({ padding: 0, background: "none", cursor: "default" });
      });
    }

    function itemName(id) {
      var it = data.items.filter(function (x) { return x.item_id == id; })[0];
      return it ? it.name : "";
    }
    function labels() {
      // product names are not unique, so repeated names get a numbered label
      var seen = {}, out = {};
      data.items.forEach(function (it) {
        seen[it.name] = (seen[it.name] || 0) + 1;
        out[it.item_id] = seen[it.name] > 1 ? it.name + " (" + seen[it.name] + ")" : it.name;
      });
      return out;
    }
    function drawIndividual() {
      var vol = scheme === "Volume Pricing";
      var pages = Math.max(1, Math.ceil(groups.length / PER_PAGE));
      if (page > pages) page = pages;
      $v.html('<div class="row"><label>Pricing Scheme</label><div class="field wide"><div class="pills"><button type="button" class="pill" data-s="Unit Pricing">Unit Pricing</button><button type="button" class="pill" data-s="Volume Pricing">Volume Pricing</button><i class="tip bi bi-info-circle" title="Choose Unit Pricing for a flat rate per unit, or Volume Pricing to apply tiered rates based on quantity ranges."></i></div></div></div>' +
        '<div class="row"><label>Discount</label><div class="field wide"><label class="check_line"><input type="checkbox" class="f_disc"> I want to include discount percentage for the items' + (discount ? ' <i class="tip bi bi-info-circle" title="When a price list is applied, the discount percentage will be applied only if discount is enabled at the line-item level."></i>' : "") + '</label></div></div>' +
        '<div class="pb_sec"><h4>Service &amp; Parts Pricing</h4><span class="pb_pages"></span></div>' +
        '<div class="pb_tbl_wrap"><table class="pb_tbl"><thead><tr><th>Service / Parts</th><th>Sales Rate</th>' + (vol ? "<th>Start Quantity</th><th>End Quantity</th>" : "") + "<th>Custom Rate</th>" + (discount ? "<th>Discount (%)</th>" : "") + '<th></th></tr></thead><tbody></tbody></table></div>' +
        '<div class="err pb_err" hidden></div><button type="button" class="link pb_add"><i class="bi bi-plus-lg"></i> Add New Product</button>');
      $v.find(".pill").each(function () { $(this).toggleClass("on", $(this).data("s") === scheme); }).on("click", function () { scheme = $(this).data("s"); drawIndividual(); });
      $v.find(".f_disc").prop("checked", discount).on("change", function () { discount = this.checked; drawIndividual(); });
      var $pg = $v.find(".pb_pages");
      if (pages > 1 || src) {
        $pg.html('<span class="pager" style="display:inline-flex;margin-right:12px"><button type="button" class="prev" aria-label="Previous page"><i class="bi bi-chevron-left"></i></button><span class="num"></span><button type="button" class="next" aria-label="Next page"><i class="bi bi-chevron-right"></i></button></span>');
        $pg.find(".num").text(page);
        $pg.find(".prev").prop("disabled", page <= 1).on("click", function () { page--; drawIndividual(); });
        $pg.find(".next").prop("disabled", page >= pages).on("click", function () { page++; drawIndividual(); });
      }
      $('<button type="button" class="link"><i class="bi bi-plus-lg"></i> Add New Page</button>').prop("disabled", groups.length < pages * PER_PAGE).appendTo($pg).on("click", function () {
        groups.push({ id: null, ranges: [range()] }); page = Math.ceil(groups.length / PER_PAGE); drawIndividual();
      });
      var $tb = $v.find("tbody"), cols = 4 + (vol ? 2 : 0) + (discount ? 1 : 0);
      if (!groups.length) $tb.append('<tr class="empty_row"><td colspan="' + cols + '">No services or parts added yet!</td></tr>');
      var names = labels();
      groups.slice((page - 1) * PER_PAGE, page * PER_PAGE).forEach(function (g) {
        var ranges = vol ? g.ranges : g.ranges.slice(0, 1);
        ranges.forEach(function (r, ri) {
          var $tr = $('<tr><td class="prod"></td><td class="rate"></td>' + (vol ? '<td><input class="inp q_start" inputmode="decimal"></td><td><input class="inp q_end" inputmode="decimal"></td>' : "") + '<td><span class="money"><em></em><input class="q_rate" inputmode="decimal"></span></td>' + (discount ? '<td><input class="inp q_disc" inputmode="decimal"></td>' : "") + '<td><button type="button" class="rm" aria-label="Remove line"><i class="bi bi-dash-circle"></i></button></td></tr>');
          if (!ri) {
            var taken = groups.filter(function (x) { return x !== g && x.id; }).map(function (x) { return String(x.id); });
            var opts = data.items.filter(function (it) { return taken.indexOf(String(it.item_id)) < 0; }).map(function (it) { return names[it.item_id]; });
            if (g.id) {
              var $chip = $('<span class="tag"><span></span><i class="bi bi-x"></i></span>');
              $chip.find("span").text(itemName(g.id));
              $chip.find("i").on("click", function () { g.id = null; drawIndividual(); });
              $tr.find(".prod").append($chip).css("padding-top", 11);
            } else {
              F.select($tr.find(".prod"), { options: opts, placeholder: "Search Service / Parts", search: true, onChange: function (n) {
                for (var id in names) if (names[id] === n) g.id = id;
                drawIndividual();
              } });
            }
            var it = data.items.filter(function (x) { return x.item_id == g.id; })[0];
            $tr.find(".rate").text(it ? F.money(it.unit_price) : "");
          }
          $tr.find(".money em").text(F.symbol());
          $tr.find(".q_rate").val(r.rate).on("input", function () { r.rate = this.value; });
          $tr.find(".q_start").val(r.start).on("input", function () { r.start = this.value; });
          $tr.find(".q_end").val(r.end).on("input", function () { r.end = this.value; });
          $tr.find(".q_disc").val(r.discount).on("input", function () { r.discount = this.value; });
          $tr.find(".rm").on("click", function () {
            if (vol && g.ranges.length > 1) g.ranges.splice(ri, 1); else groups.splice(groups.indexOf(g), 1);
            drawIndividual();
          });
          $tb.append($tr);
        });
        if (vol) {
          var $add = $('<tr class="range_add"><td colspan="2"></td><td colspan="' + (cols - 2) + '"><button type="button" class="link"><i class="bi bi-plus-lg"></i> Add New Range</button></td></tr>');
          $add.find("button").on("click", function () { g.ranges.push(range()); drawIndividual(); });
          $tb.append($add);
        }
      });
      $v.find(".pb_add").on("click", function () {
        groups.push({ id: null, ranges: [range()] }); page = Math.ceil(groups.length / PER_PAGE); drawIndividual();
      });
    }
    drawType();

    function showErr(sel, msg) {
      var $e = $b.find(sel).text(msg).prop("hidden", false);
      $e[0].scrollIntoView({ block: "nearest" });
    }
    d.$save.on("click", function () {
      $b.find(".err").prop("hidden", true);
      var name = $b.find(".f_name").val().trim(), ok = true;
      if (!name) { showErr(".e_name", "Price Book Name is mandatory"); ok = false; }
      var payload = { id: src ? b.price_book_id : 0, name: name, description: $b.find(".f_desc").val(), type: type };
      if (type === "All Items") {
        var p = pct.trim();
        if (p === "") { showErr(".e_pct", "Percentage is mandatory"); ok = false; }
        else if (isNaN(p) || Number(p) < 0 || (dir === "Markdown" && Number(p) > 100)) { showErr(".e_pct", "Please enter a valid percentage"); ok = false; }
        if (!round) { showErr(".e_round", "Round Off To is mandatory"); ok = false; }
        $.extend(payload, { percent_type: dir, percentage: p, round_off: round, decimal_places: places });
      } else {
        var vol = scheme === "Volume Pricing", rows = [], msg = "";
        if (!groups.length) msg = "Add at least one service or part";
        groups.forEach(function (g) {
          if (!g.id) { msg = msg || "Select a service or part in every line"; return; }
          var seen = [];
          (vol ? g.ranges : g.ranges.slice(0, 1)).forEach(function (r) {
            if (r.rate.trim() === "" || isNaN(r.rate) || Number(r.rate) < 0) msg = msg || "Enter a valid custom rate for " + itemName(g.id);
            if (discount && r.discount.trim() !== "" && (isNaN(r.discount) || r.discount < 0 || r.discount > 100)) msg = msg || "Discount should be between 0 and 100";
            if (vol) {
              var s = Number(r.start), e = Number(r.end);
              if (r.start.trim() === "" || r.end.trim() === "" || isNaN(s) || isNaN(e) || s < 0) msg = msg || "Enter the start and end quantity for " + itemName(g.id);
              else if (e < s) msg = msg || "End Quantity should be greater than Start Quantity";
              else if (seen.some(function (x) { return s <= x[1] && e >= x[0]; })) msg = msg || "Quantity ranges of an item cannot overlap";
              seen.push([s, e]);
            }
            rows.push({ item_id: g.id, start_qty: r.start, end_qty: r.end, custom_rate: r.rate, discount: r.discount });
          });
        });
        if (msg) { showErr(".pb_err", msg); ok = false; }
        $.extend(payload, { pricing_scheme: scheme, include_discount: discount ? 1 : 0, rows: rows });
      }
      if (!ok) return;
      d.$save.prop("disabled", true);
      F.api("book_save", payload).then(function (res) {
        d.close();
        F.toast("Price Book " + (src ? "updated" : "created") + " successfully.");
        var wasEmpty = !listApi;
        load().then(function () {
          if (wasEmpty) showList(); else listApi.draw();
          if (location.hash === "#/view/" + res.id) route(); else { tab = "Overview"; location.hash = "#/view/" + res.id; }
        });
      }, function () { d.$save.prop("disabled", false); });
    });
  }

  /* ---------- record drawer ---------- */
  function kv(icon, label, value) {
    return '<div class="pv_kv"><div class="k"><i class="bi ' + icon + '"></i>' + label + '</div><div class="v">' + value + "</div></div>";
  }
  function showBook(res) {
    var b = res.book, u = F.user();
    var d = F.drawer("Price Book");
    d.$el.addClass("pb_view");
    d.$el.find(".x").on("click", function () { history.replaceState(null, "", "#/"); });
    d.$el.on("mousedown", function (e) {
      if (e.target === this) { d.close(); history.replaceState(null, "", "#/"); }
    });
    d.$body.html('<div class="pv_head"><div style="min-width:0"><div class="nm"></div><div class="own"><i class="bi bi-award"></i>' + esc(u.full_name) + '</div></div><span class="split"><button type="button" class="btn green b_edit">Edit</button><button type="button" class="btn green b_more" aria-label="More actions"><i class="bi bi-caret-down-fill"></i></button></span></div><div class="pv_tabs"></div><div class="pv_body"></div>');
    d.$body.find(".nm").text(b.name);
    d.$body.find(".b_edit").on("click", function () { bookForm(res); });
    d.$body.find(".b_more").on("click", function () {
      F.menu($(this).parent(), [
        { label: "Delete", fn: function () {
          F.confirm("Confirm Delete", "Are you sure to delete this record?", "Delete", function () {
            F.api("book_delete", { ids: [b.price_book_id] }).then(load).then(function () {
              F.toast("Price Book deleted successfully.");
              if (!data.books.length) listApi = null;
              location.hash = "#/";
            });
          });
        } },
        { label: b.is_active == 1 ? "Mark as Inactive" : "Mark as Active", fn: function () {
          F.api("book_active", { id: b.price_book_id }).then(load).then(function () {
            F.toast("Price Book marked as " + (b.is_active == 1 ? "inactive." : "active."));
            if (listApi) listApi.draw();
            route();
          });
        } }
      ], { align: "right" });
    });
    var individual = b.type === "Individual Items";
    if (!individual) tab = "Overview";
    function drawTab() {
      var $t = d.$body.find(".pv_tabs").empty();
      (individual ? ["Overview", "Services and parts"] : ["Overview"]).forEach(function (n) {
        $('<button type="button" class="pv_tab"></button>').text(n).toggleClass("on", n === tab).appendTo($t).on("click", function () { tab = n; drawTab(); });
      });
      var $p = d.$body.find(".pv_body").empty();
      if (tab === "Overview") {
        var info = kv("bi-toggle-on", "Is Active", b.is_active == 1 ? "true" : "false") + kv("bi-journal-bookmark", "Price Book Type", esc(b.type));
        if (individual) info += kv("bi-sliders", "Pricing Scheme", esc(b.pricing_scheme));
        else {
          info += kv("bi-percent", "Percentage", esc(b.percent_type + " " + Number(b.percentage) + " %"));
          info += kv("bi-bullseye", "Round Off To", esc(b.round_off + (b.round_off === "Decimal Places" ? " (" + b.decimal_places + ")" : "")));
        }
        if (b.description) info += kv("bi-text-left", "Description", esc(b.description));
        var who = function (when) { return '<span class="g">' + esc(u.full_name) + "</span><small>on " + F.fmtDate(when) + "</small>"; };
        $p.html('<div class="pv_card"><h4>Price Books Information</h4>' + info + '</div><div class="pv_card"><h4>Other Information</h4>' +
          kv("bi-person", "Owner", '<span class="g">' + esc(u.full_name) + "</span><small>" + esc(u.email) + "</small>") + kv("bi-person-plus", "Created By", who(b.created_at)) + kv("bi-person-gear", "Modified By", who(b.modified_at)) + "</div>");
      } else drawRows($p);
    }
    function drawRows($p) {
      var vol = b.pricing_scheme === "Volume Pricing", disc = b.include_discount == 1, page = 1;
      var pages = Math.max(1, Math.ceil(res.rows.length / PER_PAGE));
      function draw() {
        $p.html('<div class="pv_tools"><button type="button" class="link add"><i class="bi bi-plus-lg"></i> Add New Page</button><button type="button" class="btn edit">Edit</button></div><div class="pb_tbl_wrap"><table class="pb_tbl pv_tbl"><thead><tr><th>Service / Parts</th><th>Sales Rate</th>' + (vol ? "<th>Start Quantity</th><th>End Quantity</th>" : "") + "<th>Custom Rate</th>" + (disc ? '<th>Discount (%) <i class="tip bi bi-info-circle" title="When a price list is applied, the discount percentage will be applied only if discount is enabled at the line-item level."></i></th>' : "") + '</tr></thead><tbody></tbody></table></div><div class="pv_foot"><span>Total records : ' + res.rows.length + '</span><span class="pager"><button type="button" class="prev" aria-label="Previous page"><i class="bi bi-chevron-left"></i></button><span class="num">' + page + '</span><button type="button" class="next" aria-label="Next page"><i class="bi bi-chevron-right"></i></button></span></div>');
        var $tb = $p.find("tbody");
        if (!res.rows.length) $tb.append('<tr class="empty_row"><td colspan="6">No services or parts added yet!</td></tr>');
        res.rows.slice((page - 1) * PER_PAGE, page * PER_PAGE).forEach(function (r) {
          var cells = [r.name, F.money(r.unit_price)];
          if (vol) cells.push(Number(r.start_qty), Number(r.end_qty));
          cells.push(F.money(r.custom_rate));
          if (disc) cells.push(Number(r.discount));
          $tb.append("<tr>" + cells.map(function (c) { return "<td>" + esc(c) + "</td>"; }).join("") + "</tr>");
        });
        $p.find(".add, .edit").on("click", function () { bookForm(res); });
        $p.find(".prev").prop("disabled", page <= 1).on("click", function () { page--; draw(); });
        $p.find(".next").prop("disabled", page >= pages).on("click", function () { page++; draw(); });
      }
      draw();
    }
    drawTab();
  }

  /* ---------- routing ---------- */
  function route() {
    F.closeMenu();
    $(".drawer_wrap, .modal_wrap").remove();
    var m = /^#\/view\/(\d+)$/.exec(location.hash);
    if (!listShown || !listApi || !m) showList();
    if (m) {
      F.api("book", { id: m[1] }, { get: true }).then(showBook, function () { history.replaceState(null, "", "#/"); });
    }
  }

  F.init(TITLE, function () {
    load().then(function () {
      $(window).on("hashchange", route);
      route();
    });
  });
})(jQuery);
