"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SessionPendingSkeleton } from "@/components/guards/session-pending-skeleton";
import { AttentionView } from "@/components/teacher/student-insights/attention-view";
import { StudentListView } from "@/components/teacher/student-insights/student-list-view";
import { useStudentInsightList } from "@/hooks/queries/use-student-insights";

type View = "attention" | "list";

/**
 * Quản lý học viên (giảng viên): mặc định "Cần chú ý" (cảnh báo tự động), tab "Danh sách học viên" có chỉ số theo lớp,
 * tìm kiếm, lọc, sắp xếp, xuất CSV theo bộ lọc và mục "Chưa xếp lớp". `?view=list` mở thẳng tab danh sách: đọc bằng
 * useSearchParams ngay lần render đầu (bọc Suspense) nên tab sai không tải dữ liệu trước.
 */
function TeacherStudentsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [view, setView] = useState<View>(() => (searchParams.get("view") === "list" ? "list" : "attention"));

  const changeView = (next: string) => {
    const v: View = next === "list" ? "list" : "attention";
    setView(v);
    const params = new URLSearchParams(searchParams.toString());
    if (v === "list") params.set("view", "list");
    else params.delete("view");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  // Số lượt học viên cần chú ý cho nhãn tab (khoá trùng với số liệu trong tab nên dùng chung cache).
  const attention = useStudentInsightList({ alert_level: "any", page_size: 1 });
  const all = useStudentInsightList({ page_size: 1 }, { enabled: view === "list" });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Học viên</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {view === "attention"
              ? "Học viên có dấu hiệu cần bạn liên hệ, cập nhật mỗi sáng và sau mỗi buổi học."
              : all.data
                ? `${all.data.total.toLocaleString("vi-VN")} lượt học viên trong các lớp bạn phụ trách (mỗi học viên tính một lần cho mỗi lớp).`
                : "Học viên trong các lớp bạn phụ trách."}
          </p>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link href="/teacher/students/thresholds">
            <Settings className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Ngưỡng cảnh báo
          </Link>
        </Button>
      </div>

      <Tabs value={view} onValueChange={changeView}>
        <TabsList aria-label="Chế độ xem học viên">
          <TabsTrigger
            value="attention"
            aria-label={
              attention.data ? `Cần chú ý, ${attention.data.total.toLocaleString("vi-VN")} lượt học viên` : undefined
            }
          >
            Cần chú ý
            {attention.data && (
              <span className="ml-1 font-normal text-muted-foreground" aria-hidden="true">
                {attention.data.total.toLocaleString("vi-VN")}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="list">Danh sách học viên</TabsTrigger>
        </TabsList>
        <TabsContent value="attention" className="mt-6">
          <AttentionView />
        </TabsContent>
        <TabsContent value="list" className="mt-5">
          <StudentListView />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function TeacherStudentsPage() {
  return (
    <Suspense fallback={<SessionPendingSkeleton />}>
      <TeacherStudentsContent />
    </Suspense>
  );
}
