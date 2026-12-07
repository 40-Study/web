"use client";

/**
 * A3 — chi tiết một bài tập của giảng viên: Tổng quan · Bài nộp · Chưa nộp · Gia hạn · Cài đặt. Tab nằm trên URL (`?tab=`)
 * để link từ "Việc cần làm" mở đúng chỗ. Số liệu từ GET /assignments/:id/stats (quyền đọc: giảng viên quản lý bài, chủ /
 * quản trị tổ chức của lớp); 403/404 hiện trang "không xem được" như các trang bài tập khác.
 */

import { PageHeaderSkeleton, SectionSkeleton } from "@/components/ui/page-skeletons";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ResourceLoadError,
  ResourceUnavailable,
  isInvalidResourceIdError,
  isResourceUnavailableError,
  unavailableStatus,
} from "@/components/common/resource-unavailable";
import { useAssignmentExtensionRequests, useAssignmentStats, useGradingQueueCount } from "@/hooks/queries/use-assignment-manage";
import { useAssignment } from "@/hooks/queries/use-assignments";
import { PublishDraftAction } from "@/components/teacher-assignments/assignment-actions";
import { OverviewTab } from "@/components/teacher-assignments/detail/overview-tab";
import { MissingTab, SubmissionsTab } from "@/components/teacher-assignments/detail/roster-tabs";
import { ExtensionsTab } from "@/components/teacher-assignments/detail/extensions-tab";
import { SettingsTab } from "@/components/teacher-assignments/detail/settings-tab";
import { resolveAssignmentKind } from "../assignment-edit-kind";
import {
  KIND_LABEL,
  STATUS_LABEL,
  TYPE_LABEL,
  assignmentEditHref,
  canWriteAssignment,
  formatShortDateTime,
  quickGradeHref,
} from "@/components/teacher-assignments/assignment-manage-format";

const TABS = ["overview", "submissions", "missing", "extensions", "settings"] as const;
type DetailTab = (typeof TABS)[number];

export default function TeacherAssignmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requested = searchParams.get("tab") as DetailTab | null;
  const tab: DetailTab = requested && TABS.includes(requested) ? requested : "overview";

  const { data: stats, isLoading, error, refetch } = useAssignmentStats(id);
  const extensions = useAssignmentExtensionRequests(id, !!stats);
  const queueCount = useGradingQueueCount(id);
  // Luật nộp muộn (ân hạn, cho nộp muộn, số ngày) chỉ có ở API bài tập cũ: dùng để biết đã hết cửa sổ nộp chưa.
  const { data: detail } = useAssignment(id);

  const setTab = (next: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "overview") params.delete("tab");
    else params.set("tab", next);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <PageHeaderSkeleton withAction={false} />
        <SectionSkeleton kind="detail" label="Đang tải bài tập" />
      </div>
    );
  }

  if (!stats) {
    if (error && !isResourceUnavailableError(error) && !isInvalidResourceIdError(error)) {
      return <ResourceLoadError resourceLabel="bài tập" onRetry={() => void refetch()} />;
    }
    return (
      <ResourceUnavailable
        status={unavailableStatus(error)}
        resourceLabel="bài tập"
        backHref="/teacher/assignments"
        backLabel="Về danh sách bài tập"
      />
    );
  }

  const a = stats.assignment;
  // `can_write` của /stats (vắng = backend cũ, giữ như trước): người chỉ xem không thấy nút ghi ở đầu trang.
  const canWrite = canWriteAssignment(a);
  const notSubmitted = Math.max(0, stats.student_count - stats.submitted_count);
  const pendingExtensions = (extensions.data ?? []).filter((r) => r.status === "pending").length;
  // Bài tạo ở trang Bài tập / phòng live khai loại trong starter_code (language rỗng); backend cũ vẫn báo "code" cho bài đó.
  const kind = resolveAssignmentKind(a.kind, detail?.starter_code);
  const meta = [
    a.class_name,
    TYPE_LABEL[a.type] ?? a.type,
    KIND_LABEL[kind] ?? kind,
    a.end_time ? `Hạn ${formatShortDateTime(a.end_time)}` : "Chưa có hạn nộp",
    STATUS_LABEL[a.status] ?? a.status,
  ].filter(Boolean);

  return (
    <div className="space-y-4">
      <nav aria-label="Đường dẫn" className="text-sm text-muted-foreground">
        <Link href="/teacher/assignments" className="hover:underline">
          Bài tập
        </Link>
        <span aria-hidden="true"> / </span>
        <span aria-current="page">{a.title}</span>
      </nav>

      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">{a.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{meta.join(" · ")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canWrite && a.status === "draft" && (
            <PublishDraftAction assignmentId={a.id} title={a.title} className={a.class_name} label="Công bố" />
          )}
          {canWrite && (
            <Button variant="outline" asChild>
              <Link href={assignmentEditHref(a.id)}>Sửa đề</Link>
            </Button>
          )}
          {canWrite && (queueCount ?? 0) > 0 && (
            <Button asChild>
              <Link href={quickGradeHref(a.id)}>Chấm nhanh ({queueCount})</Link>
            </Button>
          )}
        </div>
      </header>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="overview">Tổng quan</TabsTrigger>
          <TabsTrigger value="submissions">
            Bài nộp <span className="ml-1 tabular-nums text-muted-foreground">{stats.submitted_count}</span>
          </TabsTrigger>
          <TabsTrigger value="missing">
            Chưa nộp <span className="ml-1 tabular-nums text-muted-foreground">{notSubmitted}</span>
          </TabsTrigger>
          <TabsTrigger value="extensions">
            Gia hạn
            {pendingExtensions > 0 && <span className="ml-1 tabular-nums text-muted-foreground">{pendingExtensions}</span>}
          </TabsTrigger>
          <TabsTrigger value="settings">Cài đặt</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="pt-4">
          <OverviewTab stats={stats} kind={kind} />
        </TabsContent>
        <TabsContent value="submissions" className="pt-4">
          {tab === "submissions" && <SubmissionsTab assignment={a} />}
        </TabsContent>
        <TabsContent value="missing" className="pt-4">
          {tab === "missing" && <MissingTab assignment={a} detail={detail} />}
        </TabsContent>
        <TabsContent value="extensions" className="pt-4">
          <ExtensionsTab
            assignmentId={a.id}
            requests={extensions.data}
            isLoading={extensions.isLoading}
            error={extensions.error}
          />
        </TabsContent>
        <TabsContent value="settings" className="pt-4">
          <SettingsTab assignment={a} submittedCount={stats.submitted_count} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
