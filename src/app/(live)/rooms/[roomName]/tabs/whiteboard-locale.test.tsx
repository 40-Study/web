import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// Ghi lại props truyền vào Excalidraw (next/dynamic được thay bằng component ghi props).
const captured = vi.hoisted(() => ({ props: [] as Array<Record<string, unknown>> }));
vi.mock("next/dynamic", () => ({
  default: () => function CaptureExcalidraw(props: Record<string, unknown>) {
    captured.props.push(props);
    return null;
  },
}));
vi.mock("@/lib/meet/api", () => ({ api: { get: vi.fn().mockResolvedValue({ data: { elements: [] } }), post: vi.fn(), upload: vi.fn() }, MeetApiError: class extends Error {} }));

import WhiteboardTab from "./WhiteboardTab";
import MiniExcalidraw from "./MiniExcalidraw";

describe("bảng vẽ dùng giao diện tiếng Việt", () => {
  it("bảng vẽ chính truyền langCode vi-VN cho Excalidraw", () => {
    captured.props = [];
    render(<WhiteboardTab sessionId="room-1" isHost onClose={() => {}} />);
    expect(captured.props.at(-1)?.langCode).toBe("vi-VN");
  });

  it("bảng vẽ nhỏ của học sinh truyền langCode vi-VN cho Excalidraw", () => {
    captured.props = [];
    render(<MiniExcalidraw elements={[]} onChange={() => {}} />);
    expect(captured.props.at(-1)?.langCode).toBe("vi-VN");
  });
});
