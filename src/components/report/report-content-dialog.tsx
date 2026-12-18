"use client";

import { useState } from "react";
import { ApiError } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { useCreateReport } from "@/hooks/queries/use-reports";
import type { ReportReason, ReportedType } from "@/services/report.service";

/** Khớp backend CreateReportDTO: reason ∈ spam|inappropriate|copyright|harassment|other. */
export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: "inappropriate", label: "Nội dung không phù hợp" },
  { value: "spam", label: "Spam hoặc quảng cáo" },
  { value: "copyright", label: "Vi phạm bản quyền" },
  { value: "harassment", label: "Quấy rối hoặc xúc phạm" },
  { value: "other", label: "Lý do khác" },
];

const DESCRIPTION_MAX = 1000;
const REPORT_DUPLICATE_CODE = "ERR_REPORT_DUPLICATE";

interface ReportContentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Backend chỉ nhận course | review | discussion | user. */
  targetType: Extract<ReportedType, "course" | "review" | "discussion" | "user">;
  targetId: string;
  /** Tên đối tượng hiện trong mô tả hộp thoại. */
  targetLabel?: string;
}

/** Chỉ dựng khi mở (nơi gọi tự bảo đảm) nên trạng thái form luôn mới cho mỗi lần báo cáo. */
export function ReportContentDialog({ open, onOpenChange, targetType, targetId, targetLabel }: ReportContentDialogProps) {
  const [reason, setReason] = useState<ReportReason | "">("");
  const [description, setDescription] = useState("");
  const createReport = useCreateReport();

  const submit = () => {
    if (!reason || createReport.isPending) return;
    createReport.mutate(
      {
        reported_type: targetType,
        reported_id: targetId,
        reason,
        description: description.trim() || undefined,
      },
      {
        onSuccess: () => onOpenChange(false),
        // Đã báo cáo rồi thì không còn gì để sửa: hook đã hiện câu giải thích, đóng hộp thoại.
        onError: (error) => {
          if (error instanceof ApiError && error.code === REPORT_DUPLICATE_CODE) onOpenChange(false);
        },
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next || !createReport.isPending) && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Báo cáo nội dung</DialogTitle>
          <DialogDescription>
            {targetLabel ? `Cho chúng tôi biết vấn đề của “${targetLabel}”.` : "Cho chúng tôi biết vấn đề của nội dung này."}{" "}
            Báo cáo được gửi tới đội ngũ kiểm duyệt.
          </DialogDescription>
        </DialogHeader>

        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-foreground">Lý do</legend>
          <RadioGroup value={reason} onValueChange={(v) => setReason(v as ReportReason)}>
            {REPORT_REASONS.map((item) => (
              <div key={item.value} className="flex items-center gap-3">
                <RadioGroupItem id={`report-reason-${item.value}`} value={item.value} />
                <Label htmlFor={`report-reason-${item.value}`}>{item.label}</Label>
              </div>
            ))}
          </RadioGroup>
        </fieldset>

        <div className="space-y-1.5">
          <Label htmlFor="report-description">Mô tả thêm (không bắt buộc)</Label>
          <Textarea
            id="report-description"
            rows={3}
            maxLength={DESCRIPTION_MAX}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Mô tả cụ thể để kiểm duyệt viên xử lý nhanh hơn..."
          />
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={createReport.isPending}>
            Huỷ
          </Button>
          <Button type="button" onClick={submit} disabled={!reason || createReport.isPending}>
            {createReport.isPending ? "Đang gửi..." : "Gửi báo cáo"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
