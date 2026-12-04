"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { AppShellLayout } from "@/components/layout/app-shell-layout";
import { RoleGuard } from "@/components/guards/role-guard";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { canUseFriends } from "@/components/friends/friends-access";
import { useAuthStore } from "@/stores/auth.store";
import { getSystemRoleLabel } from "@/lib/role-labels";
import { ORG_WORKING_ROLES } from "@/lib/org-permissions";
import { useSystemRoleRemap } from "@/hooks/use-system-role-remap";
import {
  normalizeRole,
  AUTH_ROUTES,
  resolveNavRole,
  isAdminAreaRole,
  isRouteAllowedForRole,
  getRoleRestrictedRedirect,
  getRoleRestrictedNotice,
  getRoleHomeRoute,
  CONTEST_PARTICIPANT_ROUTE_PATTERN,
  canAccessStudentOnlyRoute,
} from "@/lib/routes";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, hasHydrated, activeRole, sessionStatus, sessionEndedByUser } = useAuthStore();
  // Q3-05: chỉ có 3 giao diện. Vai tuỳ biến của tổ chức (vd QA3_TEACHER) dùng giao diện của VAI HỆ THỐNG người
  // dùng đang có; trước đây mã lạ làm RoleGuard đá sang /403 (ngõ cụt). Không quy được thì giữ nguyên mã -> /403
  // (trang 403 nay có lối về trang chủ thật, chuyển vai trò, đăng xuất).
  const { systemRole, needsRemap: needsRoleRemap } = useSystemRoleRemap();
  const normalizedRole = systemRole ?? normalizeRole(activeRole);
  const isAdminRole = isAdminAreaRole(normalizedRole);

  const isContestRoute = pathname === "/contests" || pathname.startsWith("/contests/");
  // Làm bài/kết quả/chứng nhận cần đăng nhập (middleware.ts cũng chặn) — không coi là public để
  // nhánh mất phiên bên dưới đưa về /login thay vì render trang rỗng.
  const isContestParticipantRoute = CONTEST_PARTICIPANT_ROUTE_PATTERN.test(pathname);

  const isPublicRoute =
    pathname === "/courses" ||
    pathname.startsWith("/courses/") ||
    pathname === "/discussions" ||
    pathname.startsWith("/discussions/") ||
    pathname.startsWith("/profile/") ||
    (isContestRoute && !isContestParticipantRoute);

  // A-P2-4 (QA 260927 admin): admin bị ép về /admin ngay cả khi chỉ muốn vào
  // trang tài khoản cá nhân (đổi mật khẩu, thiết bị, thông báo, tin nhắn, hồ
  // sơ) — không có cách nào đổi mật khẩu/xem thiết bị từ `(admin)/**`. Danh
  // sách route CHO PHÉP admin cùng cấu hình data-driven với menu theo role
  // (`components/layout/sidebar.tsx`/`bottom-nav.tsx` tự ẩn menu học
  // sinh/game-hoá cho vai ADMIN — không lặp logic ở đây).
  // Khớp CHÍNH XÁC — không dùng prefix "/settings" (sẽ vô tình cho phép luôn
  // "/settings/family", trang chỉ dành cho học sinh/phụ huynh mà admin
  // không có lý do vào).
  const ADMIN_ALLOWED_EXACT_ROUTES = ["/settings", "/settings/devices", "/notifications", "/messages"];
  // Cuộc thi (contract §7): admin xem danh sách/chi tiết ở chế độ chỉ đọc. Route con làm bài/kết
  // quả để backend trả 403/404 và trang hiện thông báo, không đẩy admin về /admin im lặng.
  const isAdminAllowedRoute =
    ADMIN_ALLOWED_EXACT_ROUTES.includes(pathname) ||
    pathname === "/profile" ||
    pathname.startsWith("/profile/") ||
    isContestRoute;

  // Review PR #26 MAJOR #1: menu ẩn "Cuộc thi"/"Nhóm"/"Xu"/"Thành tích"/
  // "Bảng xếp hạng"... với phụ huynh (`sidebar.tsx`/`bottom-nav.tsx`) nhưng
  // route vẫn mở — gõ thẳng URL vẫn vào được y nguyên nội dung học sinh. Route
  // guard PHẢI đọc CÙNG bảng data-driven `ROLE_SCOPED_ROUTES` (lib/routes.ts)
  // với menu, không tự kiểm role rời — nếu không sẽ lại lệch y hệt bug này.
  // Chỉ áp cho STUDENT/PARENT: ADMIN đã có cơ chế riêng ở trên
  // (ADMIN_ALLOWED_EXACT_ROUTES), GUEST/no-role không chạy qua nhánh này.
  //
  // CỐ Ý không loại trừ theo `isPublicRoute`: route public với khách vẫn có
  // thể bị chặn với một vai đã đăng nhập. Từ MVP "Cuộc thi" (contract §7, chủ
  // dự án 28/09) phụ huynh XEM được "/contests" và trang chi tiết, nhưng bị
  // chặn ở làm bài/kết quả/chứng nhận (ROLE_SCOPED_PATTERNS, lib/routes.ts).
  const navRole = resolveNavRole(isAuthenticated, normalizedRole);
  // Bạn bè (E2E 01/10 F1): bảng ROLE_SCOPED_ROUTES khoá theo NavRole, mà resolveNavRole quy TEACHER về
  // STUDENT (để dựng menu) nên giáo viên gõ thẳng /friends lọt qua và thấy trang học viên kèm lỗi 403. Khoá
  // thêm theo vai THẬT bằng canUseFriends, cùng hàm sidebar/bottom-nav dùng để ẩn mục menu (SSOT), để menu và
  // route không lệch nhau. Đích chuyển hướng là trang chủ của vai (getRoleHomeRoute), không bao giờ là /friends.
  const isFriendsRoute = pathname === "/friends" || pathname.startsWith("/friends/");
  const isRoleRestrictedRoute =
    isAuthenticated &&
    !isAdminRole &&
    !!normalizedRole &&
    (!isRouteAllowedForRole(pathname, navRole) ||
      // Round 2: vai ĐÃ quy đổi như hai cổng bên dưới; `activeRole` thô là mã tuỳ biến (vd QA3_STUDENT) ở lần render
      // đầu nên học viên của tổ chức bị đá khỏi /friends kèm toast sai.
      (isFriendsRoute && !canUseFriends(normalizedRole)) ||
      // /livestream, /my-grades: cùng lý do với Bạn bè, khoá theo vai THẬT (giáo viên không lọt qua NavRole STUDENT).
      // Q5-T15 (M3): dùng vai ĐÃ quy đổi (`normalizedRole`), không phải `activeRole` thô: vai tuỳ biến của tổ chức (vd
      // QA3_STUDENT) chưa kịp quy về STUDENT ở lần tải đầu sẽ bị đá khỏi /my-courses, /schedule kèm toast sai.
      !canAccessStudentOnlyRoute(pathname, normalizedRole));

  // N-08 (QA admin 260928, P1): mất phiên (bị khoá giữa phiên, token hết hạn) → bootstrap đặt
  // `anonymous` nhưng layout chỉ `return null` và KHÔNG có nhánh điều hướng nào — RoleGuard (nơi
  // có redirect /login) nằm BÊN DƯỚI lệnh return null đó nên không bao giờ mount → trang trắng vĩnh
  // viễn, kể cả sau khi tải lại. Chỉ điều hướng khi bootstrap đã KẾT LUẬN (`anonymous`), không
  // điều hướng lúc `checking` để khỏi đá người dùng đang khôi phục phiên hợp lệ.
  const isSessionLost = hasHydrated && sessionStatus === "anonymous" && !isPublicRoute;

  useEffect(() => {
    if (!hasHydrated) return;

    if (isSessionLost) {
      // Đăng xuất chủ động: về trang chủ, KHÔNG gắn ?redirect (người đăng nhập sau không bị đẩy
      // tới trang của người trước). Chỉ mất phiên thật mới giữ đường quay lại.
      if (sessionEndedByUser) {
        router.replace("/");
        return;
      }
      // Trang login đọc `?redirect=` (lưu sessionStorage, dùng sau khi đăng nhập xong).
      const current = `${window.location.pathname}${window.location.search}`;
      router.replace(`${AUTH_ROUTES.LOGIN}?redirect=${encodeURIComponent(current)}`);
      return;
    }

    // Admin roles should go to admin dashboard — trừ các trang tài khoản cá nhân được phép ở trên.
    if (isAuthenticated && isAdminRole && !isAdminAllowedRoute) {
      // Đích theo vai (SYSTEM_ADMIN -> /admin, ORG_OWNER -> /org): ép ORG_OWNER về /admin rơi vào /403.
      router.replace(getRoleHomeRoute(normalizedRole));
      return;
    }

    // Route không dành cho role hiện tại (vd phụ huynh gõ thẳng /achievements)
    // → về home của role đó, không phải màn trắng vô thời hạn. Riêng route con cuộc thi
    // (phụ huynh mở /contests/x/play) về trang chi tiết cuộc thi đó (contract §7).
    if (isRoleRestrictedRoute) {
      // P4: trước đây chuyển hướng IM LẶNG — người dùng tưởng trang trắng/lỗi. Báo một toast
      // nêu đúng vai trò và vì sao (route chỉ dành cho học viên).
      const notice = getRoleRestrictedNotice(pathname, normalizedRole, getSystemRoleLabel(normalizedRole ?? ""));
      toast.warning(notice.title, { description: notice.description });
      router.replace(getRoleRestrictedRedirect(pathname, normalizedRole));
      return;
    }

    // Authenticated but no role → redirect to role selection
    if (isAuthenticated && !normalizedRole && !isPublicRoute) {
      router.replace(AUTH_ROUTES.LOGIN_ROLE);
    }
  }, [
    hasHydrated,
    isSessionLost,
    sessionEndedByUser,
    isAuthenticated,
    isAdminRole,
    isAdminAllowedRoute,
    isRoleRestrictedRoute,
    normalizedRole,
    isPublicRoute,
    pathname,
    router,
  ]);

  // QA-A-06: các nhịp CHỜ (chưa hydrate, đang kiểm tra phiên, đang quy đổi vai) trước đây `return null` — HTML
  // render ở server cũng rỗng nên trên mạng/máy chậm người dùng nhìn màn trắng tinh (không khung, không spinner)
  // 15-30 giây. Hiện màn tải thay vì null; các nhịp đang CHUYỂN HƯỚNG đi nơi khác vẫn giữ null như cũ.
  const waitingScreen = <LoadingScreen variant="minimal" text="Đang tải..." />;

  // Chờ useSystemRoleRemap ghi vai hệ thống vào store: không dựng RoleGuard với mã vai lạ (sẽ đá sang /403 trước khi kịp quy đổi).
  if (needsRoleRemap) return waitingScreen;

  // Show nothing while redirecting to admin
  if (hasHydrated && isAuthenticated && isAdminRole && !isAdminAllowedRoute) return null;

  // Show nothing while redirecting away from a role-restricted route
  if (hasHydrated && isRoleRestrictedRoute) return null;

  // Public routes don't need auth
  if (isPublicRoute) {
    return <AppShellLayout allowTeacherFrame>{children}</AppShellLayout>;
  }

  // Wait for hydration
  if (!hasHydrated) return waitingScreen;

  // Đang chuyển về /login (useEffect ở trên): hiện chữ thay vì màn trắng, phòng khi điều hướng chậm.
  if (isSessionLost) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-sm text-muted-foreground" role="status">
        {sessionEndedByUser ? "Đang đăng xuất…" : "Đang chuyển tới trang đăng nhập…"}
      </div>
    );
  }

  // Đang kiểm tra phiên: màn tải. Đã đăng nhập nhưng chưa chọn vai trò thì useEffect đang chuyển sang chọn vai trò.
  if (!isAuthenticated) return waitingScreen;
  if (!normalizedRole) return null;

  // Admin trên trang tài khoản cá nhân: qua được RoleGuard bình thường (Sidebar/
  // BottomNav tự rẽ nhánh role ADMIN sang menu rỗng, không lộ menu học sinh).
  const allowedRoles = isAdminRole
    ? ["STUDENT", "TEACHER", "PARENT", "SYSTEM_ADMIN", ...ORG_WORKING_ROLES]
    : ["STUDENT", "TEACHER", "PARENT"];

  return (
    <RoleGuard roles={allowedRoles}>
      <AppShellLayout allowTeacherFrame>{children}</AppShellLayout>
    </RoleGuard>
  );
}
