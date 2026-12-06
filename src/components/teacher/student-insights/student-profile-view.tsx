"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ResourceLoadError, ResourceUnavailable, isResourceUnavailableError, unavailableStatus } from "@/components/common/resource-unavailable";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { useDismissAlerts, useStudentProfile } from "@/hooks/queries/use-student-insights";
import { isInvalidIdError } from "@/lib/errors";
import { formatVnDate } from "@/lib/vn-datetime";
import { LEVEL_DOT_CLASS, LEVEL_LABEL, LEVEL_TEXT_CLASS } from "@/lib/student-insight";
import { cn } from "@/lib/utils";
import type { StudentProfileClass } from "@/services/student-insight.service";
import {
  AiEvaluationsTab,
  AssignmentsTab,
  AttendanceTab,
  GradesTab,
  OverviewTab,
  ProgressTab,
} from "./profile-tabs";
import { DismissAlertsDialog, StudentContactActions } from "./shared";
import { BasicStudentProfile, ENROLLMENT_STATUS_LABEL, ParentPhone, useBasicStudent } from "./basic-student-info";
import { PageHeaderSkeleton, SectionSkeleton } from "@/components/ui/page-skeletons";

export const PROFILE_TABS = [
  { value: "overview", label: "Tổng quan" },
  { value: "assignments", label: "Bài tập" },
  { value: "attendance", label: "Điểm danh" },
  { value: "grades", label: "Điểm số" },
  { value: "progress", label: "Tiến độ học" },
  { value: "ai", label: "Đánh giá AI" },
] as const;

type ProfileTab = (typeof PROFILE_TABS)[number]["value"];

function isProfileTab(v: string | null): v is ProfileTab {
  return PROFILE_TABS.some((t) => t.value === v);
}

/** Số lớp hiện sẵn ở đầu hồ sơ; học viên ghi danh nhiều lớp (vd hàng trăm lớp ghi hình) thì phần còn lại gập lại. */
const HEADER_CLASS_LIMIT = 3;

function classLabel(c: StudentProfileClass) {
  return `${c.class.name}${c.class.course_title ? ` · ${c.class.course_title}` : ""}`;
}

/** Danh sách lớp của học viên ở đầu hồ sơ: vài lớp đầu + nút mở toàn bộ (cuộn trong khung khi quá dài). */
function StudentClassList({ classes }: { classes: StudentProfileClass[] }) {
  const [expanded, setExpanded] = useState(false);
  if (classes.length === 0) return null;
  const hidden = classes.length - HEADER_CLASS_LIMIT;
  const shown = expanded || hidden <= 0 ? classes : classes.slice(0, HEADER_CLASS_LIMIT);
  return (
    <div className="mt-1.5 text-[13px] text-muted-foreground">
      <span className="font-medium text-foreground">{classes.length} lớp: </span>
      <ul
        className={cn(
          "inline",
          expanded && hidden > 0 && "mt-1 block max-h-48 overflow-y-auto rounded-md border p-2"
        )}
      >
        {shown.map((c, i) => (
          <li key={c.class.id} className={expanded && hidden > 0 ? "py-0.5" : "inline"}>
            {classLabel(c)}
            {!(expanded && hidden > 0) && i < shown.length - 1 ? " · " : ""}
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="ml-1 h-auto p-0 text-[13px]"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? "Thu gọn" : `+${hidden} lớp khác`}
        </Button>
      )}
    </div>
  );
}

/** Hồ sơ học tập của một học viên (giảng viên xem). `?tab=` mở thẳng một tab (trang bọc Suspense cho useSearchParams). */
export function StudentProfileView({ studentId }: { studentId: string }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = useState<ProfileTab>(() => {
    const fromUrl = searchParams.get("tab");
    return isProfileTab(fromUrl) ? fromUrl : "overview";
  });
  const [dismissClass, setDismissClass] = useState<StudentProfileClass | null>(null);
  const query = useStudentProfile(studentId);
  const basic = useBasicStudent(studentId);
  const dismiss = useDismissAlerts();

  const changeTab = (next: string) => {
    if (!isProfileTab(next)) return;
    setTab(next);
    const params = new URLSearchParams(searchParams.toString());
    if (next === "overview") params.delete("tab");
    else params.set("tab", next);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  if (query.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeaderSkeleton withAction={false} />
        <SectionSkeleton kind="detail" label="Đang tải hồ sơ học viên" />
      </div>
    );
  }

  if (!query.data) {
    if (isResourceUnavailableError(query.error) || isInvalidIdError(query.error)) {
      // Học viên chỉ ghi danh khoá (chưa xếp lớp) không có hồ sơ theo lớp: dùng hồ sơ cơ bản thay vì "Không tìm thấy".
      if (basic.isLoading) {
        return (
          <SectionSkeleton kind="detail" label="Đang tải hồ sơ học viên" />
        );
      }
      if (basic.student) return <BasicStudentProfile student={basic.student} />;
      return (
        <ResourceUnavailable
          status={unavailableStatus(query.error)}
          resourceLabel="học viên"
          backHref="/teacher/students?view=list"
          backLabel="Về danh sách học viên"
        />
      );
    }
    return <ResourceLoadError resourceLabel="hồ sơ học viên" onRetry={() => void query.refetch()} />;
  }

  const { student, classes, parents, streak } = query.data;
  const enrolledAt = classes
    .map((c) => c.enrolled_at)
    .filter(Boolean)
    .sort()[0];
  const alertClasses = classes.filter((c) => c.open_alerts.length > 0);

  return (
    <div className="space-y-4">
      {query.isError && <StaleDataNotice resourceLabel="hồ sơ học viên" onRetry={() => void query.refetch()} />}
      <nav aria-label="Đường dẫn" className="text-[13px] text-muted-foreground">
        <Link href="/teacher/students?view=list" className="hover:underline">
          Học viên
        </Link>{" "}
        / <span aria-current="page">{student.name}</span>
      </nav>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <Avatar src={student.avatar_url} fallback={student.name} size="lg" tone="soft" />
          <div>
            <h1 className="text-2xl font-bold">{student.name}</h1>
            <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
              <span>{student.user_name}</span>
              {basic.student?.studentId && <span>Mã HS: {basic.student.studentId}</span>}
              {basic.student && <span>{ENROLLMENT_STATUS_LABEL[basic.student.status]}</span>}
              <span>
                {parents.length > 0
                  ? `Phụ huynh: ${parents.map((p) => p.name).join(", ")} (đã liên kết)`
                  : "Chưa liên kết phụ huynh"}
                {parents.length > 0 && basic.student?.parentPhone && (
                  <>
                    {" · "}
                    <ParentPhone phone={basic.student.parentPhone} />
                  </>
                )}
              </span>
              {enrolledAt && <span>Nhập học {formatVnDate(enrolledAt)}</span>}
            </p>
            <StudentClassList classes={classes} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <StudentContactActions student={student} parents={parents} size="sm" />
        </div>
      </div>

      {alertClasses.map((c) => (
        <p key={c.class.id} className="text-[13px]">
          <span className={cn("inline-flex items-center gap-1.5", LEVEL_TEXT_CLASS[c.alert_level])}>
            <span className={cn("inline-block h-2 w-2 rounded-full", LEVEL_DOT_CLASS[c.alert_level])} aria-hidden="true" />
            Cảnh báo mức {LEVEL_LABEL[c.alert_level]}
            {classes.length > 1 ? ` (${c.class.name})` : ""}:
          </span>{" "}
          {c.open_alerts.map((a) => a.reason).join(" · ")}{" "}
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0 text-[13px]"
            aria-label={`Gỡ cảnh báo lớp ${c.class.name}`}
            onClick={() => setDismissClass(c)}
          >
            Gỡ cảnh báo
          </Button>
          {" · "}
          <Link
            href={`/teacher/students/thresholds?class_id=${c.class.id}&student_id=${student.id}`}
            className="font-medium text-primary-600 hover:underline dark:text-primary-400"
          >
            Ngưỡng riêng cho học viên này
          </Link>
        </p>
      ))}

      <Tabs value={tab} onValueChange={changeTab} className="pt-2">
        <TabsList aria-label="Hồ sơ học viên" className="h-auto flex-wrap justify-start">
          {PROFILE_TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview" className="mt-5">
          <OverviewTab classes={classes} streak={streak} />
        </TabsContent>
        <TabsContent value="assignments" className="mt-5">
          <AssignmentsTab studentId={studentId} />
        </TabsContent>
        <TabsContent value="attendance" className="mt-5">
          <AttendanceTab studentId={studentId} />
        </TabsContent>
        <TabsContent value="grades" className="mt-5">
          <GradesTab studentId={studentId} />
        </TabsContent>
        <TabsContent value="progress" className="mt-5">
          <ProgressTab studentId={studentId} />
        </TabsContent>
        <TabsContent value="ai" className="mt-5">
          <AiEvaluationsTab studentId={studentId} />
        </TabsContent>
      </Tabs>

      <DismissAlertsDialog
        open={dismissClass !== null}
        onOpenChange={(open) => !open && setDismissClass(null)}
        studentName={student.name}
        className={dismissClass?.class.name ?? ""}
        count={dismissClass?.open_alerts.length ?? 0}
        isPending={dismiss.isPending}
        onConfirm={(note) => {
          if (!dismissClass) return;
          dismiss.mutate(
            { studentId: student.id, classId: dismissClass.class.id, note },
            { onSuccess: () => setDismissClass(null) }
          );
        }}
      />
    </div>
  );
}
