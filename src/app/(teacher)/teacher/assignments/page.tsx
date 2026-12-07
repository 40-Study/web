"use client";

/**
 * /teacher/assignments — "Bài tập" của giảng viên. Mặc định là "Việc cần làm" (A1): việc gấp nhất lên đầu, thao tác ngay
 * tại dòng. Tab "Tất cả bài tập" (A2) có Danh sách lọc được và cách xem phụ "Khoá → Lớp → Buổi" (luồng giao bài cũ, vẫn là
 * nơi tạo bài). Trạng thái tab / cách xem / phạm vi nằm trên URL (`?tab=all&view=tree&scope=org`) để quay lại đúng chỗ.
 * Link cũ `?courseId=&classId=` (trang lớp, trang bài học) mở thẳng Khoá → Lớp → Buổi.
 */

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { TodoView } from "@/components/teacher-assignments/todo-view";
import { AllAssignmentsList } from "@/components/teacher-assignments/all-assignments-list";
import { useCanUseOrgScope, useTeacherTodoCount } from "@/hooks/queries/use-assignment-manage";
import type { ManageScope } from "@/services/assignment-manage.service";
import { AssignmentTreeView } from "./assignment-tree-view";

type PageTab = "todo" | "all";
type AllView = "list" | "tree";

export default function TeacherAssignmentsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const canUseOrg = useCanUseOrgScope();

  const legacyTree = !!(searchParams.get("courseId") || searchParams.get("classId") || searchParams.get("lessonId"));
  const tab: PageTab = (searchParams.get("tab") as PageTab) === "all" || (!searchParams.get("tab") && legacyTree) ? "all" : "todo";
  const view: AllView = searchParams.get("view") === "tree" || (!searchParams.get("view") && legacyTree) ? "tree" : "list";
  const scope: ManageScope = canUseOrg && searchParams.get("scope") === "org" ? "org" : "me";

  // Đọc cùng khoá cache với badge menu; chỉ badge làm mới định kỳ.
  const { data: count } = useTeacherTodoCount(true, scope, { poll: false });
  const todoCount = scope === "org" ? count?.org_badge_count ?? undefined : count?.badge_count;

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    // Đổi tab / cách xem bằng tay: ghi giá trị tường minh và bỏ tham số của link cũ, nếu không link cũ sẽ khoá trang ở
    // Khoá → Lớp → Buổi (tab/view suy ra từ courseId/classId khi không có tham số).
    if ("tab" in patch || "view" in patch) {
      for (const k of ["courseId", "classId", "sessionId", "lessonId"]) next.delete(k);
    }
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Bài tập"
        description={
          tab === "todo"
            ? scope === "org"
              ? "Những việc cần xử lý ở các lớp trong tổ chức, sắp theo mức gấp."
              : "Những việc cần bạn xử lý, sắp theo mức gấp."
            : view === "tree"
              ? "Giao bài theo Khoá → Lớp → Buổi ở các lớp của bạn."
              : scope === "org"
              ? "Mọi bài tập của các lớp trong tổ chức."
              : "Mọi bài tập bạn đã giao, ở mọi lớp."
        }
        className="mb-2"
        actions={
          <>
            {/* Khoá → Lớp → Buổi luôn là các lớp của chính bạn: ẩn phạm vi để không gây hiểu nhầm. */}
            {canUseOrg && !(tab === "all" && view === "tree") && (
              <ToggleGroup
                type="single"
                value={scope}
                onValueChange={(v) => v && update({ scope: v === "org" ? "org" : null })}
                aria-label="Phạm vi"
                variant="outline"
              >
                <ToggleGroupItem value="me">Của tôi</ToggleGroupItem>
                <ToggleGroupItem value="org">Toàn tổ chức</ToggleGroupItem>
              </ToggleGroup>
            )}
            <Button onClick={() => update({ tab: "all", view: "tree" })}>
              <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
              Tạo bài tập
            </Button>
          </>
        }
      />

      <Tabs value={tab} onValueChange={(v) => update({ tab: v === "all" ? "all" : "todo" })}>
        <TabsList>
          <TabsTrigger value="todo">
            Việc cần làm
            {todoCount !== undefined && todoCount > 0 && (
              <span className="ml-1.5 tabular-nums text-muted-foreground" aria-label={`${todoCount} việc`}>
                {todoCount}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="all">Tất cả bài tập</TabsTrigger>
        </TabsList>

        <TabsContent value="todo" className="pt-4">
          <TodoView scope={scope} onShowAll={() => update({ tab: "all", view: "list" })} onScopeForbidden={() => update({ scope: null })} />
        </TabsContent>

        <TabsContent value="all" className="space-y-4 pt-4">
          <ToggleGroup
            type="single"
            value={view}
            onValueChange={(v) => v && update({ tab: "all", view: v === "tree" ? "tree" : "list" })}
            aria-label="Cách xem"
            variant="outline"
            className="justify-start"
          >
            <ToggleGroupItem value="list">Danh sách</ToggleGroupItem>
            <ToggleGroupItem value="tree">Khoá → Lớp → Buổi</ToggleGroupItem>
          </ToggleGroup>
          {view === "list" ? <AllAssignmentsList scope={scope} /> : <AssignmentTreeView />}
        </TabsContent>
      </Tabs>
    </div>
  );
}
