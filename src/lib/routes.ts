import { isOrgWorkingRole } from "./org-permissions";

export const AUTH_ROUTES = {
  LOGIN: "/login",
  LOGIN_ROLE: "/login/role",
  LOGIN_ORGANIZATION: "/login/organization",
  LOGIN_CHILDREN: "/login/children",
  REGISTER: "/register",
  REGISTER_FORM: "/register/form",
  REGISTER_ROLE: "/register/role",
  REGISTER_SUCCESS: "/register/success",
  OTP: "/otp",
  FORGOT_PASSWORD: "/forgot-password",
  FORGOT_PASSWORD_OTP: "/forgot-password/otp",
  RESET_PASSWORD: "/reset-password",
  RESET_PASSWORD_SUCCESS: "/reset-password/success",
  ACCEPT_INVITATION: "/accept-invitation",
} as const;

// Role-based home routes
export const ROLE_HOME_ROUTES: Record<string, string> = {
  STUDENT: "/home",
  TEACHER: "/teacher/schedule",
  PARENT: "/home",
  SYSTEM_ADMIN: "/admin",
  // Chủ tổ chức có khu riêng /org (thành viên, lớp của tổ chức). /admin chỉ dành cho SYSTEM_ADMIN: ORG_OWNER chỉ có
  // quyền phạm vi tổ chức nên bị (admin)/layout.tsx đá về /403 (đưa về /admin từng khiến vòng lặp "Về trang chủ").
  ORG_OWNER: "/org",
  // GD0: vai quản lý mặc định của tổ chức (quản trị, giáo vụ, kế toán) làm việc trong cùng khu /org; menu lọc theo quyền.
  ORG_ADMIN: "/org",
  ORG_ACADEMIC: "/org",
  ORG_ACCOUNTANT: "/org",
  // Phase 3: ứng viên chưa có quyền giảng dạy — trang duy nhất có ý nghĩa là hồ sơ ứng tuyển.
  TEACHER_APPLICANT: "/teacher-application",
} as const;

const ROLE_ALIASES: Record<string, string> = {
  ADMIN: "SYSTEM_ADMIN",
};

/** Normalize role to uppercase string. Accepts string or UnifiedRole object. */
export function normalizeRole(role?: string | { role_name: string } | null): string | null {
  if (!role) return null;
  const name = typeof role === "string" ? role : role.role_name;
  const normalized = name.trim().toUpperCase();
  return ROLE_ALIASES[normalized] || normalized;
}

// Get home route based on role (fallback to student home)
export function getRoleHomeRoute(role?: string | null): string {
  const normalizedRole = normalizeRole(role);
  if (!normalizedRole) return ROLE_HOME_ROUTES.STUDENT;
  return ROLE_HOME_ROUTES[normalizedRole] || ROLE_HOME_ROUTES.STUDENT;
}

// Route công khai/dùng chung, không thuộc luồng auth (H-06 — footer/checkout cần
// đích thật thay vì href="#" hoặc route chưa tồn tại).
export const COMMON_ROUTES = {
  TERMS: "/terms",
  PRIVACY: "/privacy",
  NOTIFICATIONS: "/notifications",
} as const;

export const ROUTES = {
  HOME: "/",
  ...AUTH_ROUTES,
  ...COMMON_ROUTES,
} as const;

// ─── Role-scoped route access (review PR #26 MAJOR #1) ─────────────────────
//
// Trước đây `sidebar.tsx`/`bottom-nav.tsx` tự quyết định menu hiển thị gì
// theo role, còn `(app)/layout.tsx` chỉ kiểm role có thuộc nhóm
// STUDENT/TEACHER/PARENT hay không cho TOÀN BỘ `(app)/**` — không phân biệt
// sub-route. Kết quả: phụ huynh ẩn "Cuộc thi"/"Nhóm"/"Xu"/"Thành tích" khỏi
// menu nhưng gõ thẳng URL vẫn vào được y nguyên nội dung game-hoá của học
// sinh. Bảng này là NGUỒN DUY NHẤT cho cả hai — `sidebar.tsx` lọc menu bằng
// nó, `(app)/layout.tsx` lọc route bằng nó — nên không thể lệch nhau nữa.

export type NavRole = "GUEST" | "STUDENT" | "PARENT" | "ADMIN";

/**
 * Vai quản trị (khu /admin hoặc /org), không phải vai học/dạy: SYSTEM_ADMIN và các vai làm việc của tổ chức (chủ, quản trị,
 * giáo vụ, kế toán). Khu học viên đưa các vai này về trang chủ của vai thay vì dựng menu học viên.
 */
export function isAdminAreaRole(normalizedRole: string | null | undefined): boolean {
  return normalizedRole === "SYSTEM_ADMIN" || isOrgWorkingRole(normalizedRole);
}

/**
 * Vai trò "điều hướng" hiện tại — dùng chung bởi Sidebar/BottomNav/AppLayout
 * thay vì mỗi nơi tự viết lại ternary GUEST/ADMIN/PARENT/STUDENT (nguồn của
 * chính lỗi MAJOR #1: 3 chỗ suy role độc lập, dễ lệch).
 */
export function resolveNavRole(isAuthenticated: boolean, normalizedRole: string | null): NavRole {
  if (!isAuthenticated) return "GUEST";
  if (isAdminAreaRole(normalizedRole)) return "ADMIN";
  if (normalizedRole === "PARENT") return "PARENT";
  return "STUDENT";
}

interface RoleScopedRoute {
  /** Route tĩnh (không có tham số động) trong `(app)/**`. */
  href: string;
  /** Vai trò được vào route này. Không nằm trong bảng => không bị hạn chế bởi cơ chế này. */
  roles: NavRole[];
  /** Chỉ vai THẬT là STUDENT (TEACHER bị loại dù resolveNavRole quy về STUDENT) — nguồn của requiresRealStudentRole. */
  realStudentOnly?: true;
  /**
   * Q6-T03: route mở cho học viên VÀ phụ huynh nhưng không có nghĩa với giảng viên (vd /settings/family). Không dùng được
   * `realStudentOnly` vì cờ đó đòi vai thật là STUDENT nên sẽ đá cả phụ huynh; cờ này chỉ chặn vai THẬT là giảng viên.
   */
  blocksTeacher?: true;
  /** Q5-T15: nơi đưa giảng viên (vai THẬT) về khi gõ thẳng route học viên này, thay cho trang chủ của vai. */
  teacherFallback?: string;
}

/**
 * Mọi route "học sinh/game-hoá" phụ huynh không cần tới — kể cả
 * "/leaderboard" (chỉ có link ở bottom-nav mobile học sinh, KHÔNG có trong
 * sidebar desktop) vẫn phải nằm ở đây vì đây là bảng gate ROUTE, không phải
 * bảng "menu item nào tồn tại".
 */
export const ROLE_SCOPED_ROUTES: RoleScopedRoute[] = [
  // Cuộc thi (contract §7, chủ dự án 28/09): phụ huynh XEM được danh sách + chi tiết (chỉ đọc).
  // Ba route con làm bài/kết quả/chứng nhận do ROLE_SCOPED_PATTERNS bên dưới chặn riêng.
  { href: "/contests", roles: ["GUEST", "STUDENT", "PARENT"] },
  // Q5-T15: giảng viên gõ thẳng URL từng thấy trang học viên ("Bạn chưa đăng ký khoá học nào") trong khung giảng viên.
  { href: "/my-courses", roles: ["STUDENT"], realStudentOnly: true, teacherFallback: "/teacher/courses" },
  // "Lớp của tôi" (học viên, chỉ đọc): giảng viên gõ thẳng URL về trang lớp giảng viên.
  { href: "/my-classes", roles: ["STUDENT"], realStudentOnly: true, teacherFallback: "/teacher/classes" },
  { href: "/schedule", roles: ["STUDENT"], realStudentOnly: true, teacherFallback: "/teacher/schedule" },
  // Bài tập là của học viên (QA P3): phụ huynh gõ thẳng URL từng thấy nav học sinh +
  // "Bạn có 0 bài tập" — cùng lớp bug role-leak với /friends. Menu cũng đọc bảng này.
  // Q6-T02: cùng nhóm /my-courses: giảng viên gõ thẳng URL từng thấy trang học viên liệt kê CHÍNH buổi của mình như bài
  // đang làm ("Làm bài ngay"). Chỉ vai STUDENT thật; giảng viên về trang giảng viên tương ứng (hoặc trang chủ nếu không có).
  { href: "/my-assignments", roles: ["STUDENT"], realStudentOnly: true, teacherFallback: "/teacher/assignments" },
  // Danh sách khoá học yêu thích (QA2 F-10): của học viên; phụ huynh/admin không có wishlist.
  { href: "/wishlist", roles: ["STUDENT"], realStudentOnly: true },
  // Buổi livestream và sổ điểm là của học viên (A-08, A-07); sidebar/bottom-nav đọc roles từ đây.
  { href: "/livestream", roles: ["STUDENT"], realStudentOnly: true },
  { href: "/my-grades", roles: ["STUDENT"], realStudentOnly: true },
  // Nhận xét sau buổi học (GET /me/session-evaluations): của học viên; đích của thông báo session_evaluated.
  { href: "/my-evaluations", roles: ["STUDENT"], realStudentOnly: true },
  { href: "/my-attendance", roles: ["STUDENT"], realStudentOnly: true, teacherFallback: "/teacher/classes" },
  // Học sinh tự xin nghỉ (backend /student/absence-requests chỉ nhận vai học sinh); giảng viên về trang duyệt đơn.
  { href: "/my-absence-requests", roles: ["STUDENT"], realStudentOnly: true, teacherFallback: "/teacher/absence-requests" },
  { href: "/certificates", roles: ["STUDENT"], realStudentOnly: true },
  { href: "/groups", roles: ["STUDENT"], realStudentOnly: true },
  { href: "/coins", roles: ["STUDENT"], realStudentOnly: true },
  { href: "/achievements", roles: ["STUDENT"], realStudentOnly: true },
  { href: "/leaderboard", roles: ["STUDENT"], realStudentOnly: true },
  // Bạn bè (QA vòng 2): trang xã hội của học sinh, phụ huynh không có lý do vào. Menu đã bỏ mục này
  // (sidebar.tsx) nhưng gõ thẳng URL vẫn mở được — (app)/layout.tsx đọc bảng này để chuyển về home.
  { href: "/friends", roles: ["STUDENT"] },
  // Q6-T03: giảng viên không có liên kết phụ huynh; phụ huynh vẫn vào (nên không dùng realStudentOnly).
  { href: "/settings/family", roles: ["STUDENT", "PARENT"], blocksTeacher: true },
  { href: "/messages", roles: ["STUDENT", "PARENT"] },
];

/**
 * Route con của cuộc thi mà chỉ THÍ SINH dùng: làm bài, kết quả, chứng nhận (contract §7).
 * Dùng chung bởi `middleware.ts` (cần đăng nhập dù "/contests" là public) và bảng
 * ROLE_SCOPED_PATTERNS (phụ huynh bị chặn) — một regex, không lặp ở hai nơi.
 */
export const CONTEST_PARTICIPANT_ROUTE_PATTERN = /^\/contests\/[^/]+\/(?:play|result|certificate)(?:\/|$)/;

interface RoleScopedPattern {
  pattern: RegExp;
  roles: NavRole[];
  /** Một đường dẫn mẫu khớp `pattern` — test ma trận role dùng. */
  example: string;
  /** Nơi đưa người không đủ quyền về (thay vì trang chủ của vai trò). */
  fallback: (pathname: string) => string;
}

/**
 * Route có tham số động không biểu diễn được bằng tiền tố `href` ở bảng trên. Được kiểm TRƯỚC
 * ROLE_SCOPED_ROUTES vì cụ thể hơn: "/contests/x/play" khớp cả tiền tố "/contests" (phụ huynh
 * được phép) lẫn pattern này (chỉ học viên) — pattern phải thắng.
 * TEACHER cũng được quy về nav role STUDENT (resolveNavRole) nên vẫn vào được; backend trả 403
 * `CONTEST_ROLE_NOT_ALLOWED` và trang hiện thông báo, đúng bảng route §7.
 */
export const ROLE_SCOPED_PATTERNS: RoleScopedPattern[] = [
  {
    pattern: CONTEST_PARTICIPANT_ROUTE_PATTERN,
    roles: ["STUDENT"],
    example: "/contests/demo/play",
    fallback: (pathname) => pathname.replace(/\/(?:play|result|certificate)(?:\/.*)?$/, ""),
  },
];

/**
 * `pathname` không khớp entry nào => route này không do bảng trên quản lý
 * (vd `/notifications`, `/checkout`, `/cart`...) => luôn cho qua ở tầng này.
 */
export function isRouteAllowedForRole(pathname: string, role: NavRole): boolean {
  const scopedPattern = ROLE_SCOPED_PATTERNS.find((p) => p.pattern.test(pathname));
  if (scopedPattern) return scopedPattern.roles.includes(role);
  const entry = ROLE_SCOPED_ROUTES.find(
    (r) => pathname === r.href || pathname.startsWith(`${r.href}/`)
  );
  if (!entry) return true;
  return entry.roles.includes(role);
}

/**
 * Route chỉ dành cho vai THẬT là STUDENT. Bảng ROLE_SCOPED_ROUTES khoá theo NavRole mà resolveNavRole quy TEACHER
 * về STUDENT (để dựng khung), nên giáo viên gõ thẳng URL vẫn lọt; menu và guard cùng đọc hàm này để không lệch.
 */
const STUDENT_REAL_ROLE_ROUTES = ROLE_SCOPED_ROUTES.filter((r) => r.realStudentOnly).map((r) => r.href);

const TEACHER_BLOCKED_ROUTES = ROLE_SCOPED_ROUTES.filter((r) => r.blocksTeacher).map((r) => r.href);

export function requiresRealStudentRole(pathname: string): boolean {
  return STUDENT_REAL_ROLE_ROUTES.some((href) => pathname === href || pathname.startsWith(`${href}/`));
}

/**
 * Route học viên-only có mở được với vai ĐANG DÙNG không (route không thuộc nhóm này luôn true). Truyền vai ĐÃ quy đổi
 * (`systemRole ?? normalizeRole(activeRole)`): vai tuỳ biến của tổ chức chưa quy về STUDENT sẽ bị coi là không phải học viên.
 */
export function canAccessStudentOnlyRoute(pathname: string, activeRole?: string | null): boolean {
  const role = normalizeRole(activeRole);
  if (requiresRealStudentRole(pathname) && role !== "STUDENT") return false;
  if (role === "TEACHER" && TEACHER_BLOCKED_ROUTES.some((href) => pathname === href || pathname.startsWith(`${href}/`))) {
    return false;
  }
  return true;
}

/**
 * Vai ĐANG DÙNG có được dùng ví xu không — đọc cùng entry "/coins" của bảng route nên menu, route guard,
 * chip số dư ở header và `useCoinWallet` không thể lệch nhau (phụ huynh/admin không có ví).
 */
export function canUseCoinWallet(activeRole?: string | null): boolean {
  const role = normalizeRole(activeRole);
  // QA-B-20: resolveNavRole quy TEACHER về STUDENT (để dựng menu) nên giảng viên từng thấy chip xu "0" và gọi
  // /coins/wallet mỗi trang. Xu là tính năng của học viên; khoá theo vai THẬT như canAccessStudentOnlyRoute.
  if (role === "TEACHER") return false;
  return isRouteAllowedForRole("/coins", resolveNavRole(true, role));
}

/**
 * Lời nhắn hiện kèm khi route bị chặn theo vai trò và người dùng được đưa về home. Mặc định: "không dành cho <vai>".
 * Giảng viên mở /livestream (danh sách buổi của HỌC VIÊN): đích về /teacher/schedule là đúng nơi giảng viên quản
 * lý buổi livestream của mình, nên nói thẳng thay vì chuyển hướng như bị lỗi (Q3-24).
 */
export function getRoleRestrictedNotice(
  pathname: string,
  role: string | null | undefined,
  roleLabel: string
): { title: string; description: string } {
  if (normalizeRole(role) === "TEACHER" && (pathname === "/livestream" || pathname.startsWith("/livestream/"))) {
    return {
      title: "Buổi livestream của bạn nằm trong Lịch giảng dạy.",
      description: "Trang /livestream là danh sách buổi học dành cho học viên nên bạn được đưa về Lịch giảng dạy.",
    };
  }
  // Q5-T15 (L2): giảng viên mở /my-courses, /schedule được đưa tới trang giảng viên tương ứng, không phải trang chủ.
  if (findTeacherFallback(pathname, role)) {
    return {
      title: `Trang này không dành cho ${roleLabel}.`,
      description: "Bạn đã được đưa về trang tương ứng dành cho giảng viên.",
    };
  }
  return {
    title: `Trang này không dành cho ${roleLabel}.`,
    description: "Bạn đã được đưa về trang chủ phù hợp với vai trò của mình.",
  };
}

/** `teacherFallback` của route học viên mà `pathname` thuộc về; chỉ khi vai THẬT là giảng viên (nguồn: ROLE_SCOPED_ROUTES). */
function findTeacherFallback(pathname: string, role?: string | null): string | undefined {
  if (normalizeRole(role) !== "TEACHER") return undefined;
  return ROLE_SCOPED_ROUTES.find((r) => pathname === r.href || pathname.startsWith(`${r.href}/`))?.teacherFallback;
}

/**
 * Link nội bộ tới route học viên: giảng viên được trỏ thẳng tới trang giảng viên tương ứng, để bấm vào không bị
 * guard của (app)/layout đá lại kèm toast cảnh báo. Vai khác giữ nguyên `href`.
 */
export function resolveRoleAwareHref(href: string, role?: string | null): string {
  return findTeacherFallback(href, role) ?? href;
}

/** Đích chuyển hướng khi route bị chặn theo vai trò: pattern có đích riêng, còn lại về home. */
export function getRoleRestrictedRedirect(pathname: string, role?: string | null): string {
  const scopedPattern = ROLE_SCOPED_PATTERNS.find((p) => p.pattern.test(pathname));
  if (scopedPattern) return scopedPattern.fallback(pathname);
  return findTeacherFallback(pathname, role) ?? getRoleHomeRoute(role);
}
