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
  // Khoá yêu cầu qua URL cũng chỉ đọc MỘT lần: trang cha ghi lại URL (đổi tab / cách xem / phạm vi) không được đặt lại khoá
  // giảng viên đang chọn.
  const requestedCourseRef = useRef(searchParams.get("courseId"));
  // Buổi yêu cầu qua URL (link từ bài nháp gắn buổi): chọn sẵn một lần khi danh sách buổi của lớp đã tải.
  const requestedSessionRef = useRef(searchParams.get("sessionId"));
  const courseInitializedRef = useRef(false);
  const classesQuery = useMyClasses();

  // Chọn khoá ban đầu khi danh sách khoá đã tải; khoá đang chọn còn hợp lệ thì giữ nguyên.
  useEffect(() => {
    if (courses.length === 0) return;
    // Link chỉ có lớp (`?classId=`, ví dụ từ trang chi tiết bài): suy ra khoá từ lớp khi danh sách lớp đã tải.
    if (!courseInitializedRef.current && requestedCourseRef.current === null && requestedClassRef.current) {
      if (!classesQuery.data) return;
      requestedCourseRef.current = classesQuery.data.find((c) => c.id === requestedClassRef.current)?.course_id ?? "";
    }
    const requestedCourseId = requestedCourseRef.current;
    if (!courseInitializedRef.current) {
      courseInitializedRef.current = true;
      requestedCourseRef.current = null;
      if (requestedCourseId === null) {
        setCourseId(ordered.defaultId);
        return;
      }
      const validCourse = courses.some((c) => c.id === requestedCourseId);
      setCourseId(validCourse ? requestedCourseId : ordered.defaultId);
      if (validCourse && ordered.others.some((c) => c.id === requestedCourseId)) setShowUnpublished(true);
      return;
    }
    setCourseId((current) => (current && courses.some((c) => c.id === current) ? current : ordered.defaultId));
  }, [courses, ordered, classesQuery.data]);

  const classes = useMemo(
    () => manageableClassesForCourse(classesQuery.data ?? [], courseId),
    [classesQuery.data, courseId]
  );

  // Lớp trong liên kết không quản lý được: báo rõ và KHÔNG tự chọn lớp khác thay vào, tới khi giảng viên tự chọn.
  const [prefillClassMissing, setPrefillClassMissing] = useState(false);
  const classesLoaded = classesQuery.data !== undefined;

  useEffect(() => {
    if (classes.some((c) => c.id === classId)) return;
    const requested = requestedClassRef.current;
    if (requested) {
      // Chờ có khoá và danh sách lớp rồi mới xét lớp yêu cầu, tránh kết luận sai lúc đang tải.
      if (!courseId || !classesLoaded) return;
      requestedClassRef.current = null;
      const found = classes.some((c) => c.id === requested);
      setClassId(found ? requested : "");
      setPrefillClassMissing(!found);
    } else {
      setClassId(!prefillClassMissing && classes.length === 1 ? classes[0].id : "");
    }
    setSessionChoice("");
  }, [classes, classId, courseId, classesLoaded, prefillClassMissing]);

  const sessionsQuery = useTeacherLivestreamsForCourse(user?.id ?? "", courseId);
  const sessions = useMemo(() => sessionsOfClass(sessionsQuery.data ?? [], classId), [sessionsQuery.data, classId]);

  useEffect(() => {
    const requested = requestedSessionRef.current;
    if (!requested || !classId || !sessionsQuery.data) return;
    requestedSessionRef.current = null;
    if (sessions.some((s) => s.id === requested)) setSessionChoice(requested);
  }, [classId, sessions, sessionsQuery.data]);

  const isClassWide = !!classId && sessionChoice === CLASS_WIDE_SESSION;
  // Buổi đã chọn phải còn trong danh sách vừa tải lại (bị xoá/đổi lớp thì coi như chưa chọn, không gửi id cũ).
  const session = isClassWide ? undefined : sessions.find((s) => s.id === sessionChoice);
  const sessionId = session?.id ?? "";

  return {
    courses,
    showUnpublished,
    toggleUnpublished: () => setShowUnpublished((v) => !v),
    courseId,
    course: courses.find((c) => c.id === courseId),
    selectCourse: (id: string) => {
      setPrefillClassMissing(false);
      setCourseId(id);
      setClassId("");
      setSessionChoice("");
    },
    classes,
    classesLoading: classesQuery.isLoading,
    classesError: classesQuery.isError && !classesLoaded,
    classesErrorValue: classesQuery.error,
    refetchClasses: () => classesQuery.refetch(),
    prefillClassMissing,
    classId,
    klass: classes.find((c) => c.id === classId),
    selectClass: (id: string) => {
      setPrefillClassMissing(false);
      setClassId(id);
      setSessionChoice("");
    },
    sessions,
    sessionsLoading: sessionsQuery.isLoading,
    sessionChoice,
    selectSession: setSessionChoice,
    session,
    sessionId,
    isClassWide,
    /** Đã chọn đủ nơi nhận bài: một buổi của lớp, hoặc cả lớp. */
    hasTarget: !!classId && (isClassWide || !!session),
  };
}
