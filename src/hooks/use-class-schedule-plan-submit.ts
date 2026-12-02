"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import type { PlanServerError } from "@/components/teacher/class-schedule-plan-editor";
import { getErrorMessage } from "@/lib/error-messages";
import { planErrorRow, type PlanDraftState } from "@/lib/schedule-plan-draft";
import { formatVnDateOnly } from "@/lib/vn-datetime";
import { schedulePlanService } from "@/services/schedule-plan.service";

/**
 * Trạng thái lưu lịch theo khung chương trình cho một lớp (form tạo lớp, tab Lịch): bản lịch hiện tại của editor, lỗi backend của lần
 * xác nhận gần nhất (kèm dòng bị từ chối) và `confirm(classId)`. Lỗi không xoá bản lịch: giảng viên sửa rồi xác nhận lại cho đúng lớp.
 */
export function useClassSchedulePlanSubmit() {
  const [plan, setPlanState] = useState<PlanDraftState>({ status: "none" });
  const [serverError, setServerError] = useState<PlanServerError | null>(null);
  const [saving, setSaving] = useState(false);

  // Giảng viên sửa bản lịch: lỗi của lần xác nhận trước không còn đúng.
  const onStateChange = useCallback((next: PlanDraftState) => {
    setPlanState(next);
    setServerError(null);
  }, []);

  /** Xác nhận bản lịch cho lớp `classId`; true khi đã lưu. Chỉ gọi khi `plan.status === "ready"`. */
  const confirm = useCallback(
    async (classId: string, failureTitle: string): Promise<boolean> => {
      if (plan.status !== "ready") return false;
      setSaving(true);
      try {
        const saved = await schedulePlanService.confirm(classId, plan.request);
        toast.success("Đã xác nhận lịch", { description: `${saved.session_count} buổi học, đến ${formatVnDateOnly(saved.end_date)}.` });
        return true;
      } catch (error) {
        const message = getErrorMessage(error, "Không lưu được lịch");
        setServerError({ index: planErrorRow(error), message });
        toast.error(failureTitle, { description: message });
        return false;
      } finally {
        setSaving(false);
      }
    },
    [plan],
  );

  return { plan, serverError, saving, onStateChange, confirm };
}
