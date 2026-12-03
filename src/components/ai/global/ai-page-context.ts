/**
 * Ngữ cảnh "đang xem trang nào" cho trợ lý AI, suy ra hoàn toàn từ route. Web chỉ gửi loại trang, id lấy từ URL và
 * đường dẫn (không kèm query để không lộ token/tham số riêng tư); backend tự kiểm quyền với id rồi mới dùng.
 */
import type { AiChatPage, AiChatPageKind } from "@/services/ai.service";
import { normalizeRole } from "@/lib/routes";

const MAX_PATH_LENGTH = 200;

/** Đoạn tĩnh của route giáo viên, không phải id khoá học. */
const TEACHER_COURSE_STATIC = new Set(["create"]);

function resolve(segments: string[], role: string | null): { kind: AiChatPageKind; id?: string } {
  const [a, b, c, d, e] = segments;

  if (!a || a === "home") return { kind: role === "PARENT" ? "parent" : "home" };

  if (a === "parent") {
    return b === "children" && c ? { kind: "parent_child", id: c } : { kind: "parent" };
  }

  // Trình phát bài học: /learn/:courseSlug/:lessonId
  if (a === "learn" && b) return c ? { kind: "lesson", id: c } : { kind: "course", id: b };

  // Trang khoá học công khai, bài tập của khoá, và /courses/:slug/learn (chuyển hướng sang trình phát).
  if (a === "courses" && b) return { kind: "course", id: b };

  // Phòng học trực tuyến và trang bản ghi của buổi: roomName chính là id buổi.
  if (a === "rooms" && b) return { kind: "live_session", id: b };

  if (a === "schedule") return { kind: "schedule" };

  if (a === "teacher") {
    if (b === "schedule") return { kind: "schedule" };
    if (b === "ai") return { kind: "studio" };
    if (b === "classes" && c) return { kind: "teacher_class", id: c };
    if (b === "courses" && c && !TEACHER_COURSE_STATIC.has(c)) {
      return d === "lessons" && e ? { kind: "lesson", id: e } : { kind: "course", id: c };
    }
    return { kind: "teacher" };
  }

  return { kind: "other" };
}

/** Route -> `{kind, id, path}` gửi trong trường `page` của yêu cầu chat. */
export function derivePageContext(pathname: string | null | undefined, role?: string | null): AiChatPage {
  const clean = (pathname || "/").split(/[?#]/)[0] || "/";
  let segments: string[];
  try {
    segments = clean.split("/").filter(Boolean).map((s) => decodeURIComponent(s));
  } catch {
    // URL mã hoá hỏng: vẫn gửi đường dẫn, coi là trang không xác định.
    return { kind: "other", path: clean.slice(0, MAX_PATH_LENGTH) };
  }
  const { kind, id } = resolve(segments, normalizeRole(role));
  return { kind, ...(id ? { id } : {}), path: clean.slice(0, MAX_PATH_LENGTH) };
}

const KIND_LABELS: Partial<Record<AiChatPageKind, string>> = {
  course: "Khoá học",
  lesson: "Bài học",
  video: "Video bài giảng",
  live_session: "Buổi học trực tuyến",
  schedule: "Lịch học",
  parent: "Trang phụ huynh",
  parent_child: "Hồ sơ học tập của con",
  teacher: "Khu giảng dạy",
  teacher_class: "Lớp học",
  studio: "AI Studio",
};

/** Trang chủ và trang không xác định không có gì đáng nói nên không hiện chip (vẫn gửi `page` để AI biết đường dẫn). */
export function pageHasChip(page: AiChatPage): boolean {
  return page.kind in KIND_LABELS;
}

const SITE_TITLE_SUFFIX = /\s*[|—]\s*ForteX.*$/;

/**
 * Tên hiện trên chip "Đang xem: …": ưu tiên tiêu đề thật của trang (document.title bỏ hậu tố thương hiệu), nếu trang
 * chưa đặt tiêu đề riêng thì dùng nhãn theo loại trang.
 */
export function pageContextTitle(page: AiChatPage, documentTitle?: string | null): string {
  const title = (documentTitle ?? "").replace(SITE_TITLE_SUFFIX, "").trim();
  if (title && !title.startsWith("ForteX")) return title.length > 60 ? `${title.slice(0, 59)}…` : title;
  return KIND_LABELS[page.kind] ?? "Trang hiện tại";
}
