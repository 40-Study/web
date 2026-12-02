"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ClipboardCheck, GraduationCap, Plus, SearchX } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { TeacherPageHeader } from "@/components/teacher/teacher-page-header";
import { TeacherClassCard } from "@/components/classes/teacher-class-card";
import { TeacherClassCreateDialog } from "@/components/classes/teacher-class-create-dialog";
import { TeacherClassListFilters } from "@/components/classes/teacher-class-list-filters";
import { TeacherTodaySessions } from "@/components/classes/teacher-today-sessions";
import { useTeacherClassListData } from "@/hooks/queries/use-teacher-class-list-data";
import {
  CLASS_STATUS_TABS,
  classStatusTab,
  countClassesByTab,
  filterClasses,
  groupClassesByCourse,
  parseStatusTab,
  type ClassListFilters,
} from "@/lib/teacher-class-grouping";
import { cn } from "@/lib/utils";

const GRID = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";

/**
 * Danh sách lớp giảng viên phụ trách (`GET /classes/me`): khối "Hôm nay", tab trạng thái (mặc định "Đang dạy", lưu ở
 * `?status=`), tìm/lọc phía client, lớp nhóm theo khoá học. Mỗi thẻ dẫn tới trang quản lý và điểm danh của lớp.
 */
export default function TeacherClassesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const data = useTeacherClassListData();
  const { classes, isLoading, isError, refetch, isRefetching, now } = data;
  const [createOpen, setCreateOpen] = useState(false);
  const [filters, setFilters] = useState<ClassListFilters>(() => ({
    query: "",
    tab: parseStatusTab(searchParams.get("status")),
    courseId: "all",
    source: "all",
  }));

  const updateFilters = (next: Partial<ClassListFilters>) => {
    setFilters((prev) => ({ ...prev, ...next }));
    if (next.tab) router.replace(`/teacher/classes?status=${next.tab}`, { scroll: false });
  };
  const clearFilters = () => setFilters((prev) => ({ ...prev, query: "", courseId: "all", source: "all" }));

  const counts = countClassesByTab(classes);
  const visible = filterClasses(classes, filters);
  const groups = groupClassesByCourse(visible, {
    courseTitles: data.courseTitles,
    organizationName: data.organizationName,
    nextStart: (id) => data.nextByClass.get(id)?.start.getTime(),
  });
  const narrowed = filters.query.trim() !== "" || filters.courseId !== "all" || filters.source !== "all";
  const tabLabel = CLASS_STATUS_TABS.find((t) => t.value === filters.tab)?.label ?? "";
  const summary = classes.length
    ? [`${counts.teaching} lớp đang dạy`, counts.ended > 0 ? `${counts.ended} lớp đã kết thúc` : null].filter(Boolean).join(" · ")
    : undefined;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <TeacherPageHeader
        className="mb-0"
        title="Lớp học của tôi"
        description={summary}
        actions={
          <Button type="button" onClick={() => setCreateOpen(true)} className="min-h-[44px] gap-1 sm:min-h-0">
            <Plus className="h-4 w-4" aria-hidden="true" /> Tạo lớp
          </Button>
        }
      />
      <TeacherClassCreateDialog open={createOpen} onOpenChange={setCreateOpen} courses={data.myCourses} />

      {/* Q10-T-03: refetch nền lỗi nhưng danh sách cache còn → giữ danh sách + thông báo "Thử lại". */}
      {isError && classes.length > 0 && <StaleDataNotice onRetry={() => refetch()} />}

      {isLoading ? (
        <div className={GRID} aria-busy="true">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-52 w-full rounded-xl" />)}
        </div>
      ) : isError && classes.length === 0 ? (
        <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
          <p className="text-sm text-destructive">Không tải được danh sách lớp. Vui lòng thử lại.</p>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
            Thử lại
          </Button>
        </div>
      ) : classes.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Bạn chưa có lớp nào"
          description="Mở một khoá học của bạn và tạo lớp để bắt đầu ghi danh học viên."
          action={
            <Link href="/teacher/courses" className="text-sm font-medium text-primary-600 hover:underline dark:text-primary-400">
              Tới khoá học của tôi
            </Link>
          }
        />
      ) : (
        <>
          <TeacherTodaySessions
            now={now}
            footerLink={{ href: "/teacher/schedule", label: "Xem lịch giảng dạy" }}
            items={data.today.map((o) => ({
              id: o.id,
              start: o.start,
              end: o.end,
              title: o.className,
              detail: o.room,
              action: (
                <Link
                  href={`/teacher/classes/${o.classId}/attendance`}
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }), "min-h-[44px] gap-1 sm:min-h-0")}
                >
                  <ClipboardCheck className="h-4 w-4" aria-hidden="true" /> Điểm danh
                </Link>
              ),
            }))}
          />

          <TeacherClassListFilters
            value={filters}
            onChange={updateFilters}
            counts={counts}
            courseOptions={data.courseOptions}
            sourceOptions={data.sourceOptions}
          />

          {groups.length === 0 ? (
            narrowed ? (
              <EmptyState
                icon={SearchX}
                title="Không có lớp nào khớp"
                description="Thử từ khoá khác hoặc bỏ bớt bộ lọc."
                action={<Button variant="outline" onClick={clearFilters}>Xoá bộ lọc</Button>}
              />
            ) : (
              <EmptyState icon={GraduationCap} title={`Không có lớp nào ở mục "${tabLabel}"`} />
            )
          ) : (
            <div className="space-y-8">
              {groups.map((group) => (
                <section key={group.key} aria-label={group.title} className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h2 className="font-semibold text-foreground">
                      {group.title} <span className="font-normal text-muted-foreground">· {group.classes.length} lớp</span>
                    </h2>
                    {group.courseId && (
                      <Link href={`/teacher/courses/${group.courseId}`} className="text-sm font-medium text-primary-600 hover:underline dark:text-primary-400">
                        Mở khoá học →
                      </Link>
                    )}
                  </div>
                  <ul className={GRID}>
                    {group.classes.map((cls) => {
                      const tab = classStatusTab(cls);
                      return (
                        <TeacherClassCard
                          key={cls.id}
                          cls={cls}
                          now={now}
                          next={data.nextByClass.get(cls.id)}
                          weekly={data.weekly.get(cls.id)}
                          showScheduleHint={tab === "teaching" || tab === "draft"}
                        />
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
