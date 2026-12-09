"use client";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { isTimesheetMonth, timesheetStatusLabels } from "@/lib/timesheets";
import { formatVnDateOnly, formatVnDateTime } from "@/lib/vn-datetime";
import type { TimesheetRow, TimesheetSession } from "@/types/org-timesheet";

export const workMetrics = [
  { key: "sessions_count", label: "Buổi dạy" },
  { key: "substitute_sessions", label: "Buổi dạy thay" },
  { key: "taught_minutes", label: "Phút dạy" },
  { key: "attendance_sessions", label: "Buổi đã điểm danh" },
  { key: "live_sessions", label: "Buổi livestream" },
  { key: "live_minutes", label: "Phút livestream" },
] as const;

export function TimesheetMonthInput({
  month,
  max,
  onChange,
  disabled,
}: {
  month: string;
  max: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <Label className="flex w-fit items-center gap-2">
      Tháng
      <Input
        type="month"
        value={month}
        max={max}
        disabled={disabled}
        onChange={(event) => {
          const value = event.target.value;
          if (isTimesheetMonth(value) && value <= max) onChange(value);
        }}
        className="w-auto"
      />
    </Label>
  );
}

export function TimesheetRowStatus({ row }: { row: TimesheetRow }) {
  return (
    <div className="space-y-1">
      <Badge variant={row.status === "approved" ? "default" : "secondary"}>
        {row.persisted ? timesheetStatusLabels[row.status] : "Bản xem trước"}
      </Badge>
      {row.confirmed_at && (
        <p className="text-xs text-muted-foreground">
          Xác nhận {formatVnDateTime(row.confirmed_at)}
        </p>
      )}
      {row.approved_at && (
        <p className="text-xs text-muted-foreground">Duyệt {formatVnDateTime(row.approved_at)}</p>
      )}
    </div>
  );
}

export function TimesheetSessions({
  sessions,
  finalized,
}: {
  sessions: TimesheetSession[];
  finalized: boolean;
}) {
  return (
    <div className="space-y-3">
      {finalized && (
        <p className="text-sm text-muted-foreground">
          Chi tiết lấy từ lịch dạy hiện tại và có thể khác số liệu đã duyệt hoặc đã khoá.
        </p>
      )}
      {sessions.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          Tháng này chưa có buổi dạy theo lớp.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Lớp</TableHead>
              <TableHead>Ngày và giờ</TableHead>
              <TableHead className="text-right">Số phút</TableHead>
              <TableHead>Loại buổi</TableHead>
              <TableHead>Điểm danh</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sessions.map((session) => (
              <TableRow key={session.session_id}>
                <TableCell className="font-medium">{session.class_name}</TableCell>
                <TableCell className="whitespace-nowrap">
                  {formatVnDateOnly(session.date)}
                  <br />
                  {session.start_time.slice(0, 5)} – {session.end_time.slice(0, 5)}
                </TableCell>
                <TableCell className="text-right tabular-nums">{session.minutes}</TableCell>
                <TableCell>{session.is_substitute ? "Dạy thay" : "Dạy chính"}</TableCell>
                <TableCell>{session.attendance_recorded ? "Đã ghi" : "Chưa ghi"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
