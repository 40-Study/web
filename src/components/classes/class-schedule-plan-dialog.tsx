"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ClassSchedulePlanEditor } from "@/components/teacher/class-schedule-plan-editor";
import { classScheduleKeys } from "@/hooks/queries/use-class-schedule";
import { sessionKeys } from "@/hooks/queries/use-sessions";
import { orgBranchKeys } from "@/hooks/queries/org-branch-keys";
import { useClassSchedulePlanSubmit } from "@/hooks/use-class-schedule-plan-submit";

/**
 * Tab Lịch của lớp chưa có lịch: lập lịch theo khung chương trình cho lớp đã có (đề xuất theo class_id: kiểm trùng với lớp và giảng
 * viên lớp), sửa rồi "Xác nhận lịch". Lỗi xác nhận giữ nguyên hộp thoại và bản lịch, tô dòng bị từ chối.
 */
export function ClassSchedulePlanDialog({ classId, onClose }: { classId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { plan, serverError, saving, onStateChange, confirm } = useClassSchedulePlanSubmit();

  const submit = async () => {
    if (!(await confirm(classId, "Chưa lưu được lịch"))) return;
    queryClient.invalidateQueries({ queryKey: sessionKeys.schedules(classId) });
    queryClient.invalidateQueries({ queryKey: sessionKeys.sessions(classId) });
    queryClient.invalidateQueries({ queryKey: classScheduleKeys.all });
    queryClient.invalidateQueries({ queryKey: orgBranchKeys.scheduleAll() });
    onClose();
  };

  return (
    <Dialog open onOpenChange={(next) => { if (!next && !saving) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Lập lịch theo khung chương trình</DialogTitle>
          <DialogDescription>
            Chọn ngày bắt đầu và lịch tuần để xem đề xuất: mỗi buổi dạy một bài theo thứ tự của khoá. Sửa nếu cần rồi xác nhận.
          </DialogDescription>
        </DialogHeader>
        <ClassSchedulePlanEditor target={{ classId }} onStateChange={onStateChange} serverError={serverError} disabled={saving} />
        {plan.status === "invalid" && <p className="text-sm text-destructive">Lịch còn buổi cần sửa trước khi xác nhận.</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Huỷ</Button>
          <Button onClick={submit} disabled={saving || plan.status !== "ready"}>
            {saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />}
            Xác nhận lịch
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
