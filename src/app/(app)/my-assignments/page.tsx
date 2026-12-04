"use client";

/**
 * Bài tập của tôi — danh sách từ API thật. Một request `GET /me/assignments` (C16); backend cũ rơi về từng buổi học
 * (`lib/fetch-my-assignments.ts`). Mặc định tab "Cần làm" (còn nhận bài, chưa nộp), nhóm theo hạn; mỗi dòng có tên lớp.
 * Tab theo `?tab=todo|submitted|upcoming|closed` để tải lại / chia sẻ link vẫn đúng tab.
 */

import { Suspense, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { GraduationCap, LayoutGrid, List, Loader2, Search } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/common/page-header";
import { ScrollFadeStrip } from "@/components/common/scroll-fade-strip";
import { QueryState } from "@/components/common/query-state";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { StudentAssignmentRow } from "@/components/student/student-assignment-row";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Assignment } from "@/services/livestream-classroom.service";
import { MY_ASSIGNMENTS_QUERY_KEY, fetchMyAssignments } from "@/lib/fetch-my-assignments";
import {
  ASSIGNMENT_TABS,
  DUE_GROUP_LABELS,
  classifyForStudent,
  countByTab,
  filterAssignments,
  groupTodoByDue,
  parseAssignmentTab,
  sortForTab,
  todoSummary,
  type AssignmentTab,
  type StudentAssignment,
} from "@/lib/student-assignment-grouping";
import { useAuthStore } from "@/stores/auth.store";
import { Toggle } from "@/components/ui/toggle";

// A-02: nơi làm bài (code / tự luận / trắc nghiệm, chạy thử, nộp) đã có sẵn ở phòng livestream. Dùng lại đúng
// màn đó thay vì viết bản thứ hai; tải động vì kéo theo trình soạn thảo nặng mà phần lớn lượt vào trang không dùng.
const AssignmentWorkOverlay = dynamic(
  () => import("@/app/(live)/rooms/[roomName]/tabs/AssignmentWorkOverlay"),
  { ssr: false },
);

const EMPTY_COPY: Record<AssignmentTab, { title: string; description: string }> = {
  todo: { title: "Bạn đã làm hết bài tập", description: "Bài mới của giảng viên sẽ xuất hiện ở đây." },
  submitted: { title: "Chưa có bài nào đã nộp", description: "Bài bạn nộp sẽ hiện ở đây kèm điểm khi giảng viên chấm." },
  upcoming: { title: "Không có bài nào chưa mở", description: "Bài giảng viên chưa công bố hoặc chưa tới giờ mở sẽ hiện ở đây." },
  closed: { title: "Không có bài nào đã đóng", description: "Bài quá hạn nộp mà bạn chưa làm sẽ hiện ở đây." },
};

function MyAssignmentsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tab = parseAssignmentTab(searchParams?.get("tab"));
  const [viewMode, setViewMode] = useState<"grid" | "list">("list");
  const [query, setQuery] = useState("");
  const [classId, setClassId] = useState("");
  const [working, setWorking] = useState<Assignment | null>(null);
  const userId = useAuthStore((s) => s.user?.id);
  const queryClient = useQueryClient();
  // staleTime 30 s và không tải lại khi focus: nộp bài xong mà không làm mới thì danh sách vẫn ghi "Làm bài"
  // và đếm bài đó là việc cần làm (QA5 review #127, mục 3). Làm mới ngay khi nộp và khi đóng màn làm bài.
  const refreshAssignments = () => queryClient.invalidateQueries({ queryKey: MY_ASSIGNMENTS_QUERY_KEY });

  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: MY_ASSIGNMENTS_QUERY_KEY, queryFn: fetchMyAssignments });
  // `GET /me/assignments` trả thêm `class_name` (tên lớp của bài) mà kiểu DTO chung chưa khai báo.
  const assignments: StudentAssignment[] = data ?? [];
  // Q9-STU-01: lỗi API không được đọc thành "0 bài tập"; chỉ coi là lỗi khi chưa có dữ liệu cache.
  const showError = isError && !data;
  // Một mốc "bây giờ" cho cả lượt render để tab, nhóm hạn và dòng không lệch nhau.
  const now = new Date();

  const classified = assignments.map((a) => classifyForStudent(a, now));
  // Chỉ liệt kê lớp có TÊN: không bao giờ hiện id lớp ra giao diện.
  const classOptions = [...new Map(assignments.filter((a) => a.class_id && a.class_name).map((a) => [a.class_id!, a.class_name!])).entries()];
  const filtered = filterAssignments(classified, { classId, query, classNameOf: (a) => a.class_name ?? undefined });
  const counts = countByTab(filtered);
  const inTab = filtered.filter((c) => c.tab === tab);
  const hasFilter = classId !== "" || query.trim() !== "";

  const selectTab = (next: string) => {
    const params = new URLSearchParams(searchParams?.toString());
    params.set("tab", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };
  const clearFilters = () => {
    setQuery("");
    setClassId("");
  };

  const rows = (list: typeof inTab) => (
    <ul className={cn("grid gap-3", viewMode === "grid" ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-3" : "grid-cols-1")}>
      {list.map((entry) => (
        <StudentAssignmentRow key={entry.item.id} entry={entry} onOpen={setWorking} />
      ))}
    </ul>
  );

  return (
    <div className="page-container py-4 sm:py-8">
      <PageHeader
        title="Bài tập của tôi"
        description={isLoading ? "Đang tải..." : showError ? "Chưa tải được danh sách bài tập." : todoSummary(classified)}
        actions={
          // A-07: đường vào điểm số, người chấm và nhận xét của chính học viên
          <Button asChild variant="outline">
            <Link href="/my-grades">
              <GraduationCap className="mr-2 h-4 w-4" aria-hidden="true" />
              Điểm của tôi
            </Link>
          </Button>
        }
      />

      <div className="mb-4 space-y-3">
        {/* A-21: nhãn tab không bẻ dòng và cuộn ngang ở 390px */}
        <ScrollFadeStrip className="-mx-1">
          <Tabs value={tab} onValueChange={selectTab} className="w-max min-w-full px-1 pb-1">
            <TabsList className="w-max justify-start">
              {ASSIGNMENT_TABS.map((t) => (
                <TabsTrigger key={t.key} value={t.key} className="min-h-11 gap-1.5 sm:min-h-0">
                  {t.label}{" "}
                  {counts[t.key] > 0 && (
                    <Badge
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-xs font-semibold",
                        t.key === "todo" && tab !== "todo" ? "bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400" : "bg-muted text-muted-foreground",
                      )}
                    >
                      {counts[t.key]}
                    </Badge>
                  )}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </ScrollFadeStrip>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm bài tập hoặc lớp…"
              aria-label="Tìm bài tập theo tên bài hoặc tên lớp"
              className="pl-9"
            />
          </div>
          {classOptions.length > 1 && (
            <Select value={classId || "all"} onValueChange={(v) => setClassId(v === "all" ? "" : v)}>
              <SelectTrigger aria-label="Lọc theo lớp" className="w-full sm:w-[240px]">
                <SelectValue placeholder="Tất cả lớp" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tất cả lớp</SelectItem>
                {classOptions.map(([id, name]) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {/* Ở 390px lưới và danh sách đều một cột nên ẩn nút chuyển để đủ chỗ */}
          <div className="hidden overflow-hidden rounded-xl border border-border sm:flex">
            {([["list", "Xem dạng danh sách", List], ["grid", "Xem dạng lưới", LayoutGrid]] as const).map(([mode, label, Icon]) => (
              <Toggle
                key={mode}
                aria-label={label}
                pressed={viewMode === mode}
                onPressedChange={() => setViewMode(mode)}
                className="h-9 min-w-9 rounded-none px-2.5 text-muted-foreground data-[state=on]:bg-primary-600 data-[state=on]:text-white data-[state=on]:hover:bg-primary-600 data-[state=on]:hover:text-white"
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </Toggle>
            ))}
          </div>
        </div>
      </div>

      {/* Q10 #148 H1: refetch nền lỗi mà còn danh sách cache thì giữ danh sách + báo "Thử lại" (không nuốt lỗi âm thầm). */}
      {isError && !showError && <StaleDataNotice resourceLabel="danh sách bài tập" onRetry={() => refetch()} />}

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary-500" />
        </div>
      ) : showError ? (
        <QueryState isError error={error} onRetry={() => refetch()} className="mb-6">
          {null}
        </QueryState>
      ) : inTab.length === 0 ? (
        hasFilter ? (
          <EmptyState
            icon={Search}
            title="Không có bài nào khớp"
            description="Thử đổi từ khoá hoặc chọn lớp khác."
            action={<Button variant="outline" onClick={clearFilters}>Xoá bộ lọc</Button>}
          />
        ) : (
          <EmptyState {...EMPTY_COPY[tab]} />
        )
      ) : tab === "todo" ? (
        <div className="space-y-6">
          {groupTodoByDue(inTab, now).map((group) => (
            <section key={group.key} aria-label={DUE_GROUP_LABELS[group.key]} className="space-y-2">
              <h2 className={cn("text-sm font-semibold", group.key === "overdue" ? "text-orange-600 dark:text-orange-400" : "text-foreground")}>
                {DUE_GROUP_LABELS[group.key]} <span className="font-normal text-muted-foreground">· {group.items.length}</span>
              </h2>
              {rows(group.items)}
            </section>
          ))}
        </div>
      ) : (
        rows(sortForTab(inTab, tab))
      )}

      {working && userId && (
        <AssignmentWorkOverlay
          assignmentId={working.id}
          title={working.title}
          userId={userId}
          onSubmitted={refreshAssignments}
          onClose={() => {
            setWorking(null);
            refreshAssignments();
          }}
        />
      )}
    </div>
  );
}

export default function MyAssignmentsPage() {
  // useSearchParams bắt buộc nằm trong Suspense để `next build` không báo thiếu boundary.
  return (
    <Suspense fallback={<Skeleton className="mx-auto mt-6 h-64 w-full max-w-4xl" />}>
      <MyAssignmentsContent />
    </Suspense>
  );
}
