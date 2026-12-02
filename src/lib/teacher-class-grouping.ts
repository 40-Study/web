import type { Class } from "@/services/class.service";

/** Tab trạng thái của danh sách lớp giảng viên (lưu ở `?status=`). */
export type ClassStatusTab = "teaching" | "draft" | "ended" | "archived";

export const CLASS_STATUS_TABS: { value: ClassStatusTab; label: string }[] = [
  { value: "teaching", label: "Đang dạy" },
  { value: "draft", label: "Nháp" },
  { value: "ended", label: "Đã kết thúc" },
  { value: "archived", label: "Lưu trữ" },
];

type ClassLike = Pick<Class, "id" | "name" | "status" | "is_ended" | "course_id" | "organization_id">;

/**
 * Tab của một lớp. "Đã kết thúc" chỉ theo `is_ended` backend trả (không tự suy từ `end_date`, cùng luật với
 * `getClassDisplayBadge`); lớp thiếu trạng thái coi như nháp, giống nhãn "Nháp".
 */
export function classStatusTab(cls: Pick<Class, "status" | "is_ended">): ClassStatusTab {
  if (cls.status === "archived") return "archived";
  if (cls.status === "active") return cls.is_ended === true ? "ended" : "teaching";
  return "draft";
}

export function parseStatusTab(value: string | null | undefined): ClassStatusTab {
  return CLASS_STATUS_TABS.some((t) => t.value === value) ? (value as ClassStatusTab) : "teaching";
}

export function countClassesByTab(classes: Pick<Class, "status" | "is_ended">[]): Record<ClassStatusTab, number> {
  const counts: Record<ClassStatusTab, number> = { teaching: 0, draft: 0, ended: 0, archived: 0 };
  for (const cls of classes) counts[classStatusTab(cls)] += 1;
  return counts;
}

/** Bỏ dấu + chữ thường để "lop react" khớp "Lớp ReactJS". */
export function normalizeSearch(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "d").toLowerCase().trim();
}

export interface ClassListFilters {
  query: string;
  tab: ClassStatusTab;
  /** "all" hoặc id khoá học. */
  courseId: string;
  /** "all", "personal" (lớp cá nhân) hoặc id tổ chức. */
  source: string;
}

export function filterClasses<T extends ClassLike>(classes: T[], f: ClassListFilters): T[] {
  const q = normalizeSearch(f.query);
  return classes.filter(
    (cls) =>
      classStatusTab(cls) === f.tab &&
      (f.courseId === "all" || cls.course_id === f.courseId) &&
      (f.source === "all" || (f.source === "personal" ? !cls.organization_id : cls.organization_id === f.source)) &&
      (!q || normalizeSearch(cls.name).includes(q)),
  );
}

export interface ClassGroup<T> {
  key: string;
  title: string;
  /** Có khi nhóm là một khoá của giảng viên: tiêu đề nhóm có link "Mở khoá học". */
  courseId?: string;
  classes: T[];
}

/**
 * Nhóm lớp theo khoá học (tên lấy từ khoá của giảng viên). Lớp không gắn khoá, hoặc gắn khoá không thuộc giảng viên
 * (lớp tổ chức), vào nhóm "Lớp của <tổ chức>" hoặc "Lớp khác"; không bao giờ hiện id. Trong nhóm: buổi tới gần nhất
 * trước, lớp chưa có buổi sau, rồi theo tên. Nhóm khoá đứng trước, sắp theo buổi tới gần nhất của nhóm rồi tên.
 */
export function groupClassesByCourse<T extends ClassLike>(
  classes: T[],
  opts: {
    courseTitles: Map<string, string>;
    organizationName: (organizationId: string) => string;
    nextStart: (classId: string) => number | undefined;
  },
): ClassGroup<T>[] {
  const groups = new Map<string, ClassGroup<T>>();
  for (const cls of classes) {
    const courseTitle = cls.course_id ? opts.courseTitles.get(cls.course_id) : undefined;
    const group: Omit<ClassGroup<T>, "classes"> = courseTitle
      ? { key: `course:${cls.course_id}`, title: courseTitle, courseId: cls.course_id }
      : cls.organization_id
        ? { key: `org:${cls.organization_id}`, title: `Lớp của ${opts.organizationName(cls.organization_id)}` }
        : { key: "other", title: "Lớp khác" };
    const existing = groups.get(group.key) ?? { ...group, classes: [] };
    existing.classes.push(cls);
    groups.set(group.key, existing);
  }
  const soonest = (cls: T) => opts.nextStart(cls.id) ?? Number.POSITIVE_INFINITY;
  const byName = (a: string, b: string) => a.localeCompare(b, "vi");
  const list = [...groups.values()];
  for (const g of list) g.classes.sort((a, b) => soonest(a) - soonest(b) || byName(a.name, b.name));
  const rank = (g: ClassGroup<T>) => (g.courseId ? 0 : g.key === "other" ? 2 : 1);
  return list.sort(
    (a, b) => rank(a) - rank(b) || soonest(a.classes[0]) - soonest(b.classes[0]) || byName(a.title, b.title),
  );
}

/** Một hàng hiển thị: nhóm nhiều lớp chiếm cả hàng; các nhóm 1 lớp liền nhau dồn chung một hàng lưới. */
export type ClassGroupRow<T> = { kind: "full"; group: ClassGroup<T> } | { kind: "packed"; groups: ClassGroup<T>[] };

/**
 * Gom các nhóm chỉ có 1 lớp đứng liền nhau thành một hàng lưới chung, để desktop không còn mỗi khoá một hàng với 1
 * thẻ và 2/3 bề ngang trống. Giữ nguyên thứ tự nhóm.
 */
export function packClassGroups<T>(groups: ClassGroup<T>[]): ClassGroupRow<T>[] {
  const rows: ClassGroupRow<T>[] = [];
  for (const group of groups) {
    const last = rows[rows.length - 1];
    if (group.classes.length > 1) rows.push({ kind: "full", group });
    else if (last?.kind === "packed") last.groups.push(group);
    else rows.push({ kind: "packed", groups: [group] });
  }
  return rows;
}
