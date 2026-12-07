"use client";

import { useState } from "react";
import { BookOpenCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ClassGenerateSessionsDialog } from "@/components/classes/class-generate-sessions-dialog";
import { ClassScheduleForm } from "@/components/classes/class-schedule-form";
import { ClassScheduleList } from "@/components/classes/class-schedule-list";
import { ClassSessionForm } from "@/components/classes/class-session-form";
import { ClassSessionList } from "@/components/classes/class-session-list";
import { ClassSchedulePlanDialog } from "@/components/classes/class-schedule-plan-dialog";
import { useAllClassSessions, useClassSchedules } from "@/hooks/queries/use-sessions";
import { classHasSchedulePlan } from "@/lib/class-has-schedule-plan";
import { vnToday } from "@/lib/class-session-paging";
import type { ClassSchedule } from "@/services/session.service";

/** Tab "Lịch học" của lớp: lịch lặp hằng tuần, tạo buổi từ lịch tuần theo khoảng ngày, buổi học lẻ và danh sách buổi học. */
export function ClassScheduleSection({
  classId,
  canWrite,
  organizationId,
}: {
  classId: string;
  canWrite: boolean;
  /** Lớp của tổ chức: form buổi lẻ có thêm ô phòng học. */
  organizationId?: string;
}) {
  // undefined = đóng; null = form tạo mới; ClassSchedule = đang sửa lịch đó.
  const [editing, setEditing] = useState<ClassSchedule | null | undefined>(undefined);
  const [generating, setGenerating] = useState(false);
  const [addingSession, setAddingSession] = useState(false);
  const [planning, setPlanning] = useState(false);
  // Cùng query key với danh sách lịch / danh sách buổi nên không gọi API thêm.
  const schedules = useClassSchedules(classId).data;
  const sessions = useAllClassSessions(classId).data?.sessions;
  const hasSchedules = (schedules?.length ?? 0) > 0;
  // Chỉ mời lập lịch khi đã tải xong và lớp chưa có lịch (backend vẫn chặn 409 nếu đã có).
  const canPlan = canWrite && schedules !== undefined && sessions !== undefined && !classHasSchedulePlan(schedules, sessions, vnToday(new Date()));

  return (
    <div className="space-y-6">
      {canPlan && (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
            <p className="text-sm text-muted-foreground">
              Lớp chưa có lịch. Lập lịch theo khung chương trình để mỗi buổi gắn sẵn một bài của khoá.
            </p>
            <Button size="sm" onClick={() => setPlanning(true)}>
              <BookOpenCheck className="mr-1 h-4 w-4" aria-hidden="true" /> Lập lịch theo khung chương trình
            </Button>
          </CardContent>
        </Card>
      )}
      <ClassScheduleList classId={classId} canWrite={canWrite} onAdd={() => setEditing(null)} onEdit={setEditing} />
      <ClassSessionList
        classId={classId}
        canWrite={canWrite}
        hasSchedules={hasSchedules}
        onGenerate={() => setGenerating(true)}
        onAdd={() => setAddingSession(true)}
      />
      {editing !== undefined && (
        <ClassScheduleForm classId={classId} organizationId={organizationId} schedule={editing} onClose={() => setEditing(undefined)} />
      )}
      {generating && <ClassGenerateSessionsDialog classId={classId} onClose={() => setGenerating(false)} />}
      {addingSession && (
        <ClassSessionForm classId={classId} organizationId={organizationId} onClose={() => setAddingSession(false)} />
      )}
      {planning && <ClassSchedulePlanDialog classId={classId} onClose={() => setPlanning(false)} />}
    </div>
  );
}
