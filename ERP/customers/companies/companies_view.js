// Client-side controller for Company Detail page.

(function ($) {
  'use strict';

  const listEp = window.APP_CONFIG.baseUrl + '/customers/companies/companies.php';
  const viewEp = window.APP_CONFIG.baseUrl + '/customers/companies/companies_view.php';
  const compId = $('#compViewRoot').data('companyId');

  $(function () {
    $('#btnViewEditComp').on('click', function () {
      bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('editCompDrawer')).show();
    });

    $('#editCompForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(listEp + '?action=save', $(this).serialize()).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Save failed', true));
    });

    $('#btnViewDeleteComp').on('click', function () {
      if (!confirm('Delete this company permanently?')) return;
      window.fsmPost(listEp + '?action=delete', { company_id: compId }).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.href = listEp;
      }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Delete failed', true));
    });

    $('#btnAddAddress').on('click', function () {
      $('#addrModalTitle').text('Add Address');
      $('#addrForm')[0].reset();
      $('#addrId').val('');
      bootstrap.Modal.getOrCreateInstance(document.getElementById('addrModal')).show();
    });

    $(document).on('click', '.btn-edit-addr', function () {
      const a = $(this).data('addr');
      $('#addrModalTitle').text('Edit Address');
      $('#addrId').val(a.address_id);
      $('#addrType').val(a.address_type);
      $('#addrName').val(a.address_name || '');
      $('#addrSt1').val(a.street_1 || '');
      $('#addrSt2').val(a.street_2 || '');
      $('#addrCity').val(a.city || '');
      $('#addrState').val(a.state || '');
      $('#addrZip').val(a.zip_code || '');
      $('#addrCountry').val(a.country || '');
      $('#addrTerr').val(a.territory_id || '');
      bootstrap.Modal.getOrCreateInstance(document.getElementById('addrModal')).show();
    });

    $('#addrForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(viewEp + '?action=save_address', $(this).serialize()).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed', true));
    });

    $(document).on('click', '.btn-del-addr', function () {
      if (!confirm('Delete this address?')) return;
      window.fsmPost(viewEp + '?action=delete_address', { company_id: compId, address_id: $(this).data('id') }).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      });
    });

    $('#compNoteForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(viewEp + '?action=save_note', $(this).serialize() + '&company_id=' + compId).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      });
    });

    $(document).on('click', '.btn-del-note', function () {
      window.fsmPost(viewEp + '?action=delete_note', { company_id: compId, note_id: $(this).data('id') }).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      });
    });

    $('#changeOwnerForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(viewEp + '?action=change_owner', $(this).serialize()).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed', true));
    });
  });
})(jQuery);
