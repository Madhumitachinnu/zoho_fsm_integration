<?php
// Reusable empty state partial matching Zoho FSM's centered "No Records Found" placeholder.

declare(strict_types=1);

function render_empty_state(string $message = 'No Records Found', string $icon = 'bi-window-x'): void
{
    echo '<div class="d-flex flex-column align-items-center justify-content-center text-center py-5 px-3">'
       . '<div class="rounded-circle bg-light border d-flex align-items-center justify-content-center mb-3" style="width:72px;height:72px;color:#94a3b8;font-size:28px;">'
       . '<i class="bi ' . e($icon) . '"></i>'
       . '</div>'
       . '<div style="font-size:14px;color:#55617a;">' . e($message) . '</div>'
       . '</div>';
}
