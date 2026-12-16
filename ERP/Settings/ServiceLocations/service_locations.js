// Setup > General > Service Locations
(function ($, F, S) {
  "use strict";

  var INFO = "Use service locations to store commonly used addresses that can be reused across multiple transactions records. Ensure consistency and save time by eliminating the need to re-enter the same address repeatedly.";
  var ART = '<svg viewBox="0 0 236 166" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">' +
    '<ellipse cx="128" cy="78" rx="62" ry="62" fill="#e8f6ee"/><circle cx="54" cy="18" r="4" stroke="#55617a" stroke-width="1.4"/><circle cx="62" cy="26" r="2.5" stroke="#55617a" stroke-width="1.4"/>' +
    '<circle cx="178" cy="14" r="3" stroke="#55617a" stroke-width="1.4"/><path d="M190 38c4-5 10-5 14 0" stroke="#55617a" stroke-width="1.4"/>' +
    '<rect x="62" y="30" width="112" height="84" rx="6" fill="#fff" stroke="#55617a" stroke-width="1.6"/><path d="M62 42h112" stroke="#55617a" stroke-width="1.6"/>' +
    '<path d="M74 54h24M74 66h22M74 78h26M74 90h20" stroke="#089949" stroke-width="3"/><path d="M108 52c10 0 14 8 22 6" stroke="#55617a" stroke-width="1.3" stroke-dasharray="3 3"/>' +
    '<rect x="132" y="58" width="16" height="56" fill="#fff" stroke="#55617a" stroke-width="1.5"/><rect x="148" y="48" width="16" height="66" fill="#fff" stroke="#55617a" stroke-width="1.5"/><path d="M164 66l10 6v42h-10" fill="#fff" stroke="#55617a" stroke-width="1.5"/>' +
    '<path d="M136 66h3M141 66h3M136 76h3M141 76h3M136 86h3M141 86h3M152 58h3M157 58h3M152 68h3M157 68h3M152 78h3M157 78h3M152 88h3M157 88h3M167 80h3M167 90h3" stroke="#55617a" stroke-width="1.5"/>' +
    '<path d="M110 132c-14-16-22-28-22-38a22 22 0 0 1 44 0c0 10-8 22-22 38z" fill="#e8f6ee" stroke="#55617a" stroke-width="1.6"/><circle cx="110" cy="94" r="9" fill="#089949"/>' +
    '<path d="M40 120c18-4 40 6 60 4" stroke="#55617a" stroke-width="1.2" stroke-dasharray="3 3"/></svg>';
  var rows = [];

  function esc(s) { return F.esc(s); }
  function address(r) {
    return [r.street1, r.street2, r.city, [r.state, r.zip].filter(Boolean).join(" "), r.country].filter(Boolean).join(", ");
  }
  function load() {
    return F.api("locations", {}, { get: true }).then(function (res) { rows = res.locations; });
  }

  function render() {
    if (!rows.length) {
      $("#page").html('<div class="set_card"><div class="sl_empty">' + ART + "<h3>Service Locations</h3><p>" + INFO + '</p><button type="button" class="btn green set_btn" id="sl_add">Create Service Location</button></div></div>');
      $("#sl_add").on("click", function () { form(null); });
      return;
    }
    $("#page").html('<div class="set_card"><div class="page_head"><div><h2>Service Locations</h2><p>' + INFO + '</p></div><div class="org_actions"><input class="inp sl_search" placeholder="Search Service Locations" aria-label="Search service locations"><button type="button" class="btn green set_btn" id="sl_add">Create Service Location</button></div></div>' +
      '<div class="set_scroll"><div class="set_table"><table><thead><tr><th>Address Name</th><th>Address</th><th>Geo Code</th><th></th></tr></thead><tbody></tbody></table><div class="si_none" hidden style="text-align:center">No Service Locations found</div></div></div></div>');
    function draw(term) {
      var list = rows.filter(function (r) { return !term || (r.name + " " + address(r)).toLowerCase().indexOf(term) >= 0; });
      $("#page tbody").html(list.map(function (r) {
        return '<tr data-id="' + r.location_id + '"><td>' + esc(r.name) + "</td><td>" + (esc(address(r)) || "--") + "</td><td>" +
          (r.latitude !== null ? '<a class="map_link" target="_blank" rel="noopener" href="https://www.openstreetmap.org/?mlat=' + encodeURIComponent(r.latitude) + "&mlon=" + encodeURIComponent(r.longitude) + '#map=15/' + encodeURIComponent(r.latitude) + "/" + encodeURIComponent(r.longitude) + '">' + esc(Number(r.latitude) + ", " + Number(r.longitude)) + "</a>" : "--") +
          '</td><td class="row_tools"><button type="button" class="edit" aria-label="Edit"><i class="bi bi-pencil"></i></button><button type="button" class="del" aria-label="Delete"><i class="bi bi-trash"></i></button></td></tr>';
      }).join(""));
      $("#page .si_none").prop("hidden", list.length > 0);
    }
    draw("");
    $(".sl_search").on("input", function () { draw(this.value.trim().toLowerCase()); });
    $("#sl_add").on("click", function () { form(null); });
    $("#page tbody").on("click", ".edit", function () {
      var id = $(this).closest("tr").data("id");
      form(rows.filter(function (r) { return +r.location_id === id; })[0]);
    }).on("click", ".del", function () {
      var id = $(this).closest("tr").data("id");
      var r = rows.filter(function (x) { return +x.location_id === id; })[0];
      F.confirm("Delete Service Location", "Are you sure you want to delete " + r.name + "?", "Delete", function () {
        F.api("location_delete", { id: id }).then(function () { F.toast("Service Location deleted"); load().then(render); });
      });
    });
  }

  function form(r) {
    var d = S.drawer(r ? "Edit Service Location" : "Create Service Location");
    var f = function (name, label, max) {
      return S.row(label, '<input class="inp' + (name === "name" ? " req" : "") + '" name="' + name + '" maxlength="' + max + '" value="' + esc(r ? r[name] : "") + '">');
    };
    d.$body.html(f("name", "Address Name", 120) + f("street1", "Street 1", 255) + f("street2", "Street 2", 255) + f("city", "City", 100) + f("state", "State", 100) + f("zip", "Zip Code", 20) + f("country", "Country", 100) +
      S.row("Geo Code", '<div class="geo"><input class="inp" name="latitude" type="number" step="any" placeholder="Latitude" value="' + (r && r.latitude !== null ? Number(r.latitude) : "") + '"><input class="inp" name="longitude" type="number" step="any" placeholder="Longitude" value="' + (r && r.longitude !== null ? Number(r.longitude) : "") + '"></div>' +
        '<div class="geo_map" id="geo_map"></div><div class="geo_hint">Click on the map to set the geo code.</div>'));
    var $b = d.$body;
    $b.find("[name=name]").trigger("focus");

    // map: OpenStreetMap through Leaflet, a click sets latitude and longitude
    var map = null, marker = null;
    if (window.L) {
      var lat = parseFloat($b.find("[name=latitude]").val()), lng = parseFloat($b.find("[name=longitude]").val());
      var has = !isNaN(lat) && !isNaN(lng);
      map = L.map($b.find("#geo_map")[0]).setView(has ? [lat, lng] : [22.5, 79], has ? 14 : 4);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap" }).addTo(map);
      var place = function (a, b, pan) {
        if (marker) marker.setLatLng([a, b]); else marker = L.marker([a, b]).addTo(map);
        if (pan) map.setView([a, b], Math.max(map.getZoom(), 12));
      };
      if (has) place(lat, lng);
      map.on("click", function (e) {
        place(e.latlng.lat, e.latlng.lng);
        $b.find("[name=latitude]").val(e.latlng.lat.toFixed(7));
        $b.find("[name=longitude]").val(e.latlng.lng.toFixed(7));
      });
      $b.find("[name=latitude], [name=longitude]").on("change", function () {
        var a = parseFloat($b.find("[name=latitude]").val()), o = parseFloat($b.find("[name=longitude]").val());
        if (!isNaN(a) && !isNaN(o) && a >= -90 && a <= 90 && o >= -180 && o <= 180) place(a, o, true);
      });
      setTimeout(function () { map.invalidateSize(); }, 250);
    } else {
      $b.find("#geo_map, .geo_hint").remove();
    }

    d.$save.on("click", function () {
      S.clearErrors($b);
      var v = function (n) { return $.trim($b.find("[name=" + n + "]").val()); };
      var payload = { id: r ? r.location_id : 0, name: v("name"), street1: v("street1"), street2: v("street2"), city: v("city"), state: v("state"), zip: v("zip"), country: v("country"), latitude: v("latitude"), longitude: v("longitude") };
      if (!payload.name) { S.showError($b.find("[name=name]"), "Address Name is mandatory"); $b.find("[name=name]").trigger("focus"); return; }
      d.$save.prop("disabled", true);
      F.api("location_save", payload).then(function () {
        d.close(); F.toast(r ? "Service Location updated" : "Service Location created"); load().then(render);
      }, function (res) {
        d.$save.prop("disabled", false);
        if (res && res.field && res.field !== "street1") {
          var $f = $b.find("[name=" + res.field + "]");
          if ($f.length) { $(".toast").remove(); S.showError($f, res.message); }
        }
      });
    });
  }

  S.init("Service Locations", function () { return load().then(render); });
})(jQuery, FSM, SETUP);
