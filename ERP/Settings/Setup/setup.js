// Setup index: the cards of every Setup section that is built
(function ($, S) {
  "use strict";

  var CARDS = [
    ["General", [
      ["Organization Details", "../Organization/organization.html"],
      ["Currency", "../Currency/currency.html"],
      ["Service Locations", "../ServiceLocations/service_locations.html"]
    ]]
  ];

  S.init(null, function () {
    var html = '<div class="si_wrap"><div class="si_head"><h1><i class="bi bi-gear"></i>Setup</h1>' +
      '<div class="si_search"><i class="bi bi-search"></i><input type="text" placeholder="Search" aria-label="Search settings"></div></div><div class="si_grid">';
    CARDS.forEach(function (c) {
      html += '<div class="si_card"><h3>' + S.esc(c[0]) + "</h3>" + c[1].map(function (l) {
        return '<a href="' + l[1] + '">' + S.esc(l[0]) + "</a>";
      }).join("") + "</div>";
    });
    html += '</div><div class="si_none" hidden>No results found</div></div>';
    $("#page").html(html);

    $(".si_search input").on("input", function () {
      var term = this.value.trim().toLowerCase(), any = false;
      $(".si_card").each(function () {
        var $c = $(this), title = $c.find("h3").text().toLowerCase(), hits = 0;
        $c.find("a").each(function () {
          var show = !term || title.indexOf(term) >= 0 || $(this).text().toLowerCase().indexOf(term) >= 0;
          $(this).toggle(show);
          if (show) hits++;
        });
        $c.toggle(hits > 0);
        if (hits) any = true;
      });
      $(".si_none").prop("hidden", any);
    }).trigger("focus");
  });
})(jQuery, SETUP);
