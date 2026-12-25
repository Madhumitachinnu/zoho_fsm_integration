// Landing page: the first page a visitor sees.
// The markup lives in landing_page.html, this file only fills in the year of the footer.

$(function () {
  $("#year").text(new Date().getFullYear());
});
