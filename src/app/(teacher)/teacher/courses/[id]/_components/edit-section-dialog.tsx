"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useUpdateSection } from "@/hooks/queries/use-sections";
import type { Section } from "@/types/section";

/**
 * Hộp thoại sửa tên/mô tả chương (PUT /courses/:course_id/sections/:id).
 * Trước đây header chương chỉ có nút kéo và nút xoá nên gõ sai tên phải xoá cả chương (mất luôn bài bên trong).
 * Chỉ mount khi đang mở: form khởi tạo từ chương hiện có và không bị ghi đè khi danh sách tải lại nền.
 */
export function EditSectionDialog({
  courseId,
  section,
  onClose,
}: {
  courseId: string;
  section: Section;
  onClose: () => void;
}) {
  const updateSection = useUpdateSection(courseId);
  const [title, setTitle] = useState(section.title);
  const [description, setDescription] = useState(section.description ?? "");

  const trimmedTitle = title.trim();
  // Backend: tên 2..255 ký tự.
  const titleTooShort = trimmedTitle.length < 2;
  const busy = updateSection.isPending;

  const handleSave = () => {
    if (titleTooShort || busy) return;
    // Mô tả rỗng vẫn được gửi để xoá mô tả cũ; backend coi trường vắng mặt là "giữ nguyên".
    updateSection.mutate(
      { id: section.id, data: { title: trimmedTitle, description: description.trim() } },
      { onSuccess: onClose }
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sửa chương</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="edit-section-title">Tên chương *</Label>
            <Input
              id="edit-section-title"
              value={title}
              maxLength={255}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSave()}
              aria-invalid={titleTooShort}
            />
            {titleTooShort && (
              <p role="alert" className="text-xs text-red-600">Tên chương tối thiểu 2 ký tự.</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-section-description">Mô tả</Label>
            <Textarea
              id="edit-section-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả ngắn về nội dung chương..."
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Huỷ</Button>
          <Button onClick={handleSave} disabled={titleTooShort || busy}>
            {busy && <Loader2 className="w-4 h-4 animate-spin mr-1" />}
            Lưu
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
