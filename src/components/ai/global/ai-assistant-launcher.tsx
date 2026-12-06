"use client";

import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Sparkles } from "lucide-react";
import { detectPlatform, modifierLabel, type ShortcutPlatform } from "@/lib/keyboard-shortcut-label";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth.store";
import { clearAllAiChats } from "../chat-storage";
import { useAiAssistantSuppressed } from "./ai-assistant-suppression";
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

/** Vùng soạn mã / soạn văn bản giàu định dạng có phím tắt riêng: không cướp tổ hợp phím khi focus ở trong đó. */
const EDITOR_SELECTOR = ".monaco-editor, .cm-editor, [contenteditable]:not([contenteditable='false'])";

/**
 * Phím tắt mở trợ lý: ⌘J trên macOS (Ctrl+J ở đó là "xuống dòng" trong ô nhập và của terminal), Ctrl+J ở hệ khác.
 * Bỏ qua khi đang gõ trong trình soạn mã / soạn thảo.
 */
export function isAssistantShortcut(
  e: Pick<KeyboardEvent, "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "target">,
  platform: ShortcutPlatform
): boolean {
  if (e.code !== "KeyJ" || e.altKey || e.shiftKey) return false;
  const modifierOk = platform === "mac" ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  if (!modifierOk) return false;
  const target = e.target instanceof Element ? e.target : null;
  return !target?.closest(EDITOR_SELECTOR);
}

/** Tiêu đề trang hiện tại, cập nhật khi Next đổi thẻ <title> sau điều hướng phía client. Chỉ theo dõi khi `enabled`. */
function useDocumentTitle(pathname: string | null, enabled: boolean): string | null {
  const [title, setTitle] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const read = () => setTitle(document.title || null);
    read();
    if (typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(read);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [pathname, enabled]);
  return title;
}

/**
 * Nút nổi mở trợ lý AI, gắn một lần ở gốc ứng dụng nên có trên mọi màn hình của mọi vai trò đã đăng nhập (học viên,
 * phụ huynh, giáo viên, quản trị, tổ chức, trình phát bài học, phòng học trực tuyến). Phím tắt ⌘J (macOS) / Ctrl+J.
 * Chưa đăng nhập thì không dựng gì; đang làm bài có chấm điểm thì ẩn nút, tắt phím tắt và đóng ngăn đang mở.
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
  const wasOpen = useRef(false);
  const title = useDocumentTitle(pathname, mounted);
  const suppressed = useAiAssistantSuppressed();

  const visible = hasHydrated && isAuthenticated && !!userId && !isAssistantHiddenOn(pathname);
  /** Có thể mở ngay lúc này: đang hiện và không có bài chấm điểm nào đang làm. */
  const available = visible && !suppressed;

  const close = useCallback(() => setOpen(false), []);

  const toggle = useCallback(() => {
    setMounted(true);
    setOpen((prev) => !prev);
  }, []);

  // Trả focus về nút mở sau khi ngăn đóng. Làm trong effect (chạy sau khi ngăn đã gỡ `inert` khỏi trang nền).
  useEffect(() => {
    if (wasOpen.current && !open) buttonRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  // Bắt đầu làm bài có chấm điểm khi ngăn đang mở: đóng lại (vẫn giữ trong cây để câu trả lời đang chạy không mất).
  useEffect(() => {
    if (suppressed) setOpen(false);
  }, [suppressed]);

  // Không còn ai đăng nhập (đăng xuất, mất phiên, phiên hết hạn lúc mở lại trang): xoá mọi cuộc trò chuyện AI đã lưu.
  useEffect(() => {
    if (hasHydrated && !userId) clearAllAiChats();
  }, [hasHydrated, userId]);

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
    if (!available) return;
    const platform = detectPlatform();
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isAssistantShortcut(e, platform)) return;
      // Bắt ở pha capture và chặn lan tiếp: trình phát video cũng nghe phím J (tua lùi) mà không xét Ctrl/⌘.
      e.preventDefault();
      e.stopPropagation();
      toggle();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [available, toggle]);

  if (!visible) return null;

  const inLiveRoom = /^\/rooms\//.test(pathname || "");
  const platform = detectPlatform();
  const shortcut = `${modifierLabel(platform)}+J`;

  return (
    <>
      {!suppressed && (
      // ui-primitives-ignore: aria-haspopup="dialog" trên nút mở hộp thoại, đúng ngữ nghĩa (không phải menu tự dựng)
      <Button
        ref={buttonRef}
        type="button"
        size="icon"
        onClick={toggle}
        aria-label="Mở trợ lý AI"
        aria-haspopup="dialog"
        data-ai-launcher={inLiveRoom ? "live-room" : undefined}
        aria-expanded={open}
        aria-keyshortcuts={platform === "mac" ? "Meta+J" : "Control+J"}
        title={`Trợ lý AI (${shortcut})`}
        className={cn(
          "fixed z-40 rounded-full bg-blue-600 text-white shadow-raised transition-transform hover:scale-105 hover:bg-blue-700 motion-reduce:transition-none motion-reduce:hover:scale-100 print:hidden",
          inLiveRoom
            ? // Phòng học trực tuyến: nút gọn ở góc dưới trái. Máy tính: nằm trong dải thanh điều khiển (các nút của
              // thanh căn giữa nên mép trái trống). Điện thoại: thanh điều khiển cuộn ngang sát mép nên nút nằm ngay
              // phía trên thanh. Tránh mép trái giữa màn hình (thanh công cụ bảng trắng) và cột công cụ bên phải.
              "bottom-[4.5rem] left-3 h-10 w-10 md:bottom-2"
            : // Điện thoại: nằm trên thanh điều hướng đáy. Máy tính: góc dưới phải.
              "bottom-[calc(6.5rem+env(safe-area-inset-bottom))] right-4 h-12 w-12 lg:bottom-6 lg:right-6"
        )}
      >
        <Sparkles className={inLiveRoom ? "h-4 w-4" : "h-5 w-5"} aria-hidden="true" />
      </Button>
      )}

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
