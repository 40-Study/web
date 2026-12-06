"use client";

/**
 * "Lớp học & lịch học" của trang khoá học: lớp đang mở (GET /courses/:id/open-classes), khách xem được.
 * Chưa ghi danh: các thẻ là radio group, lớp đã chọn đi cùng nút thêm giỏ / mua ngay / đăng ký miễn phí.
 * Đã ghi danh: hiện "Lớp của bạn" hoặc "Đang chờ giáo viên xếp lớp".
 */

import Link from "next/link";
import { QueryState } from "@/components/common/query-state";
import { RetryButton } from "@/components/common/retry-button";
import { RadioGroup } from "@/components/ui/radio-group";
import { pickableClasses, type EnrolledClassLabel } from "@/lib/class-selection";
import type { OpenClass } from "@/services/open-class.service";
import { ClassCard } from "./class-card";
import type { CourseClassPick } from "./use-course-class-pick";

export const CLASS_PICKER_SECTION_ID = "class-picker";
const HEADING_ID = "class-picker-heading";
const GROUP_NAME = "course-class";
const LEGEND_ID = "class-picker-legend";
/** Chỉ khoá học theo lớp tới đây khi chưa có lớp (khoá tự học không có lớp thì mục này bị ẩn). */
const NO_CLASSES_NOTE = "Khoá học chưa mở lớp.";
/** Tải danh sách lớp lỗi: vẫn mua/đăng ký được (backend nhận đơn không lớp), nên chỉ báo, không chặn. */
const LOAD_FAILED_NOTE = "Không tải được danh sách lớp. Bạn vẫn có thể đăng ký, giáo viên sẽ xếp lớp cho bạn.";

/** `label === null`: chưa biết lớp của học viên (đang tải / lỗi), không khẳng định gì. */
function EnrolledStatus({ label }: { label: EnrolledClassLabel | null }) {
  if (!label) return null;
  return (
    <p
      role="status"
      className="mb-3 rounded-lg border border-primary-200 bg-primary-50 px-4 py-3 text-sm text-primary-900"
    >
      {label.kind === "member" ? (
        <>
          Lớp của bạn:{" "}
          <Link href={`/my-classes/${encodeURIComponent(label.classId)}`} className="font-semibold underline underline-offset-2 hover:text-primary-700">
            {label.name}
          </Link>
          {label.ended && " (đã kết thúc)"}
        </>
      ) : (
        "Đang chờ giáo viên xếp lớp"
      )}
    </p>
  );
}

function LoadFailedNotice({ onRetry }: { onRetry: () => unknown }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <p>{LOAD_FAILED_NOTE}</p>
      <RetryButton onRetry={onRetry} />
    </div>
  );
}

function ClassPickGroup({ classes, pick }: { classes: OpenClass[]; pick: CourseClassPick }) {
  const hasSeat = pickableClasses(classes).length > 0;
  return (
    <RadioGroup
      name={GROUP_NAME}
      value={pick.classId ?? ""}
      onValueChange={pick.select}
      required={hasSeat}
      aria-labelledby={LEGEND_ID}
      className="gap-3"
    >
      <p id={LEGEND_ID} className="text-sm text-foreground/85">
        {hasSeat ? (
          <>
            Chọn lớp bạn muốn học<span aria-hidden="true" className="text-red-600"> *</span>
          </>
        ) : (
          // Khoá học theo lớp không bán được khi hết chỗ nên không hứa "giáo viên sẽ xếp lớp".
          pick.deliveryMode === "cohort"
            ? "Tất cả lớp hiện đã đủ chỗ."
            : "Tất cả lớp hiện đã đủ chỗ. Giáo viên sẽ xếp lớp cho bạn sau khi đăng ký."
        )}
      </p>
      {classes.map((openClass) => (
        <ClassCard
          key={openClass.id}
          openClass={openClass}
          selectable
          selected={pick.classId === openClass.id}
        />
      ))}
    </RadioGroup>
  );
}

export function CourseClassSection({ pick }: { pick: CourseClassPick }) {
  const { classes, query, readOnly, isEnrolled, loadFailed, enrolledLabel } = pick;
  return (
    // tabIndex -1: nút "Chọn lớp" ở thanh mua mobile đưa tiêu điểm về đây khi chưa có radio nào chọn được.
    <section id={CLASS_PICKER_SECTION_ID} aria-labelledby={HEADING_ID} tabIndex={-1} className="space-y-4">
      <h2 id={HEADING_ID} className="text-xl font-semibold">
        Lớp học &amp; lịch học
      </h2>
      {loadFailed ? (
        <LoadFailedNotice onRetry={() => query.refetch()} />
      ) : (
        <QueryState
          isLoading={query.isLoading}
          isError={query.isError}
          error={query.error}
          hasData={classes !== undefined}
          onRetry={() => query.refetch()}
        >
          {Array.isArray(classes) && (
            <>
              {isEnrolled && <EnrolledStatus label={enrolledLabel} />}
              {classes.length === 0 ? (
                isEnrolled ? null : <p className="text-sm text-muted-foreground">{NO_CLASSES_NOTE}</p>
              ) : readOnly ? (
                <div className="space-y-3">
                  {classes.map((openClass) => (
                    <ClassCard key={openClass.id} openClass={openClass} selectable={false} />
                  ))}
                </div>
              ) : (
                <ClassPickGroup classes={classes} pick={pick} />
              )}
            </>
          )}
        </QueryState>
      )}
    </section>
  );
}
