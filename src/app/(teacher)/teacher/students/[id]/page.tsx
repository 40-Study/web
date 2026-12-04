"use client";

import { useParams } from "next/navigation";
import { StudentProfileView } from "@/components/teacher/student-insights/student-profile-view";

/** Hồ sơ học tập của học viên (GET /teachers/me/student-insights/:studentId và các tab). */
export default function TeacherStudentProfilePage() {
  const params = useParams<{ id: string }>();
  return <StudentProfileView studentId={params.id} />;
}
