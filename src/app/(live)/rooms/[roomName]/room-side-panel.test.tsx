import { fireEvent, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SideTab } from "./room-tool-items";

const env = vi.hoisted(() => ({ mobile: false, mounts: 0, unmounts: 0 }));
vi.mock("@/lib/meet/use-is-mobile", () => ({ useIsMobile: () => env.mobile }));
vi.mock("./room-participant-list", () => ({
  RoomParticipantList: ({ onClose }: { onClose: () => void }) => (
    <button type="button" onClick={onClose}>
      Đóng danh sách
    </button>
  ),
}));

import { RoomSidePanel } from "./room-side-panel";

/** Đứng thay StudyTeacherPanel: đếm mount/unmount (unmount thật sẽ tắt micro chép lời). */
function FakeAssistant() {
  useEffect(() => {
    env.mounts += 1;
    return () => {
      env.unmounts += 1;
    };
  }, []);
  return <button type="button">Bật mic cho chép lời AI</button>;
}

function Room({ tab, onClose = () => {} }: { tab: SideTab | null; onClose?: () => void }) {
  return (
    <div className="rl-body">
      <div className="rl-stage" data-testid="stage">
        <button type="button">video</button>
      </div>
      <RoomSidePanel
        sideTab={tab}
        onClose={onClose}
        sideContent={tab === "chat" ? <div>Khung chat</div> : null}
        assistantPanel={<FakeAssistant />}
      />
      <nav className="rl-rail" data-testid="rail">
        <button type="button">Chat</button>
      </nav>
    </div>
  );
}

beforeEach(() => {
  env.mobile = false;
  env.mounts = 0;
  env.unmounts = 0;
});

describe("RoomSidePanel: trợ giảng AI giữ mount", () => {
  it("chuyển tab trợ giảng → chat → đóng → người tham gia → trợ giảng: trợ giảng không bao giờ bị gỡ", () => {
    const { rerender } = render(<Room tab="assistant" />);
    expect(screen.getByTestId("assistant-panel").hidden).toBe(false);

    rerender(<Room tab="chat" />);
    expect(screen.getByText("Khung chat")).toBeTruthy();
    expect(screen.getByTestId("assistant-panel").hidden).toBe(true);

    rerender(<Room tab={null} />);
    expect(screen.getByTestId("side-panel").hidden).toBe(true);

    rerender(<Room tab="participants" />);
    rerender(<Room tab="assistant" />);
    expect(screen.getByTestId("assistant-panel").hidden).toBe(false);

    expect(env.mounts).toBe(1);
    expect(env.unmounts).toBe(0);
  });

  it("tab trợ giảng có nút đóng", () => {
    const onClose = vi.fn();
    render(<Room tab="assistant" onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Đóng trợ giảng" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("desktop: không phải hộp thoại, không khoá phần còn lại", () => {
    render(<Room tab="chat" />);
    expect(screen.getByTestId("side-panel").getAttribute("role")).toBeNull();
    expect(screen.getByTestId("stage").hasAttribute("inert")).toBe(false);
  });
});

describe("RoomSidePanel: ngăn kéo trên mobile", () => {
  it("mở: là hộp thoại, focus vào trong, vùng video và thanh công cụ bị inert; Esc đóng", () => {
    env.mobile = true;
    const onClose = vi.fn();
    const { rerender } = render(<Room tab="assistant" onClose={onClose} />);
    const panel = screen.getByTestId("side-panel");
    expect(panel.getAttribute("role")).toBe("dialog");
    expect(panel.getAttribute("aria-modal")).toBe("true");
    expect(panel.contains(document.activeElement)).toBe(true);
    expect(screen.getByTestId("stage").hasAttribute("inert")).toBe(true);
    expect(screen.getByTestId("rail").hasAttribute("inert")).toBe(true);

    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(<Room tab={null} onClose={onClose} />);
    expect(screen.getByTestId("stage").hasAttribute("inert")).toBe(false);
    expect(screen.getByTestId("rail").hasAttribute("inert")).toBe(false);
  });
});
