"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { validateMinVideoPct, type CourseFormData, type UpdateCourseFormField } from "./course-form-model";

/**
 * Mục "Cài đặt học tập" của form sửa khoá: công tắc "Học tuần tự" và ô "% xem video tối thiểu"
 * (PUT /courses/:id `sequential`, `min_video_pct`). Chỉ có ở form sửa: POST /courses không nhận hai trường này
 * (khoá mới mặc định không tuần tự, 90%).
 */
export function CourseLearningSettingsStep({ formData, update }: { formData: CourseFormData; update: UpdateCourseFormField }) {
  const pctError = validateMinVideoPct(formData.min_video_pct);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-foreground">Cài đặt học tập</h2>
        <p className="mt-1 text-sm text-muted-foreground">Quy tắc mở bài và tính hoàn thành bài cho học viên</p>
      </div>
      <Card>
        <CardContent className="space-y-5 p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <Label htmlFor="course-sequential">Học tuần tự</Label>
              <p className="text-xs text-muted-foreground">
                Bài sau chỉ mở khi học viên đã hoàn thành bài trước. Tắt để học viên học bài nào cũng được.
              </p>
            </div>
            <Switch id="course-sequential" checked={formData.sequential} onCheckedChange={(on) => update("sequential", on)} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="course-min-video-pct">% xem video tối thiểu</Label>
            {/* type="text" như các ô số khác: ô number đọc "1e", "-" thành "" nên lỗi không được báo. */}
            <Input
              id="course-min-video-pct"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              className="w-32"
              value={formData.min_video_pct}
              onChange={(e) => update("min_video_pct", e.target.value)}
              aria-invalid={!!pctError}
              aria-describedby="course-min-video-pct-hint"
            />
            {pctError ? (
              <p id="course-min-video-pct-hint" role="alert" className="text-xs text-red-600">{pctError}</p>
            ) : (
              <p id="course-min-video-pct-hint" className="text-xs text-muted-foreground">
                Học viên xem đủ phần trăm này của video thì bài được tính hoàn thành (1–100, mặc định 90).
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
