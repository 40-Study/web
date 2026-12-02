export const HOME_WIDGETS = [
  {
    id: "today",
    title: "Hôm nay",
    description: "Buổi học, buổi live và bài tập đến hạn trong ngày.",
    width: "lg:col-span-7",
  },
  {
    id: "continue",
    title: "Tiếp tục học",
    description: "Quay lại khoá học gần đây nhất.",
    width: "lg:col-span-5",
  },
  {
    id: "due-assignments",
    title: "Bài tập cần làm",
    description: "Bài đang mở chưa nộp, sắp theo hạn.",
    width: "lg:col-span-6",
  },
  {
    id: "activity",
    title: "Hoạt động học tập",
    description: "Nhìn lại hoạt động trong 7 ngày gần đây.",
    width: "lg:col-span-6",
  },
  {
    id: "overview",
    title: "Tổng quan học tập",
    description: "Khoá học, bài học và thành tích của bạn.",
    width: "lg:col-span-4",
  },
  {
    id: "streak",
    title: "Chuỗi ngày học",
    description: "Giữ nhịp học tập mỗi ngày.",
    width: "lg:col-span-4",
  },
  {
    id: "xp",
    title: "Điểm kinh nghiệm",
    description: "Theo dõi XP và tiến độ lên cấp.",
    width: "lg:col-span-4",
  },
  {
    id: "schedule",
    title: "Buổi sắp tới",
    description: "Các buổi học trong 7 ngày tới.",
    width: "lg:col-span-6",
  },
  {
    id: "shortcuts",
    title: "Truy cập nhanh",
    description: "Mở các không gian học tập quen thuộc.",
    width: "lg:col-span-6",
  },
  {
    id: "courses",
    title: "Khoá học của bạn",
    description: "Tiến độ của các khoá học đã đăng ký.",
    width: "lg:col-span-6",
  },
  {
    id: "recommended",
    title: "Khám phá thêm",
    description: "Các khoá học nổi bật dành cho bạn.",
    width: "lg:col-span-6",
  },
] as const;

export type HomeWidgetId = (typeof HOME_WIDGETS)[number]["id"];

/**
 * Bố cục mặc định: việc của hôm nay trước (buổi học, bài đến hạn), rồi học tiếp, rồi số liệu. "Truy cập nhanh" không
 * còn trong mặc định vì trùng menu, vẫn thêm lại được ở "Tuỳ chỉnh trang chủ".
 */
export const DEFAULT_HOME_LAYOUT: HomeWidgetId[] = [
  "today",
  "continue",
  "due-assignments",
  "schedule",
  "courses",
  "activity",
  "streak",
  "xp",
  "overview",
  "recommended",
];

/**
 * Widget ra đời sau bản lưu v1 (mảng id thuần). Bố cục v1 người dùng đã lưu được giữ nguyên thứ tự và chỉ chèn các
 * widget này vào đúng chỗ, một lần: sau khi lưu lại, bố cục ghi dạng v2 nên widget người dùng đã bỏ không bị chèn lại.
 */
const ADDED_AFTER_V1: { id: HomeWidgetId; after: HomeWidgetId | null }[] = [
  { id: "today", after: null },
  { id: "due-assignments", after: "continue" },
];

const isWidgetId = (id: unknown): id is HomeWidgetId => HOME_WIDGETS.some((widget) => widget.id === id);

function sanitize(ids: unknown[]): HomeWidgetId[] {
  return [...new Set(ids.filter(isWidgetId))];
}

function migrateV1(ids: HomeWidgetId[]): HomeWidgetId[] {
  const next = [...ids];
  for (const { id, after } of ADDED_AFTER_V1) {
    if (next.includes(id)) continue;
    const anchor = after ? next.indexOf(after) : -1;
    next.splice(after === null ? 0 : anchor === -1 ? Math.min(1, next.length) : anchor + 1, 0, id);
  }
  return next;
}

/**
 * Đọc bố cục đã lưu. v1 = mảng id (bản cũ) → chèn widget mới; v2 = `{ version: 2, widgets }` → dùng nguyên.
 * Id lạ và trùng bị bỏ; dữ liệu hỏng thì về mặc định.
 */
export function readHomeLayout(value: string | null): HomeWidgetId[] {
  if (!value) return [...DEFAULT_HOME_LAYOUT];
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) return migrateV1(sanitize(parsed));
    if (parsed && typeof parsed === "object" && (parsed as { version?: unknown }).version === 2) {
      const widgets = (parsed as { widgets?: unknown }).widgets;
      return Array.isArray(widgets) ? sanitize(widgets) : [...DEFAULT_HOME_LAYOUT];
    }
    return [...DEFAULT_HOME_LAYOUT];
  } catch {
    return [...DEFAULT_HOME_LAYOUT];
  }
}

/** Chuỗi lưu vào localStorage (v2). */
export function serializeHomeLayout(widgets: HomeWidgetId[]): string {
  return JSON.stringify({ version: 2, widgets });
}
