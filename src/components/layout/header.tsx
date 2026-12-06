"use client";

import Link from "next/link";
import { ForteXLogoIcon } from "@/components/landing/fortex-logo-icon";
import { useState } from "react";
import { LogOut, Menu, X, Coins } from "lucide-react";
import { siteConfig } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { AuthModal } from "@/components/auth/auth-modal";
import { GlobalSearch } from "@/components/layout/global-search";
import { CategoryMenu } from "@/components/layout/category-menu";
import { CartDropdown } from "@/components/layout/cart-dropdown";
import { HeaderQuickLinks } from "@/components/layout/header-quick-links";
import { useLogout } from "@/hooks/queries/use-auth";
import { StartClassNowButton } from "@/components/teacher/start-class-now-button";
import { useAuthStore } from "@/stores/auth.store";
import { useCoinWallet } from "@/hooks/queries/use-coins";
import { LearningStreakChip } from "@/components/gamification/learning-streak-chip";
import { canUseCoinWallet, getRoleHomeRoute, normalizeRole } from "@/lib/routes";
import { useUnreadCount } from "@/hooks/queries/use-notifications";
import { HeaderNotificationBell } from "@/components/layout/header-notification-bell";
import { HeaderAccountPanel, useHeaderUserMenuItems } from "@/components/layout/header-account-panel";

export { ordersMenuItem } from "@/components/layout/header-account-panel";
import { useNotificationSocket } from "@/hooks/use-notification-socket";

export function Header() {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [authModal, setAuthModal] = useState<{ isOpen: boolean; mode: "login" | "register" }>({
    isOpen: false,
    mode: "login",
  });

  const { isAuthenticated, user, activeRole, sessionStatus } = useAuthStore();
  // UX-A-02: lúc còn kiểm phiên (SSR, chưa hydrate, đang gọi /auth/me) chưa biết là khách hay đã đăng
  // nhập. Trước đây nhánh khách hiện "Đăng nhập · Đăng ký" 1,5–4s với người đã đăng nhập, nên vùng
  // tài khoản hiện skeleton cho tới khi bootstrap kết luận.
  const isSessionPending = sessionStatus === "checking";
  const logoutMutation = useLogout();

  const { data: unreadData } = useUnreadCount();

  // Initialize WebSocket connection for real-time notifications
  useNotificationSocket();

  const { data: coinWallet } = useCoinWallet();
  const coinBalance = isAuthenticated ? (coinWallet?.balance ?? 0) : 0;

  const unreadCount = isAuthenticated ? (unreadData?.unread_count ?? 0) : 0;
  const normalizedRole = normalizeRole(activeRole);
  const isStudent = normalizedRole === "STUDENT";
  const homeHref = isAuthenticated ? getRoleHomeRoute(normalizedRole) : "/";

  const isParent = normalizedRole === "PARENT";

  // Phụ huynh không học: /coins và /my-courses chỉ dành cho học viên (ROLE_SCOPED_ROUTES) nên link
  // tới đó sẽ bị chuyển hướng. Nút chính của phụ huynh trỏ về /home — nơi đang hiển thị tổng quan
  // các con (ParentHomeOverview); chưa có route danh sách con riêng nên không bịa thêm.
  // Giảng viên cũng không học: "Khoá học của tôi" kiểu học viên vô nghĩa, dẫn về khu giảng dạy (B-11).
  const primaryNav = isParent
    ? { label: "Con của tôi", href: "/home" }
    : normalizedRole === "TEACHER"
      ? { label: "Khoá học giảng dạy", href: "/teacher/courses" }
      : { label: "Khoá học của tôi", href: "/my-courses" };

  const userMenuItems = useHeaderUserMenuItems();

  // Ba khung (thông báo, menu tài khoản, menu di động) không mở cùng lúc: mở khung nào thì đóng hai khung còn lại.
  // Esc và click ngoài do Popover tự xử lý.
  const onNotificationOpenChange = (open: boolean) => {
    if (open) {
      setIsDropdownOpen(false);
      setIsMobileMenuOpen(false);
    }
    setIsNotificationOpen(open);
  };
  const onAccountOpenChange = (open: boolean) => {
    if (open) {
      setIsNotificationOpen(false);
      setIsMobileMenuOpen(false);
    }
    setIsDropdownOpen(open);
  };
  const onMobileMenuOpenChange = (open: boolean) => {
    if (open) {
      setIsDropdownOpen(false);
      setIsNotificationOpen(false);
    }
    setIsMobileMenuOpen(open);
  };

  const openLogin = () => {
    setIsMobileMenuOpen(false);
    setAuthModal({ isOpen: true, mode: "login" });
  };
  const openRegister = () => {
    setIsMobileMenuOpen(false);
    setAuthModal({ isOpen: true, mode: "register" });
  };
  const closeAuthModal = () => setAuthModal({ isOpen: false, mode: "login" });

  return (
    <>
      <header className="fixed top-0 left-0 right-0 h-16 bg-background/90 border-b border-border backdrop-blur-md z-50 px-4 lg:px-8">
        {/* 3 cột: logo trái — pill search căn giữa — hành động phải; hàng thẳng, cao đều (h-16). */}
        {/* Q6-PG-03: dưới lg cột logo/hành động theo nội dung (auto), pill search lấp phần giữa. Với 1fr hai bên, cột
            phải (Đăng nhập + Đăng ký, hoặc chuông + vai + avatar) đòi hết chỗ ở 768–900px nên cột logo co về 0 và pill
            che mất logo. Từ lg mới đủ rộng để giữ pill căn giữa đối xứng. */}
        <div className="h-full grid grid-cols-[auto_minmax(0,1fr)_auto] lg:grid-cols-[1fr_minmax(0,600px)_1fr] items-center gap-4">
          <div className="flex items-center">
            <Link href={homeHref} className="flex items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <ForteXLogoIcon size={32} className="text-foreground" />
              <span className="font-heading text-xl font-bold text-foreground tracking-tight">{siteConfig.name}</span>
            </Link>
          </div>

          <div className="flex justify-center w-full min-w-0">
            <GlobalSearch
              className="w-full max-w-[600px]"
              leadingSlot={<CategoryMenu />}
            />
          </div>

          <div className="flex items-center justify-end gap-3 lg:gap-4">
          {/* Chuỗi ngày học (B5): chỉ vai đang dùng là học sinh, con số nhỏ cạnh xu. */}
          {isAuthenticated && isStudent && <LearningStreakChip />}

          {/* Coin balance */}
          {isAuthenticated && canUseCoinWallet(activeRole) && (
            <Button
              asChild
              variant="ghost"
              className="hidden h-auto gap-1.5 rounded-full bg-amber-50 px-2.5 py-1.5 hover:bg-amber-100 dark:bg-amber-900/30 dark:hover:bg-amber-900/50 md:flex"
            >
              <Link href="/coins">
                <Coins className="h-4 w-4 text-amber-500" />
                <span className="text-xs font-bold text-amber-700 dark:text-amber-300">{coinBalance.toLocaleString("vi-VN")}</span>
              </Link>
            </Button>
          )}

          {/* Cart - only show for students */}
          {isAuthenticated && isStudent && (
            <div className="hidden md:block">
              <CartDropdown />
            </div>
          )}

          {/* Giảng viên mở phòng học ngay từ bất kỳ trang nào (hộp thoại tự chọn lớp). */}
          {isAuthenticated && normalizedRole === "TEACHER" && (
            <StartClassNowButton compact size="sm" className="gap-1.5" />
          )}

          {/* Khách không có hộp thư: chuông chỉ cho người đã đăng nhập (G-07, QA3 261104). */}
          <HeaderNotificationBell open={isNotificationOpen} onOpenChange={onNotificationOpenChange} />

          <div className="hidden sm:flex items-center gap-2">
            {isAuthenticated ? (
              <>
                <Button asChild variant="outline" className="font-medium text-sm">
                  <Link href={primaryNav.href}>{primaryNav.label}</Link>
                </Button>

                <Popover open={isDropdownOpen} onOpenChange={onAccountOpenChange}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-auto gap-2 rounded-full p-1 hover:bg-muted"
                      aria-label={`Menu tài khoản của ${user?.name || "bạn"}`}
                    >
                      <Avatar fallback={user?.name || "TK"} size="sm" />
                    </Button>
                  </PopoverTrigger>

                  <PopoverContent
                    align="end"
                    sideOffset={8}
                    collisionPadding={8}
                    aria-label="Menu tài khoản"
                    className="w-72 rounded-2xl p-0 py-2"
                  >
                    <HeaderAccountPanel onClose={() => setIsDropdownOpen(false)} />
                  </PopoverContent>
                </Popover>
              </>
            ) : isSessionPending ? (
              <div role="status" aria-label="Đang kiểm tra đăng nhập" className="flex items-center gap-2">
                <Skeleton className="h-10 w-32" />
                <Skeleton variant="circular" className="h-8 w-8" />
              </div>
            ) : (
              <>
                <Button variant="ghost" className="text-foreground hover:text-foreground font-medium" onClick={openLogin}>
                  Đăng nhập
                </Button>
                <Button className="font-medium" onClick={openRegister}>
                  Đăng ký
                </Button>
              </>
            )}
          </div>

          <div className="sm:hidden">
          <Popover open={isMobileMenuOpen} onOpenChange={onMobileMenuOpenChange}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 text-muted-foreground hover:bg-muted"
                aria-label={isMobileMenuOpen ? "Đóng menu" : "Mở menu"}
              >
                {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </Button>
            </PopoverTrigger>

            <PopoverContent
              align="end"
              sideOffset={8}
              collisionPadding={8}
              aria-label="Menu"
              className="w-64 rounded-2xl p-0 py-2"
            >
              <>
                {isAuthenticated ? (
                  <>
                    <div className="px-3 pt-3">
                      <Button asChild variant="outline" className="w-full justify-start font-medium">
                        <Link href={primaryNav.href} onClick={() => setIsMobileMenuOpen(false)}>
                          {primaryNav.label}
                        </Link>
                      </Button>
                    </div>

                    <div className="px-4 py-3 border-b">
                      <p className="font-semibold text-foreground">{user?.name || "Tài khoản"}</p>
                      <p className="text-sm text-muted-foreground">{user?.email || ""}</p>
                    </div>

                    <div className="py-2">
                      <HeaderQuickLinks
                        isStudent={isStudent}
                        unreadCount={unreadCount}
                        onNavigate={() => setIsMobileMenuOpen(false)}
                      />
                      {userMenuItems.map((item) => {
                        const Icon = item.icon;
                        return (
                          <Link
                            key={`mobile-${item.href}`}
                            href={item.href}
                            className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted transition-colors"
                            onClick={() => setIsMobileMenuOpen(false)}
                          >
                            <Icon className="w-5 h-5 text-muted-foreground" />
                            <span className="text-sm text-foreground">{item.label}</span>
                          </Link>
                        );
                      })}
                    </div>

                    <div className="border-t pt-2">
                      <Button
                        type="button"
                        variant="destructiveGhost"
                        className="h-auto w-full justify-start gap-3 rounded-none px-4 py-2.5 font-normal active:scale-100 disabled:opacity-60"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          logoutMutation.mutate();
                        }}
                        disabled={logoutMutation.isPending}
                      >
                        <LogOut className="w-5 h-5" />
                        <span className="text-sm">Đăng xuất</span>
                      </Button>
                    </div>
                  </>
                ) : isSessionPending ? (
                  <p role="status" className="px-4 py-3 text-sm text-muted-foreground">
                    Đang kiểm tra đăng nhập…
                  </p>
                ) : (
                  <div className="px-3 py-2 flex flex-col gap-2">
                    <Button variant="ghost" className="justify-start" onClick={openLogin}>
                      Đăng nhập
                    </Button>
                    <Button onClick={openRegister}>
                      Đăng ký
                    </Button>
                  </div>
                )}
              </>
            </PopoverContent>
          </Popover>
          </div>
          </div>
        </div>
      </header>
      <AuthModal isOpen={authModal.isOpen} onClose={closeAuthModal} initialMode={authModal.mode} />
    </>
  );
}
