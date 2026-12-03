"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuthStore } from "@/stores/auth.store";
import { useMyClasses } from "@/hooks/queries/use-classes";
import { useTeacherLivestreamsForCourse } from "@/hooks/queries/use-livestream-v2";
import { CLASS_WIDE_SESSION, manageableClassesForCourse, sessionsOfClass } from "./assignment-class-options";
import type { AssignmentCourseOption } from "./assignment-course-order";

interface OrderedCourses {
  published: AssignmentCourseOption[];
  others: AssignmentCourseOption[];
  defaultId: string;
}

/**
 * Đích giao bài: khoá → lớp → buổi (hoặc "cả lớp", không gắn buổi). Lớp lấy từ GET /classes/me, chỉ lớp quản lý được
 * của khoá đang chọn; khoá chỉ có một lớp thì chọn sẵn. Mở từ trang lớp: `?courseId=&classId=` chọn sẵn khoá và lớp.
 */
export function useAssignmentTargetSelection(ordered: OrderedCourses) {
  const searchParams = useSearchParams();
  const { user } = useAuthStore();
  const courses = useMemo(() => [...ordered.published, ...ordered.others], [ordered]);

  const [showUnpublished, setShowUnpublished] = useState(false);
  const [courseId, setCourseId] = useState("");
  const [classId, setClassId] = useState("");
  const [sessionChoice, setSessionChoice] = useState("");
  // Lớp yêu cầu qua URL chỉ dùng một lần, khi danh sách lớp của khoá đã tải.
  const requestedClassRef = useRef(searchParams.get("classId"));

  // Set initial course from URL params once courses load
  useEffect(() => {
    if (courses.length === 0) return;
    const requestedCourseId = searchParams.get("courseId");
    const validCourse = requestedCourseId && courses.some((c) => c.id === requestedCourseId);
    setCourseId(validCourse ? requestedCourseId! : ordered.defaultId);
    if (validCourse && ordered.others.some((c) => c.id === requestedCourseId)) setShowUnpublished(true);
  }, [courses, ordered, searchParams]);

  const classesQuery = useMyClasses();
  const classes = useMemo(
    () => manageableClassesForCourse(classesQuery.data ?? [], courseId),
    [classesQuery.data, courseId]
  );

  useEffect(() => {
    if (classes.some((c) => c.id === classId)) return;
    const requested = requestedClassRef.current;
    if (classes.length > 0) requestedClassRef.current = null;
    if (requested && classes.some((c) => c.id === requested)) {
      setClassId(requested);
    } else {
      setClassId(classes.length === 1 ? classes[0].id : "");
    }
    setSessionChoice("");
  }, [classes, classId]);

  const sessionsQuery = useTeacherLivestreamsForCourse(user?.id ?? "", courseId);
  const sessions = useMemo(() => sessionsOfClass(sessionsQuery.data ?? [], classId), [sessionsQuery.data, classId]);

  const isClassWide = !!classId && sessionChoice === CLASS_WIDE_SESSION;
  const sessionId = isClassWide ? "" : sessionChoice;

  return {
    courses,
    showUnpublished,
    toggleUnpublished: () => setShowUnpublished((v) => !v),
    courseId,
    course: courses.find((c) => c.id === courseId),
    selectCourse: (id: string) => {
      setCourseId(id);
      setClassId("");
      setSessionChoice("");
    },
    classes,
    classesLoading: classesQuery.isLoading,
    classId,
    klass: classes.find((c) => c.id === classId),
    selectClass: (id: string) => {
      setClassId(id);
      setSessionChoice("");
    },
    sessions,
    sessionsLoading: sessionsQuery.isLoading,
    sessionChoice,
    selectSession: setSessionChoice,
    session: sessions.find((s) => s.id === sessionId),
    sessionId,
    isClassWide,
    /** Đã chọn đủ nơi nhận bài: một buổi của lớp, hoặc cả lớp. */
    hasTarget: !!classId && (isClassWide || !!sessionId),
  };
}
