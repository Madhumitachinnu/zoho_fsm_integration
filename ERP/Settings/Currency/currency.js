// Setup > General > Currency
(function ($, F, S, D) {
  "use strict";

  var SEPS = ["Period", "Comma", "Space"];
  var rows = [];

  function esc(s) { return F.esc(s); }
  function rate(v) { return Number(v).toFixed(9); }

  function load() {
    return F.api("currencies", {}, { get: true }).then(function (res) { rows = res.currencies; });
  }

  function render() {
    var body = rows.map(function (c) {
      var base = +c.is_base === 1;
      return '<tr data-id="' + c.currency_id + '"><td>' + esc(c.name + " - " + c.code) + (base ? '<span class="base"> (Base Currency)</span>' : "") + "</td><td>" + esc(D.currencySymbol(c.code)) + "</td><td>" + rate(c.exchange_rate) + "</td><td>" + esc(c.code) + '</td>' +
        '<td class="row_tools"><button type="button" class="edit" aria-label="Edit"><i class="bi bi-pencil"></i></button>' + (base ? "" : '<button type="button" class="del" aria-label="Delete"><i class="bi bi-trash"></i></button>') + "</td></tr>";
    }).join("");
    $("#page").html('<div class="set_card"><div class="page_head"><div><h2>Currency</h2><p>Manage your global business operations by setting up multiple currencies and their exchange rates over here. Currencies set up over here can be applied to your customer estimates and invoices.</p></div>' +
      '<div class="org_actions"><a class="help_q" href="https://www.zoho.com/fsm/help/" target="_blank" rel="noopener"><i class="bi bi-question-circle"></i>Help</a><button type="button" class="btn green set_btn" id="cur_add">Add Currency</button></div></div>' +
      '<div class="set_scroll"><div class="set_table"><table><thead><tr><th style="width:33%">Name</th><th style="width:20%">Symbol</th><th style="width:18%">Exchange Rate</th><th>ISO CODE</th><th class="row_tools"></th></tr></thead><tbody>' + body + "</tbody></table></div></div></div>");
    $("#cur_add").on("click", function () { form(null); });
    $("#page tbody").on("click", ".edit", function () {
      var id = $(this).closest("tr").data("id");
      form(rows.filter(function (r) { return +r.currency_id === id; })[0]);
    }).on("click", ".del", function () {
      var id = $(this).closest("tr").data("id");
      var c = rows.filter(function (r) { return +r.currency_id === id; })[0];
      F.confirm("Delete Currency", "Are you sure you want to delete " + c.name + " - " + c.code + "?", "Delete", function () {
        F.api("currency_delete", { id: id }).then(function () { F.toast("Currency deleted"); load().then(render); });
      });
    });
  }

  // c: row to edit, null to add
  function form(c) {
    var d = S.drawer(c ? "Edit Currency" : "Add Currency", c ? "Save" : "Create");
    var base = c && +c.is_base === 1;
    d.$body.html('<div class="dsec">Basic Information</div>' + (c ? "" : S.row("Currency", '<div id="f_cur"></div>')) + '<div id="cur_more"></div>');
    var $b = d.$body, cur = null, sels = {};
    function more() {
      var html = S.row("Exchange Rate", '<input class="inp req" name="rate" inputmode="decimal" maxlength="24" value="' + (c ? rate(c.exchange_rate) : "") + '"' + (base ? " readonly" : "") + ">") +
        S.row("Thousand Seperator", '<div id="f_ts"></div>') +
        S.row("Decimal Spaces", '<input class="inp req" name="places" inputmode="numeric" maxlength="1" value="' + (c ? c.decimal_places : "") + '">') +
        S.row("Decimal Seperator", '<div id="f_ds"></div>');
      $b.find("#cur_more").html(html);
      sels.ts = F.select($b.find("#f_ts"), { options: SEPS, value: c ? c.thousand_sep : null, required: true, search: true });
      sels.ds = F.select($b.find("#f_ds"), { options: SEPS, value: c ? c.decimal_sep : null, required: true, search: true });
      $b.find("[name=rate]").trigger("focus");
    }
    if (c) more();
    else {
      var have = rows.map(function (r) { return r.code; });
      var list = D.CURRENCIES.filter(function (x) { return have.indexOf(x.code) < 0; });
      cur = S.keyedSelect($b.find("#f_cur"), {
        items: list.map(function (x) { return { label: x.name, value: x.code }; }), search: true,
        onChange: function () { $b.find("#f_cur").closest(".field").find(".err").remove(); if (!$b.find("#cur_more").children().length) more(); }
      });
    }

    d.$save.on("click", function () {
      S.clearErrors($b);
      if (!c && !cur.get()) { S.showError(cur.$el, "Currency is mandatory"); return; }
      var $rate = $b.find("[name=rate]"), $places = $b.find("[name=places]"), bad = false;
      if (!$.trim($rate.val())) { S.showError($rate, "Exchange Rate is mandatory"); bad = true; }
      if (!sels.ts.get()) { S.showError(sels.ts.$el, "Thousand Seperator is mandatory"); bad = true; }
      if (!$.trim($places.val())) { S.showError($places, "Decimal Spaces is mandatory"); bad = true; }
      if (!sels.ds.get()) { S.showError(sels.ds.$el, "Decimal Seperator is mandatory"); bad = true; }
      if (bad) return;
      var code = c ? c.code : cur.get();
      var name = c ? c.name : D.CURRENCIES.filter(function (x) { return x.code === code; })[0].name;
      d.$save.prop("disabled", true);
      F.api("currency_save", { id: c ? c.currency_id : 0, code: code, name: name, rate: $.trim($rate.val()), thousand: sels.ts.get(), places: $.trim($places.val()), decimal: sels.ds.get() }).then(function () {
        d.close(); F.toast(c ? "Currency updated" : "Currency added"); load().then(render);
      }, function (res) {
        d.$save.prop("disabled", false);
        if (res && res.field) {
          var map = { code: cur ? cur.$el : $(), thousand: sels.ts.$el, decimal: sels.ds.$el };
          var $f = map[res.field] || $b.find("[name=" + res.field + "]");
          if ($f.length) { $(".toast").remove(); S.showError($f, res.message); }
        }
      });
    });
  }

  S.init("Currency", function () { return load().then(render); });
})(jQuery, FSM, SETUP, SETTINGS_DATA);
