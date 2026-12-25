<?php
// HTML head and shell opening markup loading CDN libraries from Assets/reference.txt.

declare(strict_types=1);

$opts = $GLOBALS['PAGE_OPTS'] ?? [];
$user = current_user();
$org = current_org();
$bodyClass = !empty($opts['is_setup']) ? 'setup-layout' : '';
$extraStyles = $opts['extra_styles'] ?? [];
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title><?= e($opts['title'] ?? 'Zoho FSM') ?></title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Albert+Sans:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css" rel="stylesheet">
  <link href="<?= e(app_asset_url('app.css')) ?>" rel="stylesheet">
  <?php foreach ($extraStyles as $cssHref): ?>
    <link href="<?= e($cssHref) ?>" rel="stylesheet">
  <?php endforeach; ?>
  <script>
    window.APP_CONFIG = {
      baseUrl: <?= json_encode(ERP_BASE_URL) ?>,
      erpBaseUrl: <?= json_encode(ERP_BASE_URL) ?>,
      csrfToken: <?= json_encode(csrf_token()) ?>,
      activeProfileId: <?= (int) ($user['profile_id'] ?? 1) ?>,
      userId: <?= (int) ($user['user_id'] ?? USER_ID) ?>,
      orgId: <?= (int) ($org['org_id'] ?? ORG_ID) ?>
    };
  </script>
  <script>window.FSM_ORG = <?= json_encode(['symbol' => org_settings()['currency_symbol'], 'timezone' => org_settings()['timezone']]) ?>;</script>
</head>
<body class="<?= e($bodyClass) ?>">
<div class="fsm-shell">
