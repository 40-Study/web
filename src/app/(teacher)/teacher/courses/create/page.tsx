"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { SafeImage } from "@/components/ui/safe-image";
import { ChevronLeft, ChevronRight, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn, formatCurrency } from "@/lib/utils";
import { useCreateCourse } from "@/hooks/queries/use-courses";
import { useCategoryList } from "@/hooks/queries/use-categories";
import { toast } from "sonner";
import { DELIVERY_MODE_LABELS } from "@/lib/course-delivery-mode";
import {
  LEVELS,
  initialCourseFormData as initialFormData,
  missingMediaItems,
  toApiLevel,
  validateDiscountPrice,
  validatePrice,
  type CourseFormData,
} from "../_components/course-form-model";
import { CourseBasicInfoStep } from "../_components/course-basic-info-step";
import { CourseMediaStep } from "../_components/course-media-step";
import { CoursePricingStep } from "../_components/course-pricing-step";

// ─── Constants ──────────────────────────────────────────────────────────────

const STEPS = [
  { id: 1, title: "Thông tin cơ bản" },
  { id: 2, title: "Hình ảnh & Mô tả" },
  { id: 3, title: "Cài đặt giá" },
  { id: 4, title: "Hoàn tất" },
];

// Không export: page.tsx của Next chỉ được export các trường hợp lệ (default, metadata...), export lạ làm hỏng build.
const THUMBNAIL_UPLOADING_NOTE = "Đang tải ảnh bìa lên, vui lòng đợi xong rồi tạo khoá.";

// ─── Main Page ──────────────────────────────────────────────────────────────

export default function CreateCoursePage() {
  const router = useRouter();
  const createCourse = useCreateCourse();
  const [currentStep, setCurrentStep] = useState(1);
  const [formData, setFormData] = useState<CourseFormData>(initialFormData);
  // QA-B-04: cờ nằm ở trang (không ở bước 2) vì bước 2 unmount khi chuyển bước mà upload vẫn chạy tiếp.
  const [thumbnailUploading, setThumbnailUploading] = useState(false);
  const submitDisabled = createCourse.isPending || thumbnailUploading;
  // Q7-T04: "Lưu nháp" thiếu giá không còn nhảy sang bước 3; ở yên bước hiện tại và hiện lý do (tính lại theo form,
  // nên tự mất khi giá được sửa đúng).
  const [draftBlocked, setDraftBlocked] = useState(false);

  /** Mọi lần đổi bước dùng hàm này: lý do chặn lưu nháp chỉ thuộc về lần bấm lưu vừa rồi, sang bước khác thì bỏ (L4). */
  const goToStep = (step: number | ((s: number) => number)) => {
    setDraftBlocked(false);
    setCurrentStep(step);
  };

  const update = useCallback(<K extends keyof CourseFormData>(key: K, value: CourseFormData[K]) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  }, []);

  const mediaMissing = currentStep === 2 ? missingMediaItems(formData, thumbnailUploading) : [];

  /** Bước `id` đã đủ điều kiện chưa: dấu tick của thanh bước dựa trên cái này, không dựa vào vị trí bước hiện tại. */
  const isStepValid = (id: number) => {
    if (id === 1) return formData.title.trim().length > 0;
    if (id === 2) return missingMediaItems(formData, false).length === 0;
    if (id === 3) return validatePrice(formData) === null && validateDiscountPrice(formData) === null;
    return true;
  };
  const priceBlockError = validatePrice(formData) ?? validateDiscountPrice(formData);

  const canGoNext = () => {
    if (currentStep === 1) return formData.title.trim().length > 0;
    if (currentStep === 2) return mediaMissing.length === 0;
    // Bước "Cài đặt giá": khoá "Có phí" phải có giá > 0 và giá khuyến mãi hợp lệ (lý do hiện ngay dưới ô nhập).
    if (currentStep === 3) return validatePrice(formData) === null && validateDiscountPrice(formData) === null;
    return true;
  };

  /**
   * Lưu/tạo khoá chỉ khi ảnh bìa đã tải xong và giá bán, giá khuyến mãi hợp lệ; giá sai thì giữ nguyên bước hiện
   * tại, hiện lý do kèm nút sang bước giá (Q7-T04).
   */
  const canSubmit = () => {
    if (thumbnailUploading) {
      toast.info(THUMBNAIL_UPLOADING_NOTE);
      return false;
    }
    // Mỗi lần bấm lưu tính lại từ đầu: lần này qua được thì lý do của lần chặn trước không còn đúng nữa (L4).
    setDraftBlocked(priceBlockError !== null);
    return priceBlockError === null;
  };

  const buildPayload = () => ({
    title: formData.title,
    short_description: formData.short_description || undefined,
    description: formData.description || undefined,
    thumbnail_url: formData.thumbnail_url || null,
    preview_video_url: formData.preview_video_url || null,
    category_id: formData.category_id || null,
    level: toApiLevel(formData.level),
    delivery_mode: formData.delivery_mode,
    language: formData.language,
    price: formData.is_free ? 0 : Number(formData.price),
    discount_price: formData.is_free ? null : parseFloat(formData.discount_price) || null,
    discount_expires_at: formData.discount_expires_at ? new Date(formData.discount_expires_at).toISOString() : null,
    is_free: formData.is_free,
    objectives: formData.objectives.filter(Boolean),
    requirements: formData.requirements.filter(Boolean),
    target_audience: formData.target_audience.filter(Boolean),
    tag_ids: formData.tag_ids,
  });

  const handleSaveDraft = async () => {
    if (!formData.title.trim()) {
      toast.error("Vui lòng nhập tên khoá học");
      return;
    }
    if (!canSubmit()) return;
    try {
      const course = await createCourse.mutateAsync(buildPayload());
      toast.success("Đã lưu nháp thành công");
      router.push(`/teacher/courses/${course.id}`);
    } catch {
      // error handled in hook
    }
  };

  const handlePublish = async () => {
    if (!formData.title.trim()) {
      toast.error("Vui lòng nhập tên khoá học");
      return;
    }
    if (!canSubmit()) return;
    try {
      const course = await createCourse.mutateAsync(buildPayload());
      toast.success("Khoá học đã được tạo! Thêm bài học ngay.");
      router.push(`/teacher/courses/${course.id}`);
    } catch {
      // error handled in hook
    }
  };

  return (
    <div className="max-w-6xl mx-auto">
      {/* Page Header — D7 (QA vòng 2): ở 390px, cụm nút phải + tiêu đề trên 1 hàng rộng 435px
          (nút "Tiếp tục" bị cắt). Mobile ẩn cụm nút này: thanh điều hướng cuối trang có đủ nút. */}
      <div className="flex items-center justify-between gap-3 mb-6">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/teacher/courses")}
            className="gap-1"
          >
            <ChevronLeft className="w-4 h-4" />
            Quay lại
          </Button>
          <div>
            <h1 className="text-xl font-bold text-foreground">Tạo khoá học mới</h1>
            <p className="text-sm text-muted-foreground">
              Bước {currentStep}/{STEPS.length} — {STEPS[currentStep - 1].title}
            </p>
          </div>
        </div>
        <div className="hidden gap-2 sm:flex">
          <Button variant="outline" size="sm" onClick={handleSaveDraft} disabled={submitDisabled}>
            {createCourse.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
            Lưu nháp
          </Button>
          {currentStep === 4 ? (
            <Button size="sm" onClick={handlePublish} disabled={submitDisabled}>
              Tạo khoá & thêm bài học
            </Button>
          ) : (
            <Button size="sm" onClick={() => goToStep((s) => s + 1)} disabled={!canGoNext()}>
              Tiếp tục
              <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          )}
        </div>
      </div>

      <div className="flex gap-6">
        {/* Left sidebar — Step Progress */}
        <aside className="hidden lg:block w-52 shrink-0">
          <div className="sticky top-24 space-y-1">
            {STEPS.map((step) => {
              const isCompleted = step.id < currentStep && isStepValid(step.id);
              const isCurrent = step.id === currentStep;

              return (
                <Button
                  key={step.id}
                  variant="ghost"
                  data-step-state={isCurrent ? "current" : isCompleted ? "completed" : "todo"}
                  onClick={() => step.id <= currentStep && goToStep(step.id)}
                  className={cn(
                    "h-auto w-full justify-start gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-normal transition-colors",
                    isCurrent && "bg-primary-50 font-medium text-primary-700 hover:bg-primary-50 dark:bg-primary-500/10 dark:text-primary-300",
                    isCompleted && "cursor-pointer text-green-600 hover:bg-green-50 dark:text-green-400 dark:hover:bg-green-500/10",
                    !isCurrent && !isCompleted && "cursor-default text-muted-foreground hover:bg-transparent"
                  )}
                >
                  <div
                    className={cn(
                      "w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium shrink-0",
                      isCurrent && "bg-primary-600 text-white",
                      isCompleted && "bg-green-500 text-white",
                      !isCurrent && !isCompleted && "bg-muted text-muted-foreground"
                    )}
                  >
                    {isCompleted ? <Check className="w-3.5 h-3.5" /> : step.id}
                  </div>
                  {step.title}
                </Button>
              );
            })}

            {/* Progress bar */}
            <div className="mt-6 px-3">
              <p className="text-xs text-muted-foreground mb-1">TIẾN TRÌNH</p>
              <p className="text-2xl font-bold text-foreground">{currentStep}/4</p>
              <div className="mt-2 h-1.5 bg-muted-foreground/20 rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary-600 rounded-full transition-all duration-300"
                  style={{ width: `${(currentStep / 4) * 100}%` }}
                />
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex-1 min-w-0 pb-8">
          {/* Mobile step indicator */}
          <div className="lg:hidden flex gap-1 mb-4">
            {STEPS.map((step) => (
              <div
                key={step.id}
                className={cn(
                  "h-1 flex-1 rounded-full",
                  step.id <= currentStep ? "bg-primary-600" : "bg-muted-foreground/20"
                )}
              />
            ))}
          </div>

          {currentStep === 1 && <CourseBasicInfoStep formData={formData} update={update} />}
          {currentStep === 2 && (
            <CourseMediaStep formData={formData} update={update} onThumbnailUploadingChange={setThumbnailUploading} />
          )}
          {currentStep === 3 && <CoursePricingStep formData={formData} update={update} />}
          {currentStep === 4 && <Step4Review formData={formData} />}

          {mediaMissing.length > 0 && (
            <p role="status" className="mt-6 text-sm text-amber-700">
              Cần thêm {mediaMissing.join(" và ")} để sang bước tiếp theo. Bạn vẫn có thể lưu nháp.
            </p>
          )}

          {draftBlocked && priceBlockError !== null && currentStep !== 3 && (
            <div role="alert" className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-red-600">
              <span>Chưa thể lưu nháp: {priceBlockError}</span>
              <Button variant="link" size="sm" className="h-auto p-0" onClick={() => goToStep(3)}>
                Đến bước Cài đặt giá
              </Button>
            </div>
          )}

          {thumbnailUploading && (
            <p role="status" className="mt-6 flex items-center gap-2 text-sm text-amber-700 dark:text-amber-300">
              <Loader2 className="h-4 w-4 animate-spin" />
              {THUMBNAIL_UPLOADING_NOTE}
            </p>
          )}

          {/* Bottom Navigation */}
          <div className="flex flex-col-reverse gap-3 mt-8 pt-6 border-t sm:flex-row sm:items-center sm:justify-between">
            {currentStep > 1 ? (
              <Button variant="ghost" onClick={() => goToStep((s) => s - 1)}>
                <ChevronLeft className="w-4 h-4 mr-1" />
                Quay lại
              </Button>
            ) : (
              <Button variant="ghost" onClick={() => router.push("/teacher/courses")}>
                Huỷ bỏ
              </Button>
            )}
            <div className="flex gap-2">
              <Button variant="outline" onClick={handleSaveDraft} disabled={submitDisabled}>
                Lưu nháp
              </Button>
              {currentStep === 4 ? (
                <Button onClick={handlePublish} disabled={submitDisabled}>
                  {createCourse.isPending && <Loader2 className="w-4 h-4 animate-spin mr-1" />}
                  Tạo khoá & thêm bài học
                </Button>
              ) : (
                <Button onClick={() => goToStep((s) => s + 1)} disabled={!canGoNext()}>
                  Tiếp tục bước kế tiếp
                  <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// Step 4: Review & Complete
// ═══════════════════════════════════════════════════════════════════════════════

function Step4Review({ formData }: { formData: CourseFormData }) {
  const levelLabel = LEVELS.find((l) => l.value === formData.level)?.label ?? formData.level;
  // QA-B-22: bước 4 từng không hiện danh mục đã chọn. Cùng query với bước 1 nên đọc từ cache, không gọi lại.
  const { data: categoriesRaw } = useCategoryList();
  const categories = Array.isArray(categoriesRaw) ? categoriesRaw : [];
  const categoryLabel = formData.category_id
    ? (categories.find((c) => c.id === formData.category_id)?.name ?? "Đã chọn")
    : "Chưa chọn";

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-foreground">Xác nhận & Hoàn tất</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Kiểm tra lại thông tin trước khi tạo khoá học. Khoá học chỉ được xuất bản sau khi quản trị viên duyệt.
        </p>
      </div>

      {/* Summary Card */}
      <Card>
        <CardContent className="p-5 space-y-4">
          <h3 className="font-medium text-lg">{formData.title || "(Chưa đặt tên)"}</h3>

          <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
            <div>
              <span className="text-muted-foreground">Danh mục:</span>
              <span className="ml-2 font-medium">{categoryLabel}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Trình độ:</span>
              <span className="ml-2 font-medium">{levelLabel}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Hình thức học:</span>
              <span className="ml-2 font-medium">{DELIVERY_MODE_LABELS[formData.delivery_mode]}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Ngôn ngữ:</span>
              <span className="ml-2 font-medium">{formData.language === "vi" ? "Tiếng Việt" : "English"}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Giá:</span>
              <span className="ml-2 font-medium">
                {formData.is_free
                  ? "Miễn phí"
                  : formData.price
                    ? formatCurrency(parseInt(formData.price))
                    : "Chưa thiết lập"}
              </span>
            </div>
          </div>

          {formData.short_description && (
            <div>
              <span className="text-sm text-muted-foreground">Mô tả ngắn:</span>
              <p className="text-sm mt-1">{formData.short_description}</p>
            </div>
          )}

          {formData.thumbnail_preview && (
            <div>
              <span className="text-sm text-muted-foreground">Ảnh bìa:</span>
              <div className="mt-2 relative rounded-lg overflow-hidden aspect-video max-w-xs bg-muted">
                <SafeImage src={formData.thumbnail_preview} alt="Ảnh bìa khoá học" fill sizes="320px" className="object-cover" />
              </div>
            </div>
          )}

          {formData.objectives.filter(Boolean).length > 0 && (
            <div>
              <span className="text-sm text-muted-foreground">Mục tiêu học tập:</span>
              <ul className="mt-1 text-sm space-y-1">
                {formData.objectives.filter(Boolean).map((o, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-green-500 shrink-0 mt-0.5" />
                    {o}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Checklist & Next steps — side by side */}
      <Card>
        <CardContent className="p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:divide-x">
            {/* Left: Checklist */}
            <div className="space-y-3">
              <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">Kiểm tra</h3>
              <ChecklistItem done={!!formData.title} label="Tên khoá học" />
              <ChecklistItem done={!!formData.thumbnail_url} label="Ảnh bìa" />
              <ChecklistItem done={!!formData.description} label="Mô tả chi tiết" />
              <ChecklistItem done={validatePrice(formData) === null} label="Thiết lập giá" />
              <ChecklistItem done={formData.objectives.some(Boolean)} label="Mục tiêu học tập" />
            </div>

            {/* Right: Next steps */}
            <div className="sm:pl-6 space-y-3">
              <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">Bước tiếp theo</h3>
              <div className="relative pl-5">
                <div className="absolute left-[5px] top-1.5 bottom-1.5 w-px bg-muted-foreground/20" />
                {[
                  // QA-B-16: bỏ chú thích tiếng Anh "Section"/"Lesson".
                  { title: "Thêm chương", desc: "Chia khoá thành các phần" },
                  { title: "Tạo bài học", desc: "Trong từng chương" },
                  { title: "Tải nội dung lên", desc: "Video, bài kiểm tra, bài tập lập trình" },
                  { title: "Mở lớp học", desc: "Mời học viên" },
                ].map((item, i) => (
                  <div key={i} className="relative pb-3 last:pb-0">
                    <div className="absolute -left-5 top-[3px] w-[11px] h-[11px] rounded-full border-2 border-input bg-card" />
                    <p className="text-sm text-foreground">{item.title} <span className="text-muted-foreground">— {item.desc}</span></p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ChecklistItem({ done, label }: { done: boolean; label: string }) {
  return (
    <div className="flex items-center gap-3">
      <div
        className={cn(
          "w-5 h-5 rounded-full flex items-center justify-center shrink-0",
          done ? "bg-green-500" : "bg-muted-foreground/20"
        )}
      >
        {done && <Check className="w-3 h-3 text-white" />}
      </div>
      <span className={cn("text-sm", done ? "text-foreground" : "text-muted-foreground")}>
        {label}
      </span>
    </div>
  );
}
