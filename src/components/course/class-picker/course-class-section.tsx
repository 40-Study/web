"use client";

/**
 * "Lớp học & lịch học" của trang khoá học: lớp đang mở (GET /courses/:id/open-classes), khách xem được.
 * Chưa ghi danh: các thẻ là radio group, lớp đã chọn đi cùng nút thêm giỏ / mua ngay / đăng ký miễn phí.
 * Đã ghi danh: hiện "Lớp của bạn" hoặc "Đang chờ giáo viên xếp lớp".
 */

import { QueryState } from "@/components/common/query-state";
import { pickableClasses } from "@/lib/class-selection";
import type { OpenClass } from "@/services/open-class.service";
import { ClassCard } from "./class-card";
import type { CourseClassPick } from "./use-course-class-pick";

export const CLASS_PICKER_SECTION_ID = "class-picker";
const HEADING_ID = "class-picker-heading";
const GROUP_NAME = "course-class";
const NO_CLASSES_NOTE = "Giáo viên sẽ xếp lớp sau khi bạn đăng ký.";

function EnrolledStatus({ classes }: { classes: OpenClass[] }) {
  const mine = classes.find((c) => c.is_member);
  return (
    <p
      role="status"
      className="mb-3 rounded-lg border border-primary-200 bg-primary-50 px-4 py-3 text-sm text-primary-900"
    >
      {mine ? (
        <>
          Lớp của bạn: <strong>{mine.name}</strong>
        </>
      ) : (
        "Đang chờ giáo viên xếp lớp"
      )}
    </p>
  );
}

function ClassPickGroup({ classes, pick }: { classes: OpenClass[]; pick: CourseClassPick }) {
  const hasSeat = pickableClasses(classes).length > 0;
  return (
    <fieldset role="radiogroup" aria-required={hasSeat} className="space-y-3">
      <legend className="mb-3 text-sm text-gray-700">
        {hasSeat ? (
          <>
            Chọn lớp bạn muốn học<span aria-hidden="true" className="text-red-600"> *</span>
          </>
        ) : (
          "Tất cả lớp hiện đã đủ chỗ. Giáo viên sẽ xếp lớp cho bạn sau khi đăng ký."
        )}
      </legend>
      {classes.map((openClass) => (
        <ClassCard
          key={openClass.id}
          openClass={openClass}
          selectable
          groupName={GROUP_NAME}
          selected={pick.classId === openClass.id}
          onSelect={pick.select}
        />
      ))}
    </fieldset>
  );
}

export function CourseClassSection({ pick }: { pick: CourseClassPick }) {
  const { classes, query, readOnly, isEnrolled } = pick;
  return (
    <section id={CLASS_PICKER_SECTION_ID} aria-labelledby={HEADING_ID} className="space-y-4">
      <h2 id={HEADING_ID} className="text-xl font-semibold">
        Lớp học &amp; lịch học
      </h2>
      <QueryState
        isLoading={query.isLoading}
        isError={query.isError}
        error={query.error}
        hasData={classes !== undefined}
        onRetry={() => query.refetch()}
      >
        {Array.isArray(classes) && (
          <>
            {isEnrolled && <EnrolledStatus classes={classes} />}
            {classes.length === 0 ? (
              <p className="text-sm text-gray-600">{NO_CLASSES_NOTE}</p>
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
    </section>
  );
}
