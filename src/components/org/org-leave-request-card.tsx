"use client";

import { useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useDecideOrgLeaveRequest } from "@/hooks/queries/use-org-leave-requests";
import { formatVnDateOnly, formatVnDateTime } from "@/lib/vn-datetime";
import { ORG_LEAVE_STATUS_LABEL, type OrgLeaveRequest } from "@/services/org-leave-request.service";
import type { OrgTeacher } from "@/services/org-facility.service";

const NOTE_MAX = 1000;
/** Radix SelectItem không nhận value rỗng: "không chỉ định" dùng giá trị này. */
const NONE = "__none__";

const STATUS_BADGE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200",
  approved: "bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-200",
  rejected: "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-200",
  cancelled: "bg-muted text-foreground/80",
};

interface OrgLeaveRequestCardProps {
  request: OrgLeaveRequest;
  /** Giảng viên của tổ chức, làm người dạy thay. Rỗng (không tải được) thì chỉ duyệt theo người giảng viên đã đề xuất. */
  teachers: OrgTeacher[];
}

/**
 * Một đơn xin nghỉ của giảng viên: buổi, người xin, lý do; khi còn chờ thì chọn người dạy thay (mặc định người giảng viên đã
 * đề xuất, không chọn được chính người xin nghỉ), ghi chú và Duyệt / Từ chối (từ chối bắt buộc ghi chú).
 */
export function OrgLeaveRequestCard({ request: r, teachers }: OrgLeaveRequestCardProps) {
  const decide = useDecideOrgLeaveRequest();
  const [note, setNote] = useState("");
  const [substitute, setSubstitute] = useState(r.substitute_teacher_id ?? "");
  const busy = decide.isPending;
  const candidates = teachers.filter((t) => t.id !== r.teacher_id);
  const submit = (decision: "approve" | "reject") =>
    decide.mutate({ requestId: r.id, decision, note, substituteTeacherId: decision === "approve" ? substitute : undefined });

  return (
    <li className="rounded-lg border bg-card p-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-foreground">
            {r.teacher_name || "Giảng viên"} · {r.class_name} · Buổi {r.session_number}
          </p>
          <p className="text-muted-foreground">
            {formatVnDateOnly(r.session_date)} · {r.start_time.slice(0, 5)}–{r.end_time.slice(0, 5)} · gửi lúc {formatVnDateTime(r.created_at)}
          </p>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[r.status] ?? ""}`}>
          {ORG_LEAVE_STATUS_LABEL[r.status] ?? r.status}
        </span>
      </div>
      <p className="mt-2 whitespace-pre-line text-foreground">Lý do: {r.reason}</p>
      {r.substitute_teacher_name && r.status !== "pending" && <p className="mt-1 text-foreground/85">Người dạy thay: {r.substitute_teacher_name}</p>}
      {r.review_note && <p className="mt-1 text-foreground/85">Ghi chú: {r.review_note}</p>}

      {r.status === "pending" && (
        <div className="mt-3 space-y-2">
          {candidates.length > 0 && (
            <Label className="flex flex-wrap items-center gap-2 text-foreground/85">
              Người dạy thay
              <Select value={substitute || NONE} onValueChange={(v) => setSubstitute(v === NONE ? "" : v)}>
                <SelectTrigger aria-label="Người dạy thay" className="h-8 w-auto min-w-[12rem] px-2 py-1 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Không chỉ định</SelectItem>
                  {candidates.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.full_name?.trim() || t.user_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Label>
          )}
          <Label className="block text-foreground/85">
            Ghi chú cho giảng viên (bắt buộc khi từ chối)
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={NOTE_MAX} rows={2} className="mt-1 min-h-0 resize-y px-2 py-1.5" />
          </Label>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => submit("approve")} disabled={busy}>
              {busy && decide.variables?.decision === "approve" ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Check className="mr-1 h-4 w-4" />}
              Duyệt
            </Button>
            <Button size="sm" variant="outline" onClick={() => submit("reject")} disabled={busy || !note.trim()}>
              {busy && decide.variables?.decision === "reject" ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <X className="mr-1 h-4 w-4" />}
              Từ chối
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
