"use client";

import { PartnerFeeLockedNotice } from "@/components/platform-fee/partner-fee-locked-notice";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/common/page-header";
import { QueryState } from "@/components/common/query-state";
import { ScrollFadeStrip } from "@/components/common/scroll-fade-strip";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ClassStudentAssignmentsPane } from "@/components/student/class-student-assignments-pane";
import { ClassStudentAttendancePane } from "@/components/student/class-student-attendance-pane";
import { useStudentClasses } from "@/components/student/class-student-data";
import { ClassStudentLivePane } from "@/components/student/class-student-live-pane";
import { ClassStudentOverviewPane } from "@/components/student/class-student-overview-pane";
import { classCourseTitle } from "@/components/student/class-student-model";
import { ClassStudentSchedulePane } from "@/components/student/class-student-schedule-pane";
import { CLASS_STUDENT_TABS, parseClassStudentTab, type ClassStudentTab } from "@/components/student/class-student-tabs";
import { useVnNow } from "@/hooks/use-vn-now";

/**
 * Một lớp của học viên (chỉ đọc): tab Tổng quan / Lịch / Bài tập / Buổi live & bản ghi / Chuyên cần theo `?tab=`.
 * Lớp lấy từ danh sách lớp của chính học viên, nên mở id lớp không thuộc mình chỉ thấy "Không tìm thấy lớp".
 */
export default function MyClassDetailPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const classId = String(params?.classId ?? "");
  const { vnNow, realNow } = useVnNow();
  const { classes, isLoading, isError, hasData, retry } = useStudentClasses();
  const item = classes.find((c) => c.classId === classId);
  const tab = parseClassStudentTab(searchParams?.get("tab"));

  // Đổi tab ghi vào URL (giữ tham số khác) để tải lại / chia sẻ link vẫn mở đúng tab.
  const selectTab = (next: ClassStudentTab) => {
    const query = new URLSearchParams(searchParams?.toString());
    query.set("tab", next);
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 px-3 py-4 sm:px-4 lg:px-6">
      <QueryState
        isLoading={isLoading}
        isError={isError}
        hasData={hasData}
        onRetry={retry}
        isEmpty={!item}
        emptyTitle="Không tìm thấy lớp này trong các lớp của bạn."
        emptyDescription={
          <Link href="/my-classes" className="font-medium text-primary-600 hover:underline dark:text-primary-400">
            Về Lớp của tôi
          </Link>
        }
      >
        {item?.partnerLocked && (
          <PartnerFeeLockedNotice backHref="/my-classes" backLabel="Về Lớp của tôi" title="Lớp đang tạm khoá" />
        )}
        {item && !item.partnerLocked && (
          <>
            <PageHeader
              title={item.className}
              description={classCourseTitle(item)}
              backHref="/my-classes"
              backLabel="Lớp của tôi"
              actions={item.isEnded ? <Badge variant="secondary">Đã kết thúc</Badge> : undefined}
            />
            <Tabs value={tab} onValueChange={(v) => selectTab(parseClassStudentTab(v))}>
              {/* Mobile: thanh tab cuộn ngang, mỗi tab cao 44px. */}
              <ScrollFadeStrip>
                <TabsList className="h-auto w-max justify-start sm:h-10" aria-label="Mục của lớp">
                  {CLASS_STUDENT_TABS.map((t) => (
                    <TabsTrigger key={t.value} value={t.value} className="min-h-[44px] shrink-0 sm:min-h-0">
                      {t.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </ScrollFadeStrip>
              <TabsContent value="overview" className="pt-2">
                <ClassStudentOverviewPane item={item} vnNow={vnNow} realNow={realNow} onOpenTab={selectTab} />
              </TabsContent>
              <TabsContent value="schedule" className="pt-2">
                <ClassStudentSchedulePane classId={item.classId} className={item.className} vnNow={vnNow} />
              </TabsContent>
              <TabsContent value="assignments" className="pt-2">
                <ClassStudentAssignmentsPane classId={item.classId} realNow={realNow} vnNow={vnNow} />
              </TabsContent>
              <TabsContent value="live" className="pt-2">
                <ClassStudentLivePane classId={item.classId} />
              </TabsContent>
              <TabsContent value="attendance" className="pt-2">
                <ClassStudentAttendancePane classId={item.classId} className={item.className} />
              </TabsContent>
            </Tabs>
          </>
        )}
      </QueryState>
    </div>
  );
}
