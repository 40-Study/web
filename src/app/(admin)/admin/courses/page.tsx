"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useAdminCourses,
  useApproveCourse,
  useRejectCourse,
} from "@/hooks/queries/use-course-approval";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { Can } from "@/components/guards";
import { PERMISSIONS } from "@/lib/permissions";
import { QueryState } from "@/components/common/query-state";
import { TableSkeleton } from "@/components/ui/page-skeletons";
import { RefetchIndicator } from "@/components/common/refetch-indicator";
import { Badge } from "@/components/ui/badge";
import { ApproveConfirmDialog, RejectReasonDialog } from "@/components/admin/review-dialogs";
import { CourseDeleteAction } from "@/components/admin/course-delete-action";
import { CourseReviewDetailDialog } from "@/components/admin/course-review-detail-dialog";
import { formatDate } from "@/lib/utils";
import {
  COURSE_STATUSES,
  COURSE_STATUS_LABEL,
  isCourseStatus,
  type AdminCourseItem,
  type CourseStatus,
} from "@/types/approval";
import { ACTION_BUTTON_GROUP, STICKY_ACTION_CELL, STICKY_ACTION_HEAD } from "@/app/(admin)/admin/_lib/sticky-action-column";
import { useUrlEnumParam } from "@/app/(admin)/admin/_lib/use-url-enum-param";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/admin/option-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const PAGE_SIZE = 20;

const STATUS_VARIANT: Record<CourseStatus, "success" | "warning" | "destructive" | "outline" | "secondary"> = {
  draft: "outline",
  pending_review: "warning",
  published: "success",
  rejected: "destructive",
  archived: "secondary",
};

const ACTION_BTN = "h-7 px-2 text-xs";

const STATUS_OPTIONS = COURSE_STATUSES.map((s) => ({ value: s, label: COURSE_STATUS_LABEL[s] }));

export default function AdminCoursesPage() {
  // Mặc định "Chờ duyệt": việc chính của trang là xử lý hàng đợi duyệt.
  // QA8-A11: bộ lọc trạng thái nằm trên URL (?status=), không phải state cục bộ.
  const [status, setStatus] = useUrlEnumParam<CourseStatus>("status", COURSE_STATUSES, "pending_review");
  // QA4-A16: từ khoá nằm trên URL (?keyword=, như /admin/users) để F5/quay lại/gửi link vẫn giữ tìm kiếm.
  // Khởi tạo một lần từ URL; sau đó state ghi ngược ra URL (replace, không spam history).
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlKeyword = searchParams.get("keyword") ?? "";
  const [keyword, setKeyword] = useState(urlKeyword);
  const debouncedKeyword = useDebouncedValue(keyword.trim(), 300);
  // Back/Forward đổi ?keyword= thì ô tìm theo URL (như admin/contests); bỏ qua khi URL vừa do chính ô này ghi.
  useEffect(() => {
    if (urlKeyword !== debouncedKeyword) setKeyword(urlKeyword);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlKeyword]);
  useEffect(() => {
    if ((searchParams.get("keyword") ?? "") === debouncedKeyword) return;
    const qs = new URLSearchParams(searchParams.toString());
    if (debouncedKeyword) qs.set("keyword", debouncedKeyword);
    else qs.delete("keyword");
    const query = qs.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedKeyword]);
  const [page, setPage] = useState(1);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [approveTarget, setApproveTarget] = useState<AdminCourseItem | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AdminCourseItem | null>(null);

  const { data, isLoading, isError, error, refetch, isPlaceholderData } = useAdminCourses({
    status,
    keyword: debouncedKeyword || undefined,
    page,
    page_size: PAGE_SIZE,
  });
  const approveMutation = useApproveCourse();
  const rejectMutation = useRejectCourse();

  const courses = data?.courses ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / (data.page_size || PAGE_SIZE))) : 1;

  const onConfirmApprove = () => {
    if (!approveTarget) return;
    approveMutation.mutate(approveTarget.id, { onSuccess: () => setApproveTarget(null) });
  };

  const onSubmitReject = (reason: string) => {
    if (!rejectTarget) return;
    rejectMutation.mutate({ id: rejectTarget.id, reason }, { onSuccess: () => setRejectTarget(null) });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Duyệt khoá học</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Khoá học giáo viên gửi duyệt chỉ được xuất bản sau khi quản trị viên chấp thuận.
        </p>
      </div>

      <section className="rounded-2xl border bg-card p-4 shadow-card">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm theo tên khoá học..."
            aria-label="Tìm khoá học"
          />
          <OptionSelect
            value={status}
            aria-label="Lọc theo trạng thái"
            data-testid="course-status-filter"
            onValueChange={(next) => {
              if (isCourseStatus(next)) setStatus(next);
              setPage(1);
            }}
            options={STATUS_OPTIONS}
          />
        </div>
      </section>

      <RefetchIndicator active={isPlaceholderData} />
      <QueryState
        hasData={data !== undefined}
        isLoading={isLoading}
        isError={isError}
        error={error}
        onRetry={() => refetch()}
        isEmpty={!isLoading && courses.length === 0}
        emptyTitle="Không có khoá học nào"
        emptyDescription={
          // QA5-A04: có từ khoá thì không có kết quả là "không khớp", không phải "hàng chờ trống".
          debouncedKeyword
            ? `Không có khoá học khớp “${debouncedKeyword}”.`
            : status === "pending_review"
              ? "Hiện không có khoá học nào chờ duyệt."
              : "Không có khoá học khớp bộ lọc hiện tại."
        }
        loadingFallback={<TableSkeleton rows={6} columns={5} />}
      >
        <section className="overflow-hidden rounded-2xl border bg-card shadow-card">
          <div className="overflow-auto">
            <Table className="min-w-full text-sm">
              <TableHeader className="bg-muted/50">
                <TableRow className="border-0">
                  <TableHead className="px-4 py-3 text-left">Khoá học</TableHead>
                  <TableHead className="px-4 py-3 text-left">Giáo viên</TableHead>
                  <TableHead className="px-4 py-3 text-left">Ngày nộp</TableHead>
                  <TableHead className="px-4 py-3 text-left">Trạng thái</TableHead>
                  <TableHead className={`px-4 py-3 text-left ${STICKY_ACTION_HEAD}`} />
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {courses.map((course) => (
                  <TableRow key={course.id} data-testid={`course-row-${course.id}`} className="border-0">
                    <TableCell className="px-4 py-3 font-medium">{course.title}</TableCell>
                    <TableCell className="px-4 py-3">
                      <p>{course.instructor_name || "—"}</p>
                      <p className="text-xs text-muted-foreground">{course.instructor_email}</p>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-muted-foreground">
                      {/* A9: `submitted_at` chỉ được ghi khi khoá gửi duyệt, có khoá (seed/cũ) mang
                          giá trị null nên trước đây hiện "—". Rơi về `created_at` để hàng đợi luôn
                          có mốc thời gian để admin ưu tiên. */}
                      {course.submitted_at || course.created_at
                        ? formatDate(course.submitted_at || course.created_at!)
                        : "—"}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      {isCourseStatus(course.status) ? (
                        <Badge variant={STATUS_VARIANT[course.status]}>
                          {COURSE_STATUS_LABEL[course.status]}
                        </Badge>
                      ) : (
                        <Badge variant="outline">{course.status ?? "—"}</Badge>
                      )}
                    </TableCell>
                    <TableCell className={`px-4 py-3 ${STICKY_ACTION_CELL}`}>
                      <div className={ACTION_BUTTON_GROUP}>
                        <Button type="button" variant="secondary" className={ACTION_BTN} onClick={() => setDetailId(course.id)}>
                          Xem chi tiết
                        </Button>
                        {/* Duyệt/từ chối chỉ hợp lệ khi đang chờ duyệt (backend 400 INVALID_COURSE_STATUS). */}
                        {course.status === "pending_review" && (
                          <Can permission={PERMISSIONS.COURSES_APPROVE_ALL}>
                            <Button
                              type="button"
                              onClick={() => setApproveTarget(course)}
                              data-testid="course-approve"
                              className={`${ACTION_BTN} bg-green-700 hover:bg-green-800 dark:hover:bg-green-800`}
                            >
                              Duyệt
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              onClick={() => setRejectTarget(course)}
                              data-testid="course-reject"
                              className={ACTION_BTN}
                            >
                              Từ chối
                            </Button>
                          </Can>
                        )}
                        {/* Backend cho admin (SYSTEM_SETTINGS_MANAGE) xoá khoá; khoá chờ duyệt bị 409 COURSE_PENDING_REVIEW. */}
                        {course.status !== "pending_review" && (
                          <Can permission={PERMISSIONS.SYSTEM_SETTINGS_MANAGE}>
                            <CourseDeleteAction
                              courseId={course.id}
                              title={course.title}
                              className={`${ACTION_BTN} bg-red-50 dark:bg-red-950`}
                            />
                          </Can>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>

        {data && totalPages > 1 && (
          <div className="flex items-center justify-between px-1 text-sm text-muted-foreground">
            <span>
              Trang {page}/{totalPages} — {data.total} khoá học
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Trước
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                Sau
              </Button>
            </div>
          </div>
        )}
      </QueryState>

      <CourseReviewDetailDialog courseId={detailId} onClose={() => setDetailId(null)} />

      <ApproveConfirmDialog
        open={!!approveTarget}
        title="Duyệt khoá học"
        description={
          <>
            Xuất bản khoá <strong>{approveTarget?.title}</strong> của{" "}
            {approveTarget?.instructor_name || approveTarget?.instructor_email}? Khoá học sẽ hiển
            thị công khai cho học viên ngay sau khi duyệt.
          </>
        }
        isPending={approveMutation.isPending}
        onConfirm={onConfirmApprove}
        onClose={() => setApproveTarget(null)}
      />

      <RejectReasonDialog
        open={!!rejectTarget}
        title="Từ chối khoá học"
        description={
          <>
            Khoá <strong>{rejectTarget?.title}</strong> sẽ trả về cho giáo viên kèm lý do để chỉnh
            sửa và gửi duyệt lại.
          </>
        }
        isPending={rejectMutation.isPending}
        onSubmit={onSubmitReject}
        onClose={() => setRejectTarget(null)}
      />
    </div>
  );
}
