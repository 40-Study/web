/**
 * Gom, lọc và đặt nhãn danh bạ nhắn tin của giáo viên (`GET /teachers/me/contacts`) — hàm thuần để test riêng.
 * Backend đã sắp xếp (online trước, rồi tên A→Z); ở đây chỉ gom nhóm và giữ nguyên thứ tự đó trong từng nhóm.
 */
import { withClassPrefix } from "@/lib/class-label";
import type {
  TeacherContactContextDTO,
  TeacherContactDTO,
  TeacherContactFilterClassDTO,
  TeacherContactKind,
} from "@/services/teacher-contacts.service";

export const COMPLETED_GROUP_TITLE = "Đã hoàn thành";
const OTHER_GROUP_TITLE = "Khác";
export const ALL_FILTER = "all";

export interface ContactFilters {
  kind: TeacherContactKind;
  /** Từ khoá đã debounce; so khớp không phân biệt hoa thường và dấu. */
  query: string;
  courseId: string;
  classId: string;
}

export interface ContactGroup {
  key: string;
  /** null = danh sách phẳng (tab Phụ huynh) nên không cần tiêu đề nhóm. */
  title: string | null;
  items: TeacherContactDTO[];
}

export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function matchesQuery(contact: TeacherContactDTO, query: string): boolean {
  const q = normalizeText(query);
  if (!q) return true;
  const haystacks = [contact.name, contact.user_name, ...contact.children.map((c) => c.name)];
  return haystacks.some((h) => normalizeText(h).includes(q));
}

function matchesCourseClass(contact: TeacherContactDTO, courseId: string, classId: string): boolean {
  if (courseId === ALL_FILTER && classId === ALL_FILTER) return true;
  return contact.contexts.some(
    (ctx) =>
      (courseId === ALL_FILTER || ctx.course_id === courseId) && (classId === ALL_FILTER || ctx.class_id === classId)
  );
}

/**
 * Là phụ huynh khi có con trong danh bạ. Một người vừa là học viên vừa là phụ huynh của học viên khác
 * được backend trả về MỘT dòng `kind=student` có cả `contexts` và `children` — dòng đó thuộc cả hai tab.
 */
export function isParentContact(contact: TeacherContactDTO): boolean {
  return contact.kind === "parent" || contact.children.length > 0;
}

export function isStudentContact(contact: TeacherContactDTO): boolean {
  return contact.kind === "student";
}

function isOfKind(contact: TeacherContactDTO, kind: TeacherContactKind): boolean {
  return kind === "parent" ? isParentContact(contact) : isStudentContact(contact);
}

/** Lọc theo tab, từ khoá, khoá và lớp. Bộ lọc khoá/lớp chỉ có nghĩa với học viên (phụ huynh không có `contexts`). */
export function filterContacts(contacts: TeacherContactDTO[], f: ContactFilters): TeacherContactDTO[] {
  return contacts.filter(
    (c) =>
      isOfKind(c, f.kind) &&
      matchesQuery(c, f.query) &&
      (f.kind === "parent" || matchesCourseClass(c, f.courseId, f.classId))
  );
}

/** Dòng vừa là học viên vừa là phụ huynh được đếm ở cả hai tab. */
export function countByKind(contacts: TeacherContactDTO[]): Record<TeacherContactKind, number> {
  return {
    student: contacts.filter(isStudentContact).length,
    parent: contacts.filter(isParentContact).length,
  };
}

/** Chọn khoá thì danh sách lớp chỉ còn lớp của khoá đó (lớp không gắn khoá luôn bị loại khi đã chọn khoá). */
export function classOptionsForCourse(
  classes: TeacherContactFilterClassDTO[],
  courseId: string
): TeacherContactFilterClassDTO[] {
  return courseId === ALL_FILTER ? classes : classes.filter((c) => c.course_id === courseId);
}

/** Ngữ cảnh gắn khoá xếp trước lớp không gắn khoá; còn lại theo tên khoá rồi tên lớp. */
function compareContexts(a: TeacherContactContextDTO, b: TeacherContactContextDTO): number {
  const hasCourse = Number(!!b.course_name?.trim()) - Number(!!a.course_name?.trim());
  if (hasCourse !== 0) return hasCourse;
  const byCourse = (a.course_name ?? "").localeCompare(b.course_name ?? "", "vi");
  return byCourse !== 0 ? byCourse : (a.class_name ?? "").localeCompare(b.class_name ?? "", "vi");
}

function sortedContexts(contexts: TeacherContactContextDTO[]): TeacherContactContextDTO[] {
  return [...contexts].sort(compareContexts);
}

/** `rank`: nhóm gắn khoá (0) xếp trước lớp không gắn khoá (1), "Khác" (2) cuối cùng trước "Đã hoàn thành". */
function groupOfContext(ctx: TeacherContactContextDTO): { key: string; title: string; rank: number } {
  const course = ctx.course_name?.trim();
  const cls = ctx.class_name?.trim();
  if (course && cls) return { key: `${ctx.course_id}|${ctx.class_id}`, title: `${course} · ${withClassPrefix(cls)}`, rank: 0 };
  if (course) return { key: `${ctx.course_id}|`, title: course, rank: 0 };
  if (cls) return { key: `|${ctx.class_id}`, title: `${withClassPrefix(cls)} (không gắn khoá)`, rank: 1 };
  return { key: "other", title: OTHER_GROUP_TITLE, rank: 2 };
}

/**
 * Học viên gom theo khoá rồi tới lớp. Học viên học nhiều nơi chỉ xuất hiện ở nhóm đầu (dòng phụ liệt kê đủ);
 * người đã hoàn thành mọi khoá/lớp vào nhóm "Đã hoàn thành" xếp cuối.
 */
export function groupStudentContacts(students: TeacherContactDTO[]): ContactGroup[] {
  const groups = new Map<string, ContactGroup & { rank: number }>();
  const completed: TeacherContactDTO[] = [];
  for (const student of students) {
    const active = sortedContexts(student.contexts).find((ctx) => !ctx.completed);
    if (!active && student.contexts.length > 0) {
      completed.push(student);
      continue;
    }
    const { key, title, rank } = active ? groupOfContext(active) : groupOfContext({ course_id: null, course_name: null, class_id: null, class_name: null, completed: false });
    const group = groups.get(key) ?? { key, title, rank, items: [] };
    group.items.push(student);
    groups.set(key, group);
  }
  const result: ContactGroup[] = [...groups.values()]
    .sort((a, b) => a.rank - b.rank || (a.title ?? "").localeCompare(b.title ?? "", "vi"))
    .map(({ key, title, items }) => ({ key, title, items }));
  if (completed.length > 0) result.push({ key: "completed", title: COMPLETED_GROUP_TITLE, items: completed });
  return result;
}

/** Tab Phụ huynh là một danh sách phẳng. */
export function groupContacts(items: TeacherContactDTO[], kind: TeacherContactKind): ContactGroup[] {
  if (items.length === 0) return [];
  return kind === "parent" ? [{ key: "parents", title: null, items }] : groupStudentContacts(items);
}

function unique(values: (string | null | undefined)[]): string[] {
  return [...new Set(values.map((v) => v?.trim()).filter((v): v is string => !!v))];
}

function childNames(contact: TeacherContactDTO): string {
  return contact.children.map((c) => c.name).join(", ");
}

function parentLabel(contact: TeacherContactDTO): string {
  return childNames(contact) ? `Phụ huynh của ${childNames(contact)}` : "Phụ huynh";
}

/**
 * Dòng phụ trong hộp chọn: học viên liệt kê đủ lớp/khoá, phụ huynh nêu tên con.
 * `view` là tab đang xem: dòng gộp hiện theo tab (tab Phụ huynh luôn "Phụ huynh của …").
 */
export function contactSubtitle(contact: TeacherContactDTO, view?: TeacherContactKind): string {
  if (contact.kind === "parent" || view === "parent") return parentLabel(contact);
  return unique(sortedContexts(contact.contexts).flatMap((ctx) => [ctx.class_name, ctx.course_name])).join(" · ");
}

/** Nhãn vai trò dưới tên trong hộp thư giáo viên: `Học viên · 10A1`, `Phụ huynh của An` hoặc gộp cả hai. */
export function contactRoleLabel(contact: TeacherContactDTO): string {
  if (contact.kind === "parent") return parentLabel(contact);
  const ctx = sortedContexts(contact.contexts).find((c) => !c.completed) ?? sortedContexts(contact.contexts)[0];
  const place = ctx?.class_name?.trim() || ctx?.course_name?.trim();
  const student = place ? `Học viên · ${place}` : "Học viên";
  return contact.children.length > 0 ? `${student} · ${parentLabel(contact)}` : student;
}

export function buildRoleLabelMap(contacts: TeacherContactDTO[]): Map<string, string> {
  return new Map(contacts.map((c) => [c.user_id, contactRoleLabel(c)]));
}

/** Phụ huynh liên hệ được của một học viên (theo `children`, không theo `parent_name` vì trường đó không có user_id). */
export function parentsOfStudent(contacts: TeacherContactDTO[], studentUserId: string): TeacherContactDTO[] {
  return contacts.filter((c) => isParentContact(c) && c.children.some((child) => child.user_id === studentUserId));
}
