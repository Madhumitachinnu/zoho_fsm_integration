<?php
// Shared Attendance duration & summary recalculation helper.

declare(strict_types=1);

function recalculate_attendance_row(int $orgId, int $attendanceId): void
{
    $sessions = org_query(
        'SELECT * FROM attendance_sessions WHERE attendance_id = :aid AND org_id = :org_id ORDER BY check_in_time ASC',
        [':aid' => $attendanceId]
    )->fetchAll();

    if (empty($sessions)) {
        return;
    }

    $firstIn = $sessions[0]['check_in_time'];
    $lastOut = null;
    $isCheckedIn = 0;
    $actualSec = 0;

    foreach ($sessions as $s) {
        if ($s['check_out_time'] === null) {
            $isCheckedIn = 1;
        } else {
            if ($lastOut === null || strtotime($s['check_out_time']) > strtotime($lastOut)) {
                $lastOut = $s['check_out_time'];
            }
            $diff = strtotime($s['check_out_time']) - strtotime($s['check_in_time']);
            if ($diff > 0) {
                $actualSec += $diff;
            }
        }
    }

    // Working Duration = total span from First Check In to Last Check Out (or actualSec if single/open)
    $workingSec = $actualSec;
    if ($lastOut !== null) {
        $span = strtotime($lastOut) - strtotime($firstIn);
        if ($span > $workingSec) {
            $workingSec = $span;
        }
    }

    $status = $isCheckedIn ? 'Checked In' : 'Present';

    org_query(
        'UPDATE attendance
         SET first_check_in = :fi, last_check_out = :lo, is_checked_in = :ici, status = :st,
             working_duration_sec = :ws, actual_duration_sec = :as_sec, updated_at = NOW()
         WHERE attendance_id = :aid AND org_id = :org_id',
        [
            ':fi' => $firstIn,
            ':lo' => $lastOut,
            ':ici' => $isCheckedIn,
            ':st' => $status,
            ':ws' => $workingSec,
            ':as_sec' => $actualSec,
            ':aid' => $attendanceId,
        ]
    );
}
