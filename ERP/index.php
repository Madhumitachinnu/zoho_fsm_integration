<?php
// ERP entry point redirecting to Home > Dashboard using ERP_BASE_URL.

declare(strict_types=1);

require_once __DIR__ . '/../DB/config.php';

header('Location: ' . ERP_BASE_URL . '/home/dashboard/dashboard.php');
exit;
