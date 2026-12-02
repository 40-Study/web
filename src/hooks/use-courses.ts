"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  courseService,
  ApiCourse,
  ApiCategory,
} from "@/services/course.service";
import { categoryService } from "@/services/category.service";
import { useAuthStore } from "@/stores/auth.store";
import { NotFoundError } from "@/lib/errors";
import { getErrorMessage } from "@/lib/error-messages";
import { isClassConflictError, splitCourseClassVars, type CourseClassVars } from "@/lib/class-selection";
import { courseDetailKeyPrefix, invalidateAfterEnrollment, openClassKeys } from "@/hooks/queries/open-class-keys";
import { isNoOpenClassError, normalizeDeliveryMode } from "@/lib/course-delivery-mode";
import { resolveEffectivePrice } from "@/lib/course-pricing";
import { fetchAllPages } from "@/lib/fetch-all-pages";
import { slugifyName } from "@/lib/slug";
import {
  Course,
  CourseDetail,
  CourseFilters,
  Category,
  EnrolledCourse,
  CourseSearchResult,
  Instructor,
} from "@/types/course";

// ─── Mappers: ApiCourse → frontend Course types ───────────────────────────

function mapApiCategory(c: ApiCategory): Category {
  return {
    id: c.id,
    name: c.name,
    slug: c.slug ?? slugifyName(c.name),
    icon: c.icon,
  };
}

function mapApiInstructor(
  api: NonNullable<ApiCourse["instructor"]>
): Instructor {
  return {
    id: api.id,
    name: api.name,
    avatar: api.avatar,
    title: api.title,
    bio: api.bio,
    courseCount: api.course_count,
    studentCount: api.student_count,
    rating: api.rating,
  };
}

export function mapApiCourse(c: ApiCourse): Course {
  return {
    id: c.id,
    title: c.title,
    slug: c.slug ?? c.id,
    description: c.short_description || c.description || "",
    thumbnail: c.thumbnail_url ?? "",
    ...resolveEffectivePrice(c.price, c.discount_price),
    rating: Number(c.average_rating) || 0,
    reviewCount: c.total_reviews ?? 0,
    studentCount: c.total_students ?? 0,
    instructor: c.instructor
      ? mapApiInstructor(c.instructor)
      : { id: c.instructor_id ?? "", name: "Chưa cập nhật" },
    category: c.category
      ? mapApiCategory(c.category)
      : { id: c.category_id ?? "", name: "Chưa phân loại", slug: "uncategorized" },
    level: (c.level as Course["level"]) ?? "beginner",
    deliveryMode: normalizeDeliveryMode(c.delivery_mode),
    language: c.language === "vi" ? "Tiếng Việt" : (c.language ?? "Tiếng Việt"),
    duration: c.total_duration_minutes ?? 0,
    lessonCount: c.total_lessons ?? 0,
    learningOutcomes: c.objectives ?? [],
    requirements: c.requirements,
    isFeatured: c.is_featured,
    isPublished: c.status === "published",
    createdAt: c.created_at ?? "",
    updatedAt: c.updated_at ?? "",
  };
}

interface ApiSectionRaw {
  id: string;
  title: string;
  display_order?: number;
  lessons?: Array<{
    id: string;
    title: string;
    duration_minutes?: number;
    is_preview?: boolean;
    display_order?: number;
  }>;
}

function mapApiCourseDetail(c: ApiCourse): CourseDetail {
  const apiSections: ApiSectionRaw[] =
    (c as ApiCourse & { sections?: ApiSectionRaw[] }).sections ?? [];
  return {
    ...mapApiCourse(c),
    sections: apiSections.map((s, si) => ({
      id: s.id,
      title: s.title,
      order: s.display_order ?? si + 1,
      duration: (s.lessons ?? []).reduce((sum, l) => sum + (l.duration_minutes ?? 0), 0),
      lessons: (s.lessons ?? []).map((l, li) => ({
        id: l.id,
        title: l.title,
        duration: l.duration_minutes ?? 0,
        type: "video" as const,
        isFreePreview: l.is_preview ?? false,
        order: l.display_order ?? li + 1,
      })),
    })),
    reviews: [],
    ratingDistribution: {},
    previewVideoUrl: undefined,
  };
}

// ─── Filter helper (applied client-side on the returned list) ────────────

function applyFilters(courses: Course[], filters: CourseFilters): Course[] {
  let result = [...courses];

  if (filters.category) {
    result = result.filter((c) => c.category.slug === filters.category);
  }

  if (filters.levels && filters.levels.length > 0) {
    result = result.filter((c) => filters.levels!.includes(c.level));
  }

  if (filters.priceRange === "free") {
    result = result.filter((c) => c.price === 0);
  } else if (filters.priceRange === "paid") {
    result = result.filter((c) => c.price > 0);
  }

  if (filters.minRating) {
    result = result.filter((c) => c.rating >= filters.minRating!);
  }

  switch (filters.sortBy) {
    case "newest":
      result.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      break;
    case "rating":
      result.sort((a, b) => b.rating - a.rating);
      break;
    case "price-low":
      result.sort((a, b) => a.price - b.price);
      break;
    case "price-high":
      result.sort((a, b) => b.price - a.price);
      break;
    case "popular":
    default:
      result.sort((a, b) => b.studentCount - a.studentCount);
      break;
  }

  return result;
}

// ─── Query key factory ────────────────────────────────────────────────────

export const courseKeys = {
  all: ["courses"] as const,
  list: (filters: CourseFilters) =>
    [...courseKeys.all, "list", filters] as const,
  detail: (slug: string) => [...courseDetailKeyPrefix, slug] as const,
  categories: () => ["categories"] as const,
  searchSuggestions: (query: string) =>
    ["search-suggestions", query] as const,
  enrolled: () => ["enrolled-courses"] as const,
  featured: () => [...courseKeys.all, "featured"] as const,
};

// ─── Hooks ────────────────────────────────────────────────────────────────

/** Fetch courses list: `keyword` tìm ở backend (không phân biệt dấu), các filter còn lại áp ở client */
export function useCourses(filters: CourseFilters = {}) {
  return useQuery({
    queryKey: courseKeys.list(filters),
    queryFn: async (): Promise<Course[]> => {
      // Lấy ĐỦ mọi trang (backend mặc định chỉ 20/lượt): lọc/sắp xếp bên dưới chạy ở client nên thiếu
      // dữ liệu là thiếu khoá học ở chip danh mục lẫn nhãn đếm (QA3 Q2).
      const { items } = await fetchAllPages(async (page, pageSize) => {
        const raw = await courseService.getCourses({
          ...(filters.keyword ? { keyword: filters.keyword } : {}),
          page,
          page_size: pageSize,
        });
        return { items: raw.courses, total: raw.total };
      });
      const mapped = items.map(mapApiCourse);
      return applyFilters(mapped, filters);
    },
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Fetch single course detail by ID
 * @deprecated Use useCourseBySlug for slug-based lookup
 */
export function useCourseDetail(id: string) {
  return useQuery({
    queryKey: [...courseKeys.all, "detail-by-id", id] as const,
    queryFn: async (): Promise<CourseDetail | null> => {
      try {
        const raw = await courseService.getCourseById(id);
        return mapApiCourseDetail(raw);
      } catch (error: unknown) {
        console.error("Failed to fetch course by ID:", error);
        return null;
      }
    },
    enabled: !!id,
    staleTime: 5 * 60 * 1000,
  });
}

/** Fetch all categories */
export function useCategories() {
  return useQuery({
    queryKey: courseKeys.categories(),
    queryFn: async (): Promise<Category[]> => {
      const raw = await categoryService.getAll();
      return raw.map((c): Category => ({
        id: c.id,
        name: c.name,
        // Phải dùng slug của backend: khoá học mang category.slug dạng không dấu
        // ("lap-trinh-web"). Chỉ khi API thiếu slug mới sinh từ tên, và sinh KHÔNG DẤU như backend
        // (slugifyName) — slug có dấu làm chip lọc không khớp khoá nào, ra 0 kết quả âm thầm.
        slug: c.slug ?? slugifyName(c.name),
        icon: c.icon_url ?? undefined,
      }));
    },
    staleTime: 10 * 60 * 1000,
  });
}

/** Search suggestions — keyword search, min 2 chars */
export function useSearchSuggestions(query: string) {
  return useQuery({
    queryKey: courseKeys.searchSuggestions(query),
    queryFn: async (): Promise<CourseSearchResult[]> => {
      if (query.length < 2) return [];
      const raw = await courseService.searchCourses(query, 10);
      return raw.map(
        (c): CourseSearchResult => ({
          id: c.id,
          title: c.title,
          thumbnail: c.thumbnail_url ?? "",
          instructor: c.instructor?.name ?? "Chưa cập nhật",
          slug: c.slug ?? c.id,
        })
      );
    },
    enabled: query.length >= 2,
    staleTime: 60 * 1000,
  });
}

/**
 * Fetch currently authenticated user's enrolled courses.
 *
 * `enabled: isAuthenticated` là BẮT BUỘC: hook này được dùng cả trên trang chi
 * tiết khoá học — trang công khai, khách chưa đăng nhập vẫn xem được. Nếu vẫn
 * gọi /enrollments khi chưa đăng nhập thì API trả 401, api-client thử refresh
 * token, thất bại, rồi `window.location.href = "/login"` — khách bị đá khỏi
 * trang công khai.
 */
export function useEnrolledCourses() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  return useQuery({
    enabled: isAuthenticated,
    queryKey: courseKeys.enrolled(),
    queryFn: async (): Promise<EnrolledCourse[]> => {
      const raw = await courseService.getEnrolledCourses();
      return raw.map((c): EnrolledCourse => ({
        ...mapApiCourse(c),
        // GET /enrollments của backend cũ không có hình thức học: để trống thay vì đoán "Tự học" (thẻ không hiện nhãn,
        // "Khoá học của tôi" giữ nhãn lớp như cũ).
        deliveryMode: c.delivery_mode ? normalizeDeliveryMode(c.delivery_mode) : undefined,
        progress: c.progress_percentage ? parseFloat(c.progress_percentage) : 0,
        completedLessons: c.completed_lessons ?? 0,
        totalLessons: c.total_lessons ?? 0,
        enrolledAt: c.enrolled_at ?? c.created_at ?? "",
        lastAccessedAt: c.last_accessed_at,
        watchedSeconds: c.watched_seconds ?? 0,
      }));
    },
    staleTime: 60 * 1000,
  });
}

/** Fetch featured courses (first page, client-side filter for isFeatured) */
export function useFeaturedCourses() {
  return useQuery({
    queryKey: courseKeys.featured(),
    queryFn: async (): Promise<Course[]> => {
      const raw = await courseService.getFeaturedCourses();
      return raw.map(mapApiCourse).filter((c) => c.isFeatured);
    },
    staleTime: 5 * 60 * 1000,
  });
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Fetch course by slug — tries slug first, falls back to ID lookup.
 * Trả `null` khi khoá không tồn tại → trang gọi notFound() (404 thật, không phải "Lỗi tải").
 */
export function useCourseBySlug(slug: string) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  return useQuery({
    queryKey: [...courseKeys.detail(slug), isAuthenticated] as const,
    queryFn: async (): Promise<CourseDetail | null> => {
      try {
        const raw = await courseService.getCourseBySlug(slug);
        return mapApiCourseDetail(raw);
      } catch (slugError) {
        // N13 (QA học viên 260928): trước đây MỌI slug 404 đều fallback GET /courses/:id với
        // chính chuỗi slug → backend 400 "invalid UUID length: 14", lỗi này ĐÈ lên 404 gốc và bị
        // in thẳng ra trang. Chỉ fallback khi tham số thật sự là UUID (link cũ dạng /courses/<id>).
        // Fallback tra theo ID cũng CHỈ dùng được khi đã đăng nhập: GET /courses/:id có auth
        // middleware (course_router.go), còn GET /courses/slug/:slug thì public.
        const canLookupById = isAuthenticated && UUID_PATTERN.test(slug);
        if (!canLookupById) {
          if (slugError instanceof NotFoundError) return null;
          throw slugError;
        }

        try {
          const byId = await courseService.getCourseById(slug);
          return mapApiCourseDetail(byId);
        } catch (idError) {
          if (idError instanceof NotFoundError) return null;
          throw idError;
        }
      }
    },
    enabled: !!slug,
    staleTime: 5 * 60 * 1000,
  });
}

/** Enroll in a course */
export function useEnrollCourse() {
  const qc = useQueryClient();

  return useMutation({
    // `{ courseId, classId }` xếp luôn vào lớp đã chọn; chuỗi `courseId` = không chọn lớp (cách gọi cũ).
    mutationFn: (vars: CourseClassVars) => {
      const { courseId, classId } = splitCourseClassVars(vars);
      return classId ? courseService.enroll(courseId, classId) : courseService.enroll(courseId);
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: courseKeys.enrolled() });
      // Vừa ghi danh (có thể kèm xếp lớp): tải lại số chỗ + "lớp của tôi" để mục lớp hiện "Lớp của bạn" ngay, không chờ cache 30 giây.
      invalidateAfterEnrollment(qc, [splitCourseClassVars(vars).courseId]);
      toast.success("Đăng ký khoá học thành công!");
    },
    onError: (error: unknown, vars) => {
      console.error("Enrollment failed:", error);
      // Lớp hết chỗ / khoá học theo lớp vừa hết lớp mở: tải lại danh sách lớp để trang đổi sang "đăng ký nhận thông báo".
      if (isClassConflictError(error) || isNoOpenClassError(error)) {
        qc.invalidateQueries({ queryKey: openClassKeys.course(splitCourseClassVars(vars).courseId) });
      }
      toast.error("Đăng ký thất bại", {
        // 409 COURSE_NOT_FOR_SALE (khoá đã ngừng bán) nói rõ lý do; 5xx/mạng giữ câu chung.
        description: getErrorMessage(error, "Vui lòng thử lại sau"),
      });
    },
  });
}

