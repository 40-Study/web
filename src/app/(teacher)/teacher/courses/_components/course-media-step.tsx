"use client";

import { useCallback, useRef, useState } from "react";
import { SafeImage } from "@/components/ui/safe-image";
import { Film, ImageIcon, Loader2, Plus, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { approvalErrorMessage } from "@/lib/approval-errors";
import { useVideoUpload } from "@/hooks/use-video-upload";
import type { CourseFormData, UpdateCourseFormField } from "./course-form-model";

/** Bước "Hình ảnh & Mô tả" — dùng chung trang tạo và trang sửa khoá. */
export const PREVIEW_VIDEO_NEEDS_COURSE_NOTE =
  "Lưu khoá học trước, sau đó tải video giới thiệu";
export const PREVIEW_VIDEO_UPLOAD_ERROR =
  "Không thể tải video giới thiệu lên. Vui lòng kiểm tra tệp rồi thử lại.";

export function CourseMediaStep({
  formData,
  update,
  courseId,
  onThumbnailUploadingChange,
}: {
  formData: CourseFormData;
  update: UpdateCourseFormField;
  /** Id khoá học đã tạo. Chưa có (trang tạo) thì chưa thể tải video lên: backend cần UUID của khoá làm resource_id. */
  courseId?: string;
  /**
   * QA-B-04: báo trạng thái đang tải ảnh bìa lên cho trang cha. Bước này bị unmount khi chuyển bước, nên trang
   * cha phải tự giữ cờ để khoá nút "Tạo khoá"/"Lưu" (trước đây bấm tạo lúc đang tải thì gửi thumbnail_url null).
   */
  onThumbnailUploadingChange?: (uploading: boolean) => void;
}) {
  const thumbnailInputRef = useRef<HTMLInputElement>(null);
  const thumbnailRequestRef = useRef<AbortController | null>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const [thumbnailUploading, setThumbnailUploadingLocal] = useState(false);
  const setThumbnailUploading = useCallback(
    (uploading: boolean) => {
      setThumbnailUploadingLocal(uploading);
      onThumbnailUploadingChange?.(uploading);
    },
    [onThumbnailUploadingChange],
  );
  const [isDragging, setIsDragging] = useState(false);
  // Giá trị mới nhất của form cho các callback bất đồng bộ (tránh closure cũ).
  const formRef = useRef(formData);
  formRef.current = formData;
  /**
   * Ảnh bìa đã có trước khi chọn ảnh mới. Ảnh mới tải lỗi thì khôi phục ảnh này: trước đây URL bị xoá ngay khi chọn,
   * tải lỗi mà vẫn bấm Lưu thì gửi `thumbnail_url` rỗng và backend xoá mất ảnh bìa đang dùng.
   */
  const savedCoverRef = useRef<string | null>(null);

  /** Ảnh xem trước tạo bằng `URL.createObjectURL` phải được giải phóng khi bị thay hoặc xoá. */
  const releasePreview = useCallback((url: string) => {
    if (url.startsWith("blob:")) URL.revokeObjectURL(url);
  }, []);
  const videoUpload = useVideoUpload();

  // Shared thumbnail processing (used by both click & drag-drop)
  const processThumbnail = useCallback(async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Vui lòng chọn file ảnh (JPG, PNG)");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Ảnh không được vượt quá 5MB");
      return;
    }

    thumbnailRequestRef.current?.abort();
    const request = new AbortController();
    thumbnailRequestRef.current = request;
    const current = formRef.current;
    // Chỉ ghi nhớ ảnh đã tải lên thật (có URL); thử lại sau lỗi thì URL đang rỗng, giữ ảnh đã nhớ trước đó.
    if (current.thumbnail_url) savedCoverRef.current = current.thumbnail_url;
    if (current.thumbnail_preview !== current.thumbnail_url) releasePreview(current.thumbnail_preview);
    const previewUrl = URL.createObjectURL(file);
    update("thumbnail_file", file);
    update("thumbnail_preview", previewUrl);
    // A preview represents this file, so its URL must never belong to the previous cover.
    update("thumbnail_url", "");

    setThumbnailUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await api.post<{ message: string; data: { url: string } }>("/upload", fd, {
        headers: { "Content-Type": "multipart/form-data" },
        signal: request.signal,
      });
      if (thumbnailRequestRef.current !== request) return;
      update("thumbnail_url", res.data.data.url);
      savedCoverRef.current = null;
      toast.success("Tải ảnh bìa thành công");
    } catch {
      if (thumbnailRequestRef.current !== request) return;
      const saved = savedCoverRef.current;
      if (saved) {
        // Giữ ảnh bìa cũ: form trở lại đúng trạng thái đã lưu, nút Lưu không xoá ảnh ở backend.
        releasePreview(previewUrl);
        update("thumbnail_file", null);
        update("thumbnail_preview", saved);
        update("thumbnail_url", saved);
        savedCoverRef.current = null;
        toast.error("Chưa tải được ảnh bìa mới, vẫn giữ ảnh bìa cũ. Hãy thử chọn lại ảnh.");
      } else {
        toast.error("Chưa tải được ảnh bìa. Hãy thử tải lại hoặc xoá ảnh đã chọn.");
      }
    } finally {
      if (thumbnailRequestRef.current === request) {
        thumbnailRequestRef.current = null;
        setThumbnailUploading(false);
      }
    }
  }, [update, setThumbnailUploading, releasePreview]);

  const handleThumbnailSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processThumbnail(file);
    // Selecting the same file after a failed upload must trigger change again.
    e.target.value = "";
  };

  // Drag & Drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processThumbnail(file);
  };

  const handleVideoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !courseId) return;

    if (!file.type.startsWith("video/")) {
      toast.error("Vui lòng chọn file video");
      return;
    }

    update("preview_video_file", file);

    const uploadId = await videoUpload.upload(file, courseId, "preview_video");
    if (uploadId) {
      update("video_upload_id", uploadId);
      update("preview_video_url", `/videos/${uploadId}`);
    }
  };

  const removeThumbnail = () => {
    thumbnailRequestRef.current?.abort();
    thumbnailRequestRef.current = null;
    setThumbnailUploading(false);
    if (thumbnailInputRef.current) thumbnailInputRef.current.value = "";
    // Xoá có chủ đích: không khôi phục ảnh cũ nữa.
    savedCoverRef.current = null;
    releasePreview(formData.thumbnail_preview);
    update("thumbnail_file", null);
    update("thumbnail_preview", "");
    update("thumbnail_url", "");
  };

  const removeVideo = () => {
    update("preview_video_file", null);
    update("preview_video_url", "");
    update("video_upload_id", "");
    videoUpload.reset();
  };

  // List helpers for objectives/requirements/target_audience
  const updateList = (field: "objectives" | "requirements" | "target_audience", index: number, value: string) => {
    const list = [...formData[field]];
    list[index] = value;
    update(field, list);
  };

  const addToList = (field: "objectives" | "requirements" | "target_audience") => {
    update(field, [...formData[field], ""]);
  };

  const removeFromList = (field: "objectives" | "requirements" | "target_audience", index: number) => {
    if (formData[field].length <= 1) return;
    update(field, formData[field].filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-foreground">Hình ảnh & Mô tả</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Thêm ảnh bìa, video giới thiệu và mô tả chi tiết
        </p>
      </div>

      {/* Thumbnail Upload */}
      <div className="space-y-2">
        <Label>
          Ảnh bìa khoá học <span className="text-red-600">*</span>
        </Label>
        {/* eslint-disable-next-line react/forbid-elements -- ô chọn tệp ẩn, được vùng kéo thả/nút mở */}
        <input
          ref={thumbnailInputRef}
          aria-label="Ảnh bìa khoá học"
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleThumbnailSelect}
        />

        {formData.thumbnail_preview ? (
          <div className="relative rounded-xl overflow-hidden border bg-muted aspect-video max-w-md">
            <SafeImage
              src={formData.thumbnail_preview}
              alt="Xem trước ảnh bìa"
              fill
              sizes="448px"
              className="object-cover"
            />
            {thumbnailUploading && (
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                <Loader2 className="w-8 h-8 text-white animate-spin" />
              </div>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Xoá ảnh bìa"
              onClick={removeThumbnail}
              className="absolute top-2 right-2 h-8 w-8 rounded-full bg-black/60 text-white hover:bg-black/80 hover:text-white"
            >
              <X className="w-4 h-4" />
            </Button>
            {formData.thumbnail_url && (
              <div className="absolute bottom-2 left-2">
                <Badge className="bg-green-600 text-white text-xs">Đã tải lên</Badge>
              </div>
            )}
          </div>
        ) : (
          <Button
            type="button"
            variant="ghost"
            onClick={() => thumbnailInputRef.current?.click()}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={cn(
              "h-auto w-full max-w-md aspect-video flex-col gap-2 whitespace-normal border-2 border-dashed rounded-xl font-normal transition-colors",
              isDragging
                ? "border-primary-500 bg-primary-100/60 scale-[1.02]"
                : "hover:border-primary-400 hover:bg-primary-50/50"
            )}
          >
            <ImageIcon className={cn("w-10 h-10", isDragging ? "text-primary-600 dark:text-primary-400" : "text-muted-foreground")} />
            <p className="text-sm font-medium">
              {isDragging ? "Thả ảnh vào đây!" : "Kéo thả ảnh hoặc click để chọn"}
            </p>
            <p className="text-xs text-muted-foreground">
              1280x720px khuyến nghị. JPG, PNG. Tối đa 5MB
            </p>
          </Button>
        )}
        {formData.thumbnail_file && !formData.thumbnail_url && !thumbnailUploading && (
          <Button type="button" variant="outline" size="sm"
            onClick={() => { if (formData.thumbnail_file) void processThumbnail(formData.thumbnail_file); }}>
            Thử tải ảnh lại
          </Button>
        )}
      </div>

      {/* Video Upload */}
      <div className="space-y-2">
        <Label>Video giới thiệu</Label>
        {/* eslint-disable-next-line react/forbid-elements -- ô chọn tệp ẩn, được nút Tải video lên mở */}
        <input
          ref={videoInputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={handleVideoSelect}
        />

        {formData.preview_video_file || videoUpload.isUploading ? (
          <div className="max-w-md border rounded-xl p-4 bg-muted/50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center shrink-0 dark:bg-blue-500/15">
                <Film className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">
                  {formData.preview_video_file?.name || "Video"}
                </p>
                {videoUpload.isUploading ? (
                  <div className="mt-1.5">
                    <div className="h-1.5 bg-muted-foreground/20 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary-600 rounded-full transition-all"
                        style={{ width: `${videoUpload.progress}%` }}
                      />
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Đang tải lên... {videoUpload.progress}%
                    </p>
                  </div>
                ) : videoUpload.uploadId ? (
                  <p className="text-xs text-green-700 mt-0.5">Tải lên thành công</p>
                ) : videoUpload.error ? (
                  <p className="text-xs text-red-600 mt-0.5" role="alert">
                    {approvalErrorMessage(videoUpload.error, PREVIEW_VIDEO_UPLOAD_ERROR)}
                  </p>
                ) : null}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Xoá video"
                onClick={removeVideo}
                className="h-8 w-8 rounded-full text-muted-foreground hover:text-red-500"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          </div>
        ) : (
          // D7 (QA vòng 2): xếp dọc trên mobile. QA-B-22: ô URL từng đặt cạnh nút tải lên, cao như nút nên
          // dễ tưởng là nút; nay là một ô nhập có nhãn riêng nằm dưới, rộng hết khối.
          <div className="space-y-3 max-w-md">
            <Button
              type="button"
              variant="ghost"
              disabled={!courseId}
              onClick={() => videoInputRef.current?.click()}
              className="h-auto w-full flex-col gap-2 whitespace-normal rounded-xl border-2 border-dashed p-4 font-normal hover:border-primary-400 hover:bg-primary-50/50 transition-colors"
            >
              <Upload className="w-6 h-6 text-muted-foreground" />
              <p className="text-sm font-medium">Tải video lên</p>
              <p className="text-xs text-muted-foreground">
                {courseId ? "MP4, WebM. Tối đa 500MB" : PREVIEW_VIDEO_NEEDS_COURSE_NOTE}
              </p>
            </Button>
            <div className="space-y-1.5">
              <Label htmlFor="preview-video-url" className="text-xs font-normal text-muted-foreground">
                Hoặc dán đường dẫn video YouTube, Vimeo
              </Label>
              <Input
                id="preview-video-url"
                type="url"
                inputMode="url"
                placeholder="https://www.youtube.com/watch?v=..."
                value={formData.preview_video_url}
                onChange={(e) => update("preview_video_url", e.target.value)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Description */}
      <div className="space-y-2">
        <Label>
          Mô tả chi tiết <span className="text-red-600">*</span>
        </Label>
        <Textarea
          placeholder="Mô tả chi tiết khoá học: nội dung sẽ học, phương pháp giảng dạy, kết quả đạt được..."
          value={formData.description}
          onChange={(e) => update("description", e.target.value)}
          rows={6}
          className="resize-y"
        />
      </div>

      {/* Objectives */}
      <div className="space-y-3">
        <Label>Bạn sẽ học được gì</Label>
        {formData.objectives.map((obj, i) => (
          <div key={i} className="flex gap-2">
            <Input
              placeholder={`Mục tiêu ${i + 1}`}
              value={obj}
              onChange={(e) => updateList("objectives", i, e.target.value)}
            />
            {formData.objectives.length > 1 && (
              <Button variant="ghost" size="icon" aria-label={`Xoá mục tiêu ${i + 1}`} onClick={() => removeFromList("objectives", i)}>
                <Trash2 className="w-4 h-4 text-red-400" />
              </Button>
            )}
          </div>
        ))}
        <Button variant="outline" size="sm" onClick={() => addToList("objectives")} className="gap-1">
          <Plus className="w-3 h-3" /> Thêm mục tiêu
        </Button>
      </div>

      {/* Requirements */}
      <div className="space-y-3">
        <Label>Yêu cầu tiên quyết</Label>
        {formData.requirements.map((req, i) => (
          <div key={i} className="flex gap-2">
            <Input
              placeholder={`Yêu cầu ${i + 1}`}
              value={req}
              onChange={(e) => updateList("requirements", i, e.target.value)}
            />
            {formData.requirements.length > 1 && (
              <Button variant="ghost" size="icon" aria-label={`Xoá yêu cầu ${i + 1}`} onClick={() => removeFromList("requirements", i)}>
                <Trash2 className="w-4 h-4 text-red-400" />
              </Button>
            )}
          </div>
        ))}
        <Button variant="outline" size="sm" onClick={() => addToList("requirements")} className="gap-1">
          <Plus className="w-3 h-3" /> Thêm yêu cầu
        </Button>
      </div>

      {/* Target Audience */}
      <div className="space-y-3">
        <Label>Đối tượng phù hợp</Label>
        {formData.target_audience.map((ta, i) => (
          <div key={i} className="flex gap-2">
            <Input
              placeholder={`Đối tượng ${i + 1}`}
              value={ta}
              onChange={(e) => updateList("target_audience", i, e.target.value)}
            />
            {formData.target_audience.length > 1 && (
              <Button variant="ghost" size="icon" aria-label={`Xoá đối tượng ${i + 1}`} onClick={() => removeFromList("target_audience", i)}>
                <Trash2 className="w-4 h-4 text-red-400" />
              </Button>
            )}
          </div>
        ))}
        <Button variant="outline" size="sm" onClick={() => addToList("target_audience")} className="gap-1">
          <Plus className="w-3 h-3" /> Thêm đối tượng
        </Button>
      </div>
    </div>
  );
}
