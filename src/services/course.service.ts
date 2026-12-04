/**
 * Course service — matches backend POST /courses, GET /courses, etc.
 */

import { api } from "@/lib/api-client";
import type { DeliveryMode } from "@/lib/course-delivery-mode";

// ─── Types ──────────────────────────────────────────────────────────────────

export interface ApiInstructor {
  id: string;
  name: string;
  avatar?: string;
  title?: string;
  bio?: string;
  course_count?: number;
  student_count?: number;
  rating?: number;
}

export interface ApiCategory {
  id: string;
  name: string;
  slug?: string;
  icon?: string;
  description?: string;
  created_at?: string;
  updated_at?: string;
}

export interface ApiCourse {
  id: string;
  title: string;
  slug?: string;
  short_description?: string;
  description?: string;
  thumbnail_url?: string;
  preview_video_url?: string;
  price?: number | string;
  discount_price?: number | string;
  discount_expires_at?: string;
  average_rating?: number | string;
  total_reviews?: number;
  total_students?: number;
  instructor_id?: string;
  instructor?: ApiInstructor;
  category_id?: string;
  category?: ApiCategory;
  level?: string;
  /** Hình thức học (`self_paced` | `cohort`); backend cũ không có trường này -> coi là `self_paced`. */
  delivery_mode?: string;
  /** Chỉ có ở phản hồi dành cho giáo viên/chủ khoá: số người đang chờ khai giảng. */
  intake_subscriber_count?: number;
  language?: string;
  total_duration_minutes?: number;
  total_lessons?: number;
  objectives?: string[];
  requirements?: string[];
  target_audience?: string[];
  tag_ids?: string[];
  /** Tag đang gắn với khoá (GET /courses/:id preload; vắng mặt khi khoá chưa có tag). */
  tags?: { id: string; name: string }[];
  /** Học tuần tự: bài sau chỉ mở khi xong bài trước (backend luôn trả, mặc định false). */
  sequential?: boolean;
  /** % video tối thiểu để tính xong bài, 1..100 (mặc định 90). */
  min_video_pct?: number;
  is_featured?: boolean;
  is_free?: boolean;
  status?: string;
  published_at?: string;
  // Phase 3 duyệt khoá (omitempty phía backend => có thể vắng mặt, coi như null).
  submitted_at?: string | null;
  rejection_reason?: string | null;
  reviewed_at?: string | null;
  created_at?: string;
  updated_at?: string;
  // Enrollment-specific fields (when fetched via /enrollments)
  progress_percentage?: string;
  enrolled_at?: string;
  last_accessed_at?: string;
  completed_lessons?: number;
  /** Tổng số giây video đã xem của ghi danh này (backend cộng từ lesson_progress). */
  watched_seconds?: number;
}

export interface CourseListParams {
  keyword?: string;
  category_id?: string;
  instructor_id?: string;
  level?: string;
  status?: string;
  is_free?: boolean;
  is_featured?: boolean;
  min_price?: number;
  max_price?: number;
  page?: number;
  page_size?: number;
}

export interface CreateCourseDTO {
  instructor_id?: string;
  category_id?: string | null;
  title: string;
  short_description?: string;
  description?: string;
  thumbnail_url?: string | null;
  preview_video_url?: string | null;
  level?: string;
  delivery_mode?: DeliveryMode;
  language?: string;
  price?: number;
  discount_price?: number | null;
  discount_expires_at?: string | null;
  requirements?: string[];
  objectives?: string[];
  target_audience?: string[];
  is_free?: boolean;
  tag_ids?: string[];
}

export interface UpdateCourseDTO {
  title?: string;
  short_description?: string;
  description?: string;
  thumbnail_url?: string | null;
  preview_video_url?: string | null;
  level?: string;
  delivery_mode?: DeliveryMode;
  language?: string;
  price?: number;
  discount_price?: number | null;
  discount_expires_at?: string | null;
  requirements?: string[];
  objectives?: string[];
  target_audience?: string[];
  is_free?: boolean;
  is_featured?: boolean;
  status?: string;
  tag_ids?: string[];
  category_id?: string | null;
  sequential?: boolean;
  /** 1..100 (backend validate). */
  min_video_pct?: number;
}

// ─── Service ────────────────────────────────────────────────────────────────

export const courseService = {
  /** GET /courses — list courses with filters (public) */
  getCourses: (params?: CourseListParams) =>
    api
      .get<{ message: string; data: { courses: ApiCourse[]; total: number } }>("/courses", { params })
      .then((r) => r.data.data),

  /** GET /courses/:id — single course (public) */
  getCourseById: (id: string) =>
    api.get<{ message: string; data: ApiCourse }>(`/courses/${id}`).then((r) => r.data.data),

  /** POST /courses — create course (auth) */
  createCourse: (data: CreateCourseDTO) =>
    api.post<{ message: string; data: ApiCourse }>("/courses", data).then((r) => r.data.data),

  /** PUT /courses/:id — update course (auth) */
  updateCourse: (id: string, data: UpdateCourseDTO) =>
    api.put<{ message: string; data: ApiCourse }>(`/courses/${id}`, data).then((r) => r.data.data),

  /** DELETE /courses/:id — delete course (auth) */
  deleteCourse: (id: string) =>
    api.delete<{ message: string }>(`/courses/${id}`).then((r) => r.data),

  /** GET /courses with keyword — search */
  searchCourses: (keyword: string, limit = 10) =>
    api
      .get<{ message: string; data: { courses: ApiCourse[]; total: number } }>("/courses", {
        params: { keyword, page_size: limit },
      })
      .then((r) => r.data.data.courses),

  /** GET /courses/slug/:slug — get course by slug */
  getCourseBySlug: (slug: string) =>
    api.get<{ message: string; data: ApiCourse }>(`/courses/slug/${slug}`).then((r) => r.data.data),

  /**
   * GET /courses/mine — khoá học của giáo viên đang đăng nhập.
   *
   * P1 QA 260927 teacher: trước đây gọi `GET /courses?mine=true` — nhưng
   * `GetAllCourses` (course_router.go) KHÔNG BAO GIỜ đọc query `mine`, nên
   * tham số này luôn bị bỏ qua và "Khoá của tôi" trả về TOÀN BỘ khoá học đã
   * published (của mọi giáo viên), không lọc theo instructor. Nay gọi route
   * `/courses/mine` mới (course_router.go, dùng GetMyCourses — lọc bằng
   * user_id từ access token, không nhận instructor_id qua query để tránh
   * giáo viên A xem được khoá "của tôi" là của giáo viên B).
   */
  getMyCourses: (params?: { status?: string }) =>
    api
      .get<{ message: string; data: { courses: ApiCourse[]; total: number } }>("/courses/mine", {
        params: { ...params, page_size: 100 },
      })
      .then((r) => r.data.data.courses),

  /**
   * GET /enrollments — enrolled courses for current user.
   * H-04 (plans/reports/code-reviewer-260909-1412-web-review.md): backend
   * mặc định page_size=20 nếu không truyền tham số, tối đa page_size=100
   * (enrollment_service.go#GetMyEnrollments) — không có endpoint kiểm tra
   * enrollment theo 1 khoá cụ thể. learn-route-guard.tsx cần TOÀN BỘ danh
   * sách để không đá nhầm học viên có >20 khoá khỏi khoá đã mua — lặp trang
   * tới khi đủ `total` (chặn tối đa 50 trang ~5000 khoá để tránh vòng lặp vô hạn).
   */
  getEnrolledCourses: async () => {
    type RawEnrollment = {
      id: string;
      user_id: string;
      course_id: string;
      course_title: string;
      course_slug: string;
      course_thumbnail?: string;
      course_category?: string;
      progress_percentage: string;
      enrolled_at: string;
      completed_at?: string;
      last_accessed_at?: string;
      total_lessons: number;
      completed_lessons: number;
      watched_seconds?: number;
      // Lane A (QA vòng 2) đã thêm vào EnrollmentResponseDTO; phải chép sang ApiCourse bên dưới,
      // nếu không mapApiCourse dựng instructor.id = "" và "Tin nhắn mới" lọc mất mọi khoá (E1/N12).
      instructor_id?: string;
      instructor?: ApiInstructor;
      /** Hình thức học của khoá; backend cũ chưa gửi (khi đó web không đoán). */
      course_delivery_mode?: string;
      delivery_mode?: string;
    };

    const pageSize = 100;
    const maxPages = 50;
    let all: RawEnrollment[] = [];
    for (let page = 1; page <= maxPages; page++) {
      const r = await api.get<{
        message: string;
        data: { enrollments: RawEnrollment[]; total: number };
      }>("/enrollments", { params: { page, page_size: pageSize } });
      const batch = r.data.data.enrollments ?? [];
      all = all.concat(batch);
      if (batch.length === 0 || all.length >= r.data.data.total) break;
    }

    return all.map((e): ApiCourse => ({
      id: e.course_id,
      title: e.course_title,
      slug: e.course_slug,
      thumbnail_url: e.course_thumbnail,
      category: e.course_category ? { id: "", name: e.course_category } : undefined,
      progress_percentage: e.progress_percentage,
      enrolled_at: e.enrolled_at,
      last_accessed_at: e.last_accessed_at,
      total_lessons: e.total_lessons,
      completed_lessons: e.completed_lessons,
      watched_seconds: e.watched_seconds,
      instructor_id: e.instructor_id,
      instructor: e.instructor,
      delivery_mode: e.course_delivery_mode ?? e.delivery_mode,
      // Defaults for required ApiCourse fields
      price: "0",
      level: "beginner",
      status: "published",
    }));
  },

  /** POST /courses/:courseId/enroll — enroll in a course; `classId` (tuỳ chọn) xếp luôn vào lớp đã chọn. */
  enroll: (courseId: string, classId?: string | null) =>
    api
      .post<{ message: string }>(`/courses/${courseId}/enroll`, classId ? { class_id: classId } : undefined)
      .then((r) => r.data),

  /** GET /courses featured */
  getFeaturedCourses: () =>
    api
      .get<{ message: string; data: { courses: ApiCourse[]; total: number } }>("/courses", {
        params: { is_featured: true, page_size: 6 },
      })
      .then((r) => r.data.data.courses),
};
