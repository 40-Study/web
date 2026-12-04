"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Download, Settings } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AttentionView } from "@/components/teacher/student-insights/attention-view";
import { StudentListView } from "@/components/teacher/student-insights/student-list-view";
import { useStudentInsightList } from "@/hooks/queries/use-student-insights";
import { buildCsv, downloadCsv } from "@/lib/csv-export";
import { teacherService } from "@/services/teacher.service";
import { groupStudents, STUDENT_STATUS_LABEL } from "./group-students";

type View = "attention" | "list";

/**
 * Quản lý học viên (giảng viên): mặc định "Cần chú ý" (cảnh báo tự động), tab "Danh sách học viên" có chỉ số theo lớp,
 * tìm kiếm, lọc, sắp xếp và xuất CSV. `?view=list` mở thẳng tab danh sách (đọc một lần khi vào trang, không cần Suspense).
 */
export default function TeacherStudentsPage() {
  const [view, setView] = useState<View>("attention");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("view") === "list") setView("list");
  }, []);

  const changeView = (next: string) => {
    const v: View = next === "list" ? "list" : "attention";
    setView(v);
    const url = new URL(window.location.href);
    if (v === "list") url.searchParams.set("view", "list");
    else url.searchParams.delete("view");
    window.history.replaceState(window.history.state, "", url.toString());
  };

  // Số học viên (cặp học viên-lớp) cần chú ý cho nhãn tab.
  const attention = useStudentInsightList({ alert_level: "any", page_size: 1 });
  const all = useStudentInsightList({ page_size: 1 });

  // Giữ chức năng xuất CSV cũ (mã HS, phụ huynh, số điện thoại, khoá) — nguồn GET /teachers/me/students.
  const handleExport = async () => {
    setExporting(true);
    try {
      const students = groupStudents(await teacherService.getMyStudents(200));
      const rows = [
        ["Mã học viên", "Họ tên", "Phụ huynh", "Số điện thoại", "Khoá học", "Trạng thái"],
        ...students.map((s) => [
          s.studentId ?? "",
          s.name,
          s.parentName ?? "",
          s.parentPhone ?? "",
          s.courses.map((c) => c.courseName).join("; "),
          STUDENT_STATUS_LABEL[s.status],
        ]),
      ];
      downloadCsv("teacher-students.csv", buildCsv(rows));
    } catch {
      toast.error("Không xuất được danh sách học viên, vui lòng thử lại.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Học viên</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {view === "attention"
              ? "Học viên có dấu hiệu cần bạn liên hệ, cập nhật mỗi sáng và sau mỗi buổi học."
              : all.data
                ? `${all.data.total.toLocaleString("vi-VN")} lượt học viên trong các lớp bạn phụ trách.`
                : "Học viên trong các lớp bạn phụ trách."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {view === "list" && (
            <Button variant="outline" size="sm" onClick={() => void handleExport()} isLoading={exporting} disabled={exporting}>
              <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Xuất CSV
            </Button>
          )}
          <Button variant="outline" size="sm" asChild>
            <Link href="/teacher/students/thresholds">
              <Settings className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Ngưỡng cảnh báo
            </Link>
          </Button>
        </div>
      </div>

      <Tabs value={view} onValueChange={changeView}>
        <TabsList aria-label="Chế độ xem học viên">
          <TabsTrigger value="attention">
            Cần chú ý
            {attention.data && (
              <span className="ml-1 font-normal text-muted-foreground">{attention.data.total.toLocaleString("vi-VN")}</span>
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
