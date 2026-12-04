"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { SessionPendingSkeleton } from "@/components/guards/session-pending-skeleton";
import { StudentProfileView } from "@/components/teacher/student-insights/student-profile-view";

/** Hồ sơ học tập của học viên (GET /teachers/me/student-insights/:studentId và các tab). */
export default function TeacherStudentProfilePage() {
  const params = useParams<{ id: string }>();
  return (
    <Suspense fallback={<SessionPendingSkeleton />}>
      <StudentProfileView studentId={params.id} />
    </Suspense>
  );
}
