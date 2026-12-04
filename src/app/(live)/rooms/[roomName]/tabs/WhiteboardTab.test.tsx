import { useEffect, useRef } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), upload: vi.fn(),
  addFiles: vi.fn(),
  uiOptions: undefined as unknown,
  elements: [] as readonly unknown[],
  change: null as null | ((elements: readonly unknown[], appState: object, files?: Record<string, unknown>) => void),
}));
vi.mock("@/lib/meet/api", () => ({ api: { get: state.get, post: state.post, upload: state.upload }, MeetApiError: class extends Error {} }));
const editor = {
  addFiles: (files: unknown[]) => state.addFiles(files),
  getSceneElements: () => state.elements,
  updateScene: ({ elements }: { elements: readonly unknown[] }) => {
    state.elements = elements;
    state.change?.(elements, {});
  },
};
vi.mock("next/dynamic", () => ({ default: () => function MockDrawing(props: {
  excalidrawAPI: (api: typeof editor) => void;
  onChange: (elements: readonly unknown[], appState: object, files?: Record<string, unknown>) => void;
  viewModeEnabled: boolean;
  UIOptions?: unknown;
}) {
  const mount = useRef(props.excalidrawAPI);
  state.change = props.onChange;
  state.uiOptions = props.UIOptions;
  useEffect(() => { mount.current(editor); state.change?.([], {}); }, []);
  return <button disabled={props.viewModeEnabled} onClick={() => {
    state.elements = [{ id: "stroke", version: 2 }];
    state.change?.(state.elements, {});
  }}>Vẽ thử</button>;
} }));
import WhiteboardTab from "./WhiteboardTab";
const props = { sessionId: "room-1", isHost: true, onClose: () => {} };
async function settle() { await act(async () => { await vi.advanceTimersByTimeAsync(400); }); }

describe("whiteboard saves only drawing changes", () => {
  beforeEach(() => {
    vi.useFakeTimers(); state.elements = []; state.change = null;
    state.get.mockReset().mockResolvedValue({ data: { elements: [{ id: "saved", version: 1 }] } });
    state.post.mockReset().mockResolvedValue({});
    state.upload.mockReset(); state.addFiles.mockReset(); state.uiOptions = undefined;
  });
  afterEach(() => vi.useRealTimers());
  it("loading the saved scene and changing viewport do not save an empty or duplicate snapshot", async () => {
    render(<WhiteboardTab {...props} />); await settle();
    expect(state.get).toHaveBeenCalledTimes(1);
    expect(state.elements).toEqual([{ id: "saved", version: 1 }]);
    act(() => state.change?.(state.elements, { zoom: { value: 2 } })); await settle();
    expect(state.post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Vẽ thử" })); await settle();
    expect(state.post).toHaveBeenCalledTimes(1);
    expect(state.post).toHaveBeenCalledWith("/whiteboard/room-1/snapshot", { elements: [{ id: "stroke", version: 2 }], files: {} });
  });
  it("closing the board cancels a pending save", async () => {
    const view = render(<WhiteboardTab {...props} />); await settle();
    fireEvent.click(screen.getByRole("button", { name: "Vẽ thử" }));
    view.unmount(); await settle();
    expect(state.post).not.toHaveBeenCalled();
  });
  it("remote scene updates are applied without posting an echo", async () => {
    const view = render(<WhiteboardTab {...props} />); await settle();
    view.rerender(<WhiteboardTab {...props} remoteWhiteboardEvent={{ type: "whiteboard_event", action: "update", senderId: "other", payload: JSON.stringify([{ id: "remote", version: 3 }]) }} />);
    await settle();
    expect(state.elements).toContainEqual({ id: "remote", version: 3 });
    expect(state.post).not.toHaveBeenCalled();
  });
});

describe("whiteboard images", () => {
  const png = "data:image/png;base64,AAAA";
  beforeEach(() => {
    vi.useFakeTimers(); state.elements = []; state.change = null;
    state.get.mockReset().mockResolvedValue({ data: { elements: [] } });
    state.post.mockReset().mockResolvedValue({});
    state.upload.mockReset(); state.addFiles.mockReset(); state.uiOptions = undefined;
    vi.stubGlobal("fetch", vi.fn(async () => ({ blob: async () => new Blob(["x"], { type: "image/png" }) })));
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("ẩn menu Mở/Lưu gốc của Excalidraw", async () => {
    render(<WhiteboardTab {...props} />); await settle();
    expect(state.uiOptions).toMatchObject({ canvasActions: { loadScene: false, saveToActiveFile: false } });
  });

  it("ảnh chèn được upload, gửi URL (không gửi base64) cho người khác và lưu vào snapshot", async () => {
    state.upload.mockResolvedValue({ data: { url: "https://cdn.test/whiteboard-img-a.png" } });
    const onBroadcast = vi.fn();
    render(<WhiteboardTab {...props} onBroadcast={onBroadcast} />); await settle();
    const elements = [{ id: "e1", type: "image", fileId: "img-a", version: 1 }];
    act(() => state.change?.(elements, {}, { "img-a": { id: "img-a", mimeType: "image/png", created: 1, dataURL: png } }));
    await settle();

    expect(state.upload).toHaveBeenCalledTimes(1);
    const sent = onBroadcast.mock.calls.map((c) => c[0]);
    const filesEvent = sent.find((e) => e.action === "files");
    expect(JSON.parse(filesEvent.payload).files["img-a"].dataURL).toBe("https://cdn.test/whiteboard-img-a.png");
    expect(sent.findIndex((e) => e.action === "files")).toBeLessThan(sent.findIndex((e) => e.action === "update"));
    const saved = state.post.mock.calls.at(-1)![1] as { files: Record<string, { dataURL: string }> };
    expect(saved.files["img-a"].dataURL).toBe("https://cdn.test/whiteboard-img-a.png");
    expect(JSON.stringify(sent)).not.toContain("base64");
  });

  it("upload lỗi: báo lỗi cho người dùng, không lưu base64", async () => {
    state.upload.mockRejectedValue(new Error("boom"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<WhiteboardTab {...props} />); await settle();
    act(() => state.change?.([{ id: "e2", type: "image", fileId: "img-b", version: 1 }], {}, { "img-b": { id: "img-b", dataURL: png } }));
    await settle();
    expect(screen.getByRole("status").textContent).toContain("Không tải được ảnh lên máy chủ");
    expect(JSON.stringify(state.post.mock.calls)).not.toContain("base64");
  });

  it("tải lại bảng: ảnh trong snapshot được thêm lại vào Excalidraw", async () => {
    state.get.mockResolvedValue({ data: { elements: [{ id: "e1", type: "image", fileId: "img-c" }], files: { "img-c": { id: "img-c", mimeType: "image/png", dataURL: "https://cdn.test/c.png" } } } });
    render(<WhiteboardTab {...props} />); await settle();
    await act(async () => { await vi.advanceTimersByTimeAsync(50); });
    expect(state.addFiles).toHaveBeenCalledTimes(1);
    expect(state.addFiles.mock.calls[0][0][0]).toMatchObject({ id: "img-c" });
    expect(state.addFiles.mock.calls[0][0][0].dataURL).toMatch(/^data:/);
  });

  it("nhận ảnh do người khác chèn: thêm file vào Excalidraw", async () => {
    const view = render(<WhiteboardTab {...props} />); await settle();
    view.rerender(<WhiteboardTab {...props} remoteWhiteboardEvent={{ type: "whiteboard_event", action: "files", senderId: "other", payload: JSON.stringify({ files: { "img-d": { id: "img-d", mimeType: "image/png", dataURL: "https://cdn.test/d.png" } } }) }} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(50); });
    expect(state.addFiles).toHaveBeenCalledTimes(1);
    expect(state.addFiles.mock.calls[0][0][0]).toMatchObject({ id: "img-d" });
  });

  it("thả file Word/PDF: bị chặn kèm thông báo chỉ hỗ trợ ảnh; thả ảnh thì không bị chặn", async () => {
    render(<WhiteboardTab {...props} />); await settle();
    const canvas = screen.getByRole("button", { name: "Vẽ thử" }).parentElement!;
    const drop = (type: string) => {
      const ev = new Event("drop", { bubbles: true, cancelable: true });
      Object.defineProperty(ev, "dataTransfer", { value: { files: [new File(["x"], "f", { type })] } });
      act(() => { canvas.dispatchEvent(ev); });
      return ev;
    };
    expect(drop("image/png").defaultPrevented).toBe(false);
    expect(screen.queryByRole("status")).toBeNull();
    expect(drop("application/vnd.openxmlformats-officedocument.wordprocessingml.document").defaultPrevented).toBe(true);
    expect(screen.getByRole("status").textContent).toContain("chỉ hỗ trợ chèn ảnh");
  });
});
