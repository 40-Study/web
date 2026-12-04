import { useEffect, useRef } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Bảng vẽ phòng live: tiếng Việt, ẩn menu Mở file, ảnh chèn đồng bộ qua URL (không base64), thả file không phải ảnh bị báo rõ.
const state = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), upload: vi.fn(),
  elements: [] as readonly unknown[],
  files: {} as Record<string, unknown>,
  added: [] as unknown[],
  props: null as null | Record<string, unknown>,
  childDrop: vi.fn(),
  change: null as null | ((elements: readonly unknown[], appState: object, files?: Record<string, unknown>) => void),
}));
vi.mock("@/lib/meet/api", () => ({
  api: { get: state.get, post: state.post, upload: state.upload },
  MeetApiError: class extends Error {},
}));
const editor = {
  getSceneElements: () => state.elements,
  updateScene: ({ elements }: { elements: readonly unknown[] }) => {
    state.elements = elements;
    state.change?.(elements, {}, state.files);
  },
  addFiles: (list: { id: string }[]) => {
    state.added.push(...list);
    for (const f of list) state.files[f.id] = f;
    state.change?.(state.elements, {}, state.files);
  },
};
vi.mock("next/dynamic", () => ({ default: () => function MockDrawing(props: {
  excalidrawAPI: (api: typeof editor) => void;
  onChange: (elements: readonly unknown[], appState: object, files?: Record<string, unknown>) => void;
}) {
  const mount = useRef(props.excalidrawAPI);
  state.change = props.onChange;
  state.props = props as unknown as Record<string, unknown>;
  useEffect(() => { mount.current(editor); state.change?.([], {}, {}); }, []);
  return <div data-testid="canvas" onDrop={state.childDrop}>
    <button onClick={() => {
      state.files = { f1: { id: "f1", mimeType: "image/png", dataURL: "data:image/png;base64,AAAA", created: 1 } };
      state.elements = [{ id: "pic", type: "image", fileId: "f1", version: 1 }];
      state.change?.(state.elements, {}, state.files);
    }}>Chèn ảnh</button>
  </div>;
} }));
import WhiteboardTab from "./WhiteboardTab";

const URL_ANH = "https://cdn.example/images/whiteboard/f1.png";
async function settle() { await act(async () => { await vi.advanceTimersByTimeAsync(400); }); }

describe("bảng vẽ: ngôn ngữ, menu file, ảnh", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    state.elements = []; state.files = {}; state.added = []; state.change = null; state.props = null;
    state.get.mockReset().mockResolvedValue({ data: { elements: [] } });
    state.post.mockReset().mockResolvedValue({});
    state.upload.mockReset().mockResolvedValue({ data: { url: URL_ANH } });
    state.childDrop.mockReset();
    // data: -> blob thật; URL http không tải được (CORS) -> bên nhận dùng thẳng URL.
    vi.stubGlobal("fetch", vi.fn(async (input: string) => {
      if (input.startsWith("data:")) return { ok: true, blob: async () => new Blob(["x"], { type: "image/png" }) };
      throw new TypeError("network");
    }));
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("hiện tiếng Việt và ẩn Mở/Lưu file .excalidraw", async () => {
    render(<WhiteboardTab sessionId="room-1" isHost onClose={() => {}} />); await settle();
    expect(state.props?.langCode).toBe("vi-VN");
    expect(state.props?.UIOptions).toMatchObject({ canvasActions: { loadScene: false, saveToActiveFile: false } });
  });

  it("ảnh chèn được tải lên rồi gửi URL qua LiveKit và lưu vào snapshot, không gửi base64", async () => {
    const onBroadcast = vi.fn();
    render(<WhiteboardTab sessionId="room-1" isHost onClose={() => {}} onBroadcast={onBroadcast} currentUserId="host" />); await settle();
    fireEvent.click(screen.getByRole("button", { name: "Chèn ảnh" })); await settle();

    expect(state.upload).toHaveBeenCalledTimes(1);
    expect(state.upload.mock.calls[0][0]).toBe("/upload");
    const files = { f1: { id: "f1", mimeType: "image/png", dataURL: URL_ANH, created: 1 } };
    expect(state.post).toHaveBeenLastCalledWith("/whiteboard/room-1/snapshot", { elements: state.elements, files });
    const sent = onBroadcast.mock.calls.map(([e]) => e).filter((e) => e.type === "whiteboard_event");
    expect(JSON.parse(sent.at(-1).payload)).toEqual({ elements: state.elements, files });
    for (const e of sent) expect(e.payload).not.toContain("base64");
  });

  it("ảnh từ máy khác và từ snapshot được thêm vào bảng, không bị tải lên lại", async () => {
    state.get.mockResolvedValue({ data: {
      elements: [{ id: "old", type: "image", fileId: "s1", version: 1 }],
      files: { s1: { id: "s1", mimeType: "image/jpeg", dataURL: "https://cdn.example/s1.jpg" }, bad: { id: "bad", mimeType: "image/png", dataURL: "javascript:alert(1)" } },
    } });
    const view = render(<WhiteboardTab sessionId="room-1" isHost onClose={() => {}} currentUserId="host" />); await settle();
    expect(state.added).toMatchObject([{ id: "s1", dataURL: "https://cdn.example/s1.jpg" }]);

    const payload = JSON.stringify({
      elements: [{ id: "pic2", type: "image", fileId: "r1", version: 1 }],
      files: { r1: { id: "r1", mimeType: "image/png", dataURL: "https://cdn.example/r1.png" } },
    });
    view.rerender(<WhiteboardTab sessionId="room-1" isHost onClose={() => {}} currentUserId="host"
      remoteWhiteboardEvent={{ type: "whiteboard_event", action: "update", senderId: "other", payload }} />);
    await settle();
    expect(state.added).toMatchObject([{ id: "s1" }, { id: "r1", dataURL: "https://cdn.example/r1.png" }]);
    expect(state.upload).not.toHaveBeenCalled();
    expect(state.post).not.toHaveBeenCalled();
  });

  it("thả file không phải ảnh thì báo rõ và không để bảng vẽ mở file", async () => {
    render(<WhiteboardTab sessionId="room-1" isHost onClose={() => {}} />); await settle();
    const docx = new File(["x"], "bai.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
    fireEvent.drop(screen.getByTestId("canvas"), { dataTransfer: { files: [docx] } });
    expect(screen.getByRole("status").textContent).toContain("Chỉ hỗ trợ chèn ảnh");
    expect(state.childDrop).not.toHaveBeenCalled();

    const png = new File(["x"], "anh.png", { type: "image/png" });
    fireEvent.drop(screen.getByTestId("canvas"), { dataTransfer: { files: [png] } });
    expect(state.childDrop).toHaveBeenCalledTimes(1);
  });

  it("tải ảnh lên lỗi thì báo cho người chèn", async () => {
    state.upload.mockRejectedValue(new Error("file type not allowed"));
    render(<WhiteboardTab sessionId="room-1" isHost onClose={() => {}} />); await settle();
    fireEvent.click(screen.getByRole("button", { name: "Chèn ảnh" })); await settle();
    expect(state.upload).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status").textContent).toContain("Không tải được ảnh lên");
  });
});
