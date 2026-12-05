"use client";

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/lib/meet/use-is-mobile";
import { RoomParticipantList } from "./room-participant-list";
import type { SideTab } from "./room-tool-items";

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface RoomSidePanelProps {
  sideTab: SideTab | null;
  onClose: () => void;
  hostId?: string;
  sessionId?: string;
  canModerate?: boolean;
  /** Nội dung của tab đang mở (chat, hỏi AI). Gỡ khỏi cây khi đổi tab, như trước. */
  sideContent?: ReactNode;
  /**
   * Trợ giảng AI của giáo viên: LUÔN giữ mount (chỉ ẩn) để micro chép lời và bộ hẹn 3 phút tạo câu hỏi không bị dừng
   * khi giáo viên chuyển sang chat/người tham gia hoặc đóng ngăn bên.
   */
  assistantPanel?: ReactNode;
}

/**
 * Trên mobile ngăn bên phủ kín vùng video + thanh công cụ nên hành xử như hộp thoại: chuyển focus vào trong, Esc để
 * đóng, phần bị che được đặt `inert` (không tab tới được), đóng thì trả focus về chỗ cũ.
 */
function useMobileDrawerFocus(open: boolean, isMobile: boolean, ref: React.RefObject<HTMLElement>) {
  useEffect(() => {
    const aside = ref.current;
    if (!open || !isMobile || !aside) return;
    const previous = document.activeElement as HTMLElement | null;
    const body = aside.closest(".rl-body");
    const covered = body ? Array.from(body.querySelectorAll<HTMLElement>(":scope > .rl-stage, :scope > .rl-rail")) : [];
    covered.forEach((el) => el.setAttribute("inert", ""));
    const first = Array.from(aside.querySelectorAll<HTMLElement>(FOCUSABLE)).find((el) => !el.closest("[hidden]"));
    (first ?? aside).focus();
    return () => {
      covered.forEach((el) => el.removeAttribute("inert"));
      if (previous && previous.isConnected) previous.focus();
    };
  }, [open, isMobile, ref]);
}

export function RoomSidePanel({ sideTab, onClose, hostId, sessionId, canModerate, sideContent, assistantPanel }: RoomSidePanelProps) {
  const isMobile = useIsMobile();
  const ref = useRef<HTMLElement>(null);
  const open = sideTab !== null;
  useMobileDrawerFocus(open, isMobile, ref);

  if (!open && !assistantPanel) return null;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && open) {
      e.stopPropagation();
      onClose();
    }
  };

  return (
    // ui-primitives-ignore: khung ngăn bên dùng chung desktop/mobile, trợ lý AI bên trong phải giữ nguyên trạng thái nên không bọc bằng Sheet (sẽ remount); focus và Esc tự xử lý
    <aside
      ref={ref}
      className="rl-side"
      hidden={!open}
      aria-label="Ngăn bên"
      role={isMobile && open ? "dialog" : undefined}
      aria-modal={isMobile && open ? true : undefined}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      data-testid="side-panel"
      data-tab={sideTab ?? undefined}
    >
      {sideTab === "participants" && <RoomParticipantList onClose={onClose} hostId={hostId} sessionId={sessionId} canModerate={canModerate} />}
      {sideTab !== "participants" && sideTab !== "assistant" && sideContent && (
        <div className="rl-side__content">{sideContent}</div>
      )}
      {assistantPanel && (
        <div className="rl-side__content" hidden={sideTab !== "assistant"} data-testid="assistant-panel">
          <div className="rl-side__head">
            <span>Trợ giảng AI</span>
            <Button type="button" variant="ghost" size="icon" className="rl-icon-btn" onClick={onClose} aria-label="Đóng trợ giảng" title="Đóng trợ giảng">
              <X size={18} aria-hidden="true" />
            </Button>
          </div>
          {assistantPanel}
        </div>
      )}
    </aside>
  );
}
