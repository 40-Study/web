"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { ResourceLoadError } from "@/components/common/resource-unavailable";
import { useMyClasses } from "@/hooks/queries/use-classes";
import { assignedClasses } from "@/lib/class-teacher-role";
import { useTeacherAbsenceRequests } from "@/hooks/queries/use-absence-requests";
import type { AbsenceRequestStatus } from "@/services/absence-request.service";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AbsenceRequestReviewCard } from "./absence-request-review-card";
import { Label } from "@/components/ui/label";

/** Radix SelectItem không nhận value rỗng: "tất cả" dùng giá trị này, đổi về "" ở ranh giới state. */
const ALL_VALUE = "__all__";

const STATUS_FILTERS: { value: AbsenceRequestStatus | ""; label: string }[] = [
  { value: "pending", label: "Chờ duyệt" },
  { value: "approved", label: "Đã cho phép" },
  { value: "rejected", label: "Đã từ chối" },
  { value: "cancelled", label: "Phụ huynh đã huỷ" },
  { value: "", label: "Tất cả" },
];

/**
 * Đơn xin phép vắng (Discord #6, backend #164): đơn phụ huynh gửi cho các lớp giảng viên được phân công. Mặc định "Chờ
 * duyệt". `?class_id=` (từ trang điểm danh lớp) lọc sẵn một lớp. Duyệt thì backend ghi điểm danh buổi đó "Có phép".
 */
export default function TeacherAbsenceRequestsPage() {
  const [classId, setClassId] = useState("");
  const [status, setStatus] = useState<AbsenceRequestStatus | "">("pending");
  // Đọc `?class_id=` một lần khi vào trang (cùng cách trang phụ huynh đọc `?tab=`, không cần Suspense của useSearchParams).
  // Chưa đọc xong URL thì chưa gọi danh sách: tránh một request "mọi lớp" thừa trước request đã lọc lớp (review #157).
  const [urlRead, setUrlRead] = useState(false);
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("class_id");
    if (fromUrl) setClassId(fromUrl);
    setUrlRead(true);
  }, []);

  // Đơn xin phép do giảng viên được phân công duyệt: lớp chỉ dạy thay không có trong bộ lọc.
  const { data: myClasses = [] } = useMyClasses();
  const classes = assignedClasses(myClasses);
  const { data, isLoading, isError, refetch } = useTeacherAbsenceRequests(
    { class_id: classId, status, page_size: 50 },
    { enabled: urlRead }
  );
  const items = data?.items ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground dark:text-gray-100">Đơn xin phép vắng</h1>
        <p className="text-sm text-muted-foreground dark:text-gray-400">
          Phụ huynh xin phép cho con vắng một buổi học. Cho phép thì điểm danh buổi đó của học viên ghi &quot;Có phép&quot;.
        </p>
      </div>

      <div className="flex flex-wrap gap-3 text-sm">
        <Label className="flex items-center gap-2 text-foreground/85 dark:text-gray-300">
          Lớp
          <Select value={classId || ALL_VALUE} onValueChange={(v) => setClassId(v === ALL_VALUE ? "" : v)}>
            <SelectTrigger aria-label="Lớp" className="h-8 w-auto min-w-[9rem] px-2 py-1 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_VALUE}>Tất cả lớp</SelectItem>
              {classes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Label>
        <Label className="flex items-center gap-2 text-foreground/85 dark:text-gray-300">
          Trạng thái
          <Select
            value={status || ALL_VALUE}
            onValueChange={(v) => setStatus(v === ALL_VALUE ? "" : (v as AbsenceRequestStatus))}
          >
            <SelectTrigger aria-label="Trạng thái" className="h-8 w-auto min-w-[9rem] px-2 py-1 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_FILTERS.map((f) => (
                <SelectItem key={f.value || ALL_VALUE} value={f.value || ALL_VALUE}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Label>
      </div>

      {isError && data && <StaleDataNotice resourceLabel="danh sách đơn" onRetry={() => refetch()} />}
      {isLoading || !urlRead ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin" aria-label="Đang tải" />
        </div>
      ) : isError && !data ? (
        <ResourceLoadError resourceLabel="đơn xin phép vắng" onRetry={() => refetch()} />
      ) : items.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground dark:text-gray-400">
          {status === "pending" ? "Không có đơn nào đang chờ duyệt." : "Không có đơn nào."}
        </p>
      ) : (
        <ul className="space-y-3" data-testid="teacher-absence-list">
          {items.map((r) => (
            <AbsenceRequestReviewCard key={r.id} request={r} />
          ))}
        </ul>
      )}
    </div>
  );
}
