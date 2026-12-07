/**
 * Next.js middleware for route protection
 */

import { NextRequest, NextResponse } from "next/server";
import { CONTEST_PARTICIPANT_ROUTE_PATTERN } from "@/lib/routes";
import { buildLoginRedirectUrl } from "@/lib/login-redirect";
import { MISSING_RESOURCE_REWRITE_PATH, isMissingResource } from "@/lib/missing-resource-probe";

// Routes accessible without authentication. Đối chiếu `find src/app -name
// page.tsx` (B-02, plans/reports/code-reviewer-260909-1412-web-review.md) —
// thiếu các route này khiến OAuth login hỏng hoàn toàn + toàn bộ trang công
// khai (catalog khoá học, discussions, tra cứu chứng chỉ, footer links) bị
// middleware redirect về /login.
const PUBLIC_ROUTES = [
  "/",
  "/login",
  "/register",
  "/otp",
  "/forgot-password",
  "/reset-password",
  "/about",
  "/oauth",
  "/accept-invitation",
  "/courses",
  // Cuộc thi (contract §7): khách xem danh sách + chi tiết. Làm bài/kết quả/chứng nhận vẫn cần
  // đăng nhập — xem AUTH_SUBROUTE_PATTERNS.
  "/contests",
  "/discussions",
  "/certificates/verify",
  "/terms",
  "/privacy",
  // Trợ giúp/FAQ công khai (F2, QA vòng 2): khách cũng cần đọc; trước đây nằm ở (app)/help.
  "/help",
  "/403",
];

// /courses là public (catalog + chi tiết khoá học) NHƯNG /courses/[slug]/learn
// (trang học bài) vẫn phải qua middleware — guard thật sự nằm ở client
// (learn-route-guard.tsx) nên không thể để middleware coi nó là public.
const LEARN_ROUTE_PATTERN = /^\/courses\/[^/]+\/learn(?:\/|$)/;

// Review PR #25 (BLOCKER #2): (app)/courses/[slug]/exercises/page.tsx nằm
// trong route group CẦN đăng nhập, nhưng /courses/[slug]/exercises vẫn khớp
// tiền tố public "/courses" ở trên — cùng lỗ hổng như /courses/[slug]/learn,
// phát hiện nhờ test liệt kê MỌI page.tsx dưới các route group cần đăng nhập.
const EXERCISES_ROUTE_PATTERN = /^\/courses\/[^/]+\/exercises(?:\/|$)/;

// Route con của các group cần đăng nhập nhưng lại khớp tiền tố public
// "/courses" hoặc "/contests" — PHẢI loại trừ khỏi isPublicRoute, xem
// isProtectedRoute bên dưới. Pattern cuộc thi lấy từ lib/routes.ts (dùng chung
// với bảng chặn phụ huynh ROLE_SCOPED_PATTERNS).
const AUTH_SUBROUTE_PATTERNS = [LEARN_ROUTE_PATTERN, EXERCISES_ROUTE_PATTERN, CONTEST_PARTICIPANT_ROUTE_PATTERN];

// Tiền tố các route THẬT SỰ cần đăng nhập (đối chiếu `find src/app -name
// page.tsx`). QA khách 260927 (P1): trước đây middleware coi MỌI path không
// nằm trong PUBLIC_ROUTES là "cần đăng nhập", kể cả URL rác không tồn tại
// route nào — khách gõ nhầm URL bị đá thẳng sang màn hình login giống hệt
// "cần đăng nhập", không có cách nào biết đó là 404. Danh sách dưới đây liệt
// kê tiền tố route BẢO VỆ thật; path không khớp bất kỳ tiền tố nào (và không
// nằm trong PUBLIC_ROUTES) được coi là không tồn tại và để Next.js tự render
// app/not-found.tsx thay vì ép về /login.
const PROTECTED_ROUTE_PREFIXES = [
  "/admin",
  "/achievements",
  "/ai-chat",
  "/cart",
  "/certificates",
  "/checkout",
  "/coins",
  "/friends",
  "/groups",
  "/home",
  "/leaderboard",
  "/learn",
  // Danh sách buổi livestream của học viên (A-08).
  "/livestream",
  "/messages",
  "/my-absence-requests",
  "/my-assignments",
  "/my-attendance",
  "/my-classes",
  "/my-courses",
  "/my-evaluations",
  "/my-grades",
  "/my-vouchers",
  "/notifications",
  // Khu quản lý tổ chức (chủ, quản trị, giáo vụ, kế toán); quyền tổ chức do (org)/layout kiểm.
  "/org",
  // Người nhận xác nhận chuyển quyền sở hữu tổ chức, route group (account) (GD0 W0d).
  "/ownership-transfer",
  // "Đơn hàng của tôi" (lane B vòng 2, B3).
  "/orders",
  "/parent",
  "/profile",
  "/quizzes",
  "/rooms",
  "/schedule",
  "/settings",
  // Ví chi tiêu của học viên (/wallet/me, /wallet/transactions — lane D follow-up).
  "/wallet",
  "/teacher",
  // Không khớp tiền tố "/teacher" ở trên (so theo "/teacher/"), phải liệt kê riêng.
  "/teacher-application",
  // Khoá học yêu thích của học viên (QA2 F-10).
  "/wishlist",
];

// Tên cookie httpOnly do backend set — khớp internal/handler/auth_handler.go
// (Login/RefreshToken: "accessToken" 15 phút, "rfToken" 24h).
const ACCESS_TOKEN_COOKIE = "accessToken";
const REFRESH_TOKEN_COOKIE = "rfToken";

/** Bảo vệ route theo cookie phiên (đồng bộ, không gọi mạng). */
export function routeGuard(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow public routes (trừ các route con cần đăng nhập của "/courses",
  // "/contests" — xem AUTH_SUBROUTE_PATTERNS)
  const isPublicRoute =
    !AUTH_SUBROUTE_PATTERNS.some((pattern) => pattern.test(pathname)) &&
    PUBLIC_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));

  if (isPublicRoute) {
    return NextResponse.next();
  }

  // Allow static files and API routes
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.includes(".")
  ) {
    return NextResponse.next();
  }

  // Path không khớp route bảo vệ nào đã biết (và không phải PUBLIC_ROUTES ở
  // trên) — không phải "cần đăng nhập", mà là route không tồn tại. Để
  // Next.js tự xử lý (render app/not-found.tsx) thay vì ép về /login.
  const isProtectedRoute =
    AUTH_SUBROUTE_PATTERNS.some((pattern) => pattern.test(pathname)) ||
    PROTECTED_ROUTE_PREFIXES.some(
      (route) => pathname === route || pathname.startsWith(`${route}/`)
    );

  if (!isProtectedRoute) {
    return NextResponse.next();
  }

  // H4: middleware trước đây là no-op hoàn toàn — token nằm ở cookie httpOnly
  // nên middleware ĐỌC ĐƯỢC qua request.cookies (không cần localStorage).
  // Chỉ kiểm tra SỰ TỒN TẠI của cookie, không verify chữ ký JWT — việc verify
  // và refresh vẫn do backend + api-client.ts (401 → /auth/refresh-token) xử lý.
  // Vai trò cụ thể (admin/teacher/parent...) vẫn do RoleGuard ở client kiểm tra.
  const hasAccessToken = request.cookies.has(ACCESS_TOKEN_COOKIE);
  const hasRefreshToken = request.cookies.has(REFRESH_TOKEN_COOKIE);

  if (!hasAccessToken && !hasRefreshToken) {
    // Trang login chỉ đọc `?redirect=` (trước đây gắn `?next=` nên đăng nhập xong không quay lại
    // được trang cũ). Đi qua sanitizeRedirect như chính trang login, và giữ cả query string.
    return NextResponse.redirect(buildLoginRedirectUrl(pathname, request.nextUrl.search, request.url));
  }

  return NextResponse.next();
}

export async function middleware(request: NextRequest) {
  const guarded = routeGuard(request);
  // Đã bị chặn (redirect /login) thì thôi; chỉ dò tài nguyên khi request được cho qua.
  if (guarded.headers.has("location")) return guarded;

  // F-08: URL khoá học/bài học/quiz không tồn tại phải ra 404 THẬT, không phải 200 + chữ "không tìm thấy".
  if (await isMissingResource(request)) {
    return NextResponse.rewrite(new URL(MISSING_RESOURCE_REWRITE_PATH, request.url));
  }
  return guarded;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization)
     * - favicon.ico (favicon)
     * - public files (images, etc.)
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\..*).+)",
  ],
};
