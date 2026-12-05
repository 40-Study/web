"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useUpdateLesson } from "@/hooks/queries/use-lessons";
import { parseLessonMinutes } from "@/lib/lesson-minutes";
import type { Lesson } from "@/types/lesson";

/**
 * Hộp thoại sửa thông tin bài học (PUT /lessons/:id): tên, mô tả, thời lượng, cho xem trước, bắt buộc.
 * Trước đây các trường này chỉ đặt được lúc tạo bài. Cùng luật thời lượng với hộp thoại "Thêm bài học"
 * (số phút nguyên 0..1440). Chỉ mount khi đang mở để form khởi tạo từ bài hiện có.
 */
export function EditLessonDialog({
  courseId,
  lesson,
  onClose,
}: {
  courseId: string;
  lesson: Lesson;
  onClose: () => void;
}) {
  const updateLesson = useUpdateLesson(courseId, lesson.section_id);
  const [title, setTitle] = useState(lesson.title);
  const [description, setDescription] = useState(lesson.description ?? "");
  const [duration, setDuration] = useState(lesson.duration_minutes ? String(lesson.duration_minutes) : "");
  const [isPreview, setIsPreview] = useState(!!lesson.is_preview);
  // Bài không khai báo is_mandatory coi là bắt buộc (mặc định lúc tạo).
  const [isMandatory, setIsMandatory] = useState(lesson.is_mandatory !== false);

  const trimmedTitle = title.trim();
  const titleTooShort = trimmedTitle.length < 2;
  const minutes = parseLessonMinutes(duration);
  const busy = updateLesson.isPending;
  const canSave = !titleTooShort && minutes.kind !== "invalid" && !busy;

  const handleSave = () => {
    if (!canSave) return;
    updateLesson.mutate(
      {
        id: lesson.id,
        data: {
          title: trimmedTitle,
          // Chuỗi rỗng vẫn được gửi để xoá mô tả cũ; backend coi trường vắng mặt là "giữ nguyên".
          description: description.trim(),
          // Ô trống = 0 phút (chưa rõ); backend không có cách "bỏ" thời lượng khác 0.
          duration_minutes: minutes.kind === "valid" ? minutes.minutes : 0,
          is_preview: isPreview,
          is_mandatory: isMandatory,
        },
      },
      { onSuccess: onClose }
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Sửa bài học</DialogTitle>
          <DialogDescription>Nội dung (video, bài viết, bài tập) vẫn sửa ở danh sách bên dưới bài học.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="edit-lesson-title">Tên bài học *</Label>
            <Input
              id="edit-lesson-title"
              value={title}
              maxLength={255}
              onChange={(e) => setTitle(e.target.value)}
              aria-invalid={titleTooShort}
            />
            {titleTooShort && (
              <p role="alert" className="text-xs text-red-600">Tên bài học tối thiểu 2 ký tự.</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-lesson-description">Mô tả</Label>
            <Textarea
              id="edit-lesson-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Nội dung bài học..."
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-lesson-duration">Thời lượng (phút)</Label>
              {/* type="text" như ô tạo bài: ô number đọc "1e", "-" thành "" nên lưu im lặng. */}
              <Input
                id="edit-lesson-duration"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="Tuỳ chọn"
                aria-invalid={minutes.kind === "invalid"}
                aria-describedby="edit-lesson-duration-hint"
              />
              {minutes.kind === "invalid" ? (
                <p id="edit-lesson-duration-hint" role="alert" className="text-xs text-red-600">
                  {minutes.message}
                </p>
              ) : (
                <p id="edit-lesson-duration-hint" className="text-xs text-muted-foreground">Để trống nếu chưa rõ.</p>
              )}
            </div>
            <div className="space-y-3 pt-6">
              <div className="flex items-center justify-between">
                <Label htmlFor="edit-lesson-preview" className="text-sm">Cho xem trước</Label>
                <Switch id="edit-lesson-preview" checked={isPreview} onCheckedChange={setIsPreview} />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="edit-lesson-mandatory" className="text-sm">Bắt buộc</Label>
                <Switch id="edit-lesson-mandatory" checked={isMandatory} onCheckedChange={setIsMandatory} />
              </div>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Huỷ</Button>
          <Button onClick={handleSave} disabled={!canSave}>
            {busy && <Loader2 className="w-4 h-4 animate-spin mr-1" />}
            Lưu
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
