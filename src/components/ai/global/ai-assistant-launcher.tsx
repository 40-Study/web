"use client";

import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Sparkles } from "lucide-react";
import { detectPlatform, modifierLabel } from "@/lib/keyboard-shortcut-label";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth.store";
import { derivePageContext } from "./ai-page-context";

// Ngăn trợ lý kéo theo markdown/KaTeX của khung chat: chỉ tải khi người dùng mở lần đầu.
const AiAssistantDrawer = lazy(() => import("./ai-assistant-drawer"));

/** Màn hình không hiện nút trợ lý dù đã đăng nhập. */
const HIDDEN_PATTERNS: RegExp[] = [
  // Luồng đăng nhập/đăng ký (phiên có thể đang dở: chọn vai trò, chọn tổ chức).
  /^\/(login|register|otp|forgot-password|reset-password|accept-invitation)(\/|$)/,
  // Trang chat AI toàn màn hình đã là trợ lý.
  /^\/ai-chat(\/|$)/,
  // Đang làm bài thi / bài kiểm tra: không đưa trợ lý AI vào màn hình làm bài.
  /^\/contests\/[^/]+\/play(\/|$)/,
  /^\/quizzes\/[^/]+(\/|$)/,
];

export function isAssistantHiddenOn(pathname: string | null | undefined): boolean {
  const path = pathname || "/";
  return HIDDEN_PATTERNS.some((pattern) => pattern.test(path));
}

/** Tiêu đề trang hiện tại, cập nhật khi Next đổi thẻ <title> sau điều hướng phía client. */
function useDocumentTitle(pathname: string | null): string | null {
  const [title, setTitle] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setTitle(document.title || null);
    read();
    if (typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(read);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [pathname]);
  return title;
}

/**
 * Nút nổi mở trợ lý AI, gắn một lần ở gốc ứng dụng nên có trên mọi màn hình của mọi vai trò đã đăng nhập (học viên,
 * phụ huynh, giáo viên, quản trị, tổ chức, trình phát bài học, phòng học trực tuyến). Phím tắt Ctrl/⌘ + J.
 * Chưa đăng nhập thì không dựng gì.
 */
export function AiAssistantLauncher() {
  const pathname = usePathname();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const userId = useAuthStore((s) => s.user?.id);
  const role = useAuthStore((s) => s.activeRole);
  const [open, setOpen] = useState(false);
  /** Đã mở ít nhất một lần: giữ ngăn trợ lý trong cây để luồng trả lời không bị huỷ khi đóng. */
  const [mounted, setMounted] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const title = useDocumentTitle(pathname);

  const visible = hasHydrated && isAuthenticated && !!userId && !isAssistantHiddenOn(pathname);

  const close = useCallback(() => {
    setOpen(false);
    buttonRef.current?.focus();
  }, []);

  const toggle = useCallback(() => {
    if (open) {
      close();
      return;
    }
    setMounted(true);
    setOpen(true);
  }, [open, close]);

  // Sang trang khác (vd. bấm thẻ "Mở khoá học") thì đóng ngăn để thấy trang mới; đăng xuất thì gỡ hẳn.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!visible) {
      setOpen(false);
      setMounted(false);
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "KeyJ" || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      // Bắt ở pha capture và chặn lan tiếp: trình phát video cũng nghe phím J (tua lùi) mà không xét Ctrl/⌘.
      e.preventDefault();
      e.stopPropagation();
      toggle();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [visible, toggle]);

  if (!visible) return null;

  const inLiveRoom = /^\/rooms\//.test(pathname || "");
  const shortcut = `${modifierLabel(detectPlatform())}+J`;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label="Mở trợ lý AI"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-keyshortcuts="Control+J Meta+J"
        title={`Trợ lý AI (${shortcut})`}
        className={cn(
          "fixed z-40 flex items-center justify-center rounded-full bg-blue-600 text-white shadow-raised transition-transform hover:scale-105 hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:scale-100 print:hidden",
          inLiveRoom
            ? // Phòng học trực tuyến: thanh điều khiển ở đáy và cột công cụ bên phải, nên nút nằm mép trái giữa màn hình.
              "left-3 top-1/2 h-10 w-10 -translate-y-1/2"
            : // Điện thoại: nằm trên thanh điều hướng đáy. Máy tính: góc dưới phải.
              "bottom-[calc(6.5rem+env(safe-area-inset-bottom))] right-4 h-12 w-12 lg:bottom-6 lg:right-6"
        )}
      >
        <Sparkles className={inLiveRoom ? "h-4 w-4" : "h-5 w-5"} aria-hidden="true" />
      </button>

      {mounted && (
        <Suspense fallback={null}>
          {/* key theo người dùng: đổi tài khoản thì dựng lại, luồng trả lời của người trước bị huỷ chứ không ghi sang người sau. */}
          <AiAssistantDrawer
            key={userId}
            open={open}
            onClose={close}
            page={derivePageContext(pathname, role)}
            pageTitle={title}
          />
        </Suspense>
      )}
    </>
  );
}
