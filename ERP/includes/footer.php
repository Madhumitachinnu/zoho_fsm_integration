<?php
// Persistent bottom bar, toast container, and CDN JS scripts.

declare(strict_types=1);

$extraScripts = $GLOBALS['PAGE_EXTRA_SCRIPTS'] ?? [];
?>
</div><!-- /.fsm-main-wrap -->
</div><!-- /.fsm-shell -->

<footer class="fsm-bottombar">
  <div class="d-flex align-items-center gap-2">
    <span class="fsm-bottom-item"><i class="bi bi-pin-angle"></i> My Pins</span>
    <span class="fsm-bottom-item"><i class="bi bi-chat-left-text"></i> Chats</span>
    <span class="fsm-bottom-item"><i class="bi bi-person-lines-fill"></i> Contacts</span>
  </div>
  <div class="d-flex align-items-center gap-2">
    <span class="fsm-bottom-item" title="Quick Tools"><i class="bi bi-grid"></i></span>
    <span class="fsm-bottom-item" title="Announcements"><i class="bi bi-megaphone"></i></span>
    <span class="fsm-bottom-item" title="Feedback"><i class="bi bi-file-text"></i></span>
  </div>
</footer>

<div class="toast-container position-fixed bottom-0 end-0 p-3 mb-4" id="fsmToastContainer" style="z-index:1080;"></div>

<script src="https://code.jquery.com/jquery-3.7.1.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
<script src="<?= e(app_asset_url('app.js')) ?>"></script>
<?php foreach ($extraScripts as $src): ?>
  <script src="<?= e($src) ?>"></script>
<?php endforeach; ?>
</body>
</html>
