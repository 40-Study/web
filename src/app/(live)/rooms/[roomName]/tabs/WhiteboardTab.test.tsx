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
import { resetBoardImageStateForTests } from "./whiteboard-image-files";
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
    resetBoardImageStateForTests();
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

  const filesEvent = (files: Record<string, unknown>) => ({ type: "whiteboard_event", action: "files", senderId: "other", payload: JSON.stringify({ files }) });
  const fetchedUrls = () => (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[0]);

  it("nhận ảnh do người khác chèn trên origin upload đã biết: thêm file vào Excalidraw", async () => {
    state.get.mockResolvedValue({ data: { elements: [], files: { known: { id: "known", mimeType: "image/png", dataURL: "https://cdn.test/known.png" } } } });
    const view = render(<WhiteboardTab {...props} />); await settle();
    view.rerender(<WhiteboardTab {...props} remoteWhiteboardEvent={filesEvent({ "img-d": { id: "img-d", mimeType: "image/png", dataURL: "https://cdn.test/d.png" } })} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(50); });
    expect(state.addFiles.mock.calls.at(-1)![0][0]).toMatchObject({ id: "img-d" });
  });

  it("URL ảnh của người khác ngoài origin upload không bị tải; ảnh lấy lại từ snapshot đã lưu", async () => {
    state.get.mockResolvedValue({ data: { elements: [] } });
    const view = render(<WhiteboardTab {...props} />); await settle();
    // Snapshot sau đó có ảnh (người gửi đã lưu): origin cdn.test được biết từ snapshot do backend kiểm.
    state.get.mockResolvedValue({ data: { elements: [], files: { "img-e": { id: "img-e", mimeType: "image/png", dataURL: "https://cdn.test/e.png" } } } });
    view.rerender(<WhiteboardTab {...props} remoteWhiteboardEvent={filesEvent({
      "img-e": { id: "img-e", mimeType: "image/png", dataURL: "https://cdn.test/e.png" },
      evil: { id: "evil", mimeType: "image/png", dataURL: "https://evil.example/track.png" },
    })} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(fetchedUrls()).not.toContain("https://evil.example/track.png");
    expect(state.addFiles).toHaveBeenCalledTimes(1);
    expect(state.addFiles.mock.calls[0][0].map((f: { id: string }) => f.id)).toEqual(["img-e"]);
  });

  it("peer gửi data URL không phải ảnh hoặc blob: không được thêm vào bảng", async () => {
    const view = render(<WhiteboardTab {...props} />); await settle();
    view.rerender(<WhiteboardTab {...props} remoteWhiteboardEvent={filesEvent({
      html: { id: "html", dataURL: "data:text/html;base64,PHNjcmlwdD4=" },
      blob: { id: "blob", dataURL: "blob:https://x.test/abc" },
      js: { id: "js", dataURL: "javascript:alert(1)" },
    })} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(state.addFiles).not.toHaveBeenCalled();
    expect(state.post).not.toHaveBeenCalled();
  });

  it("ảnh trong snapshot không phải data:image bị bỏ", async () => {
    state.get.mockResolvedValue({ data: { elements: [], files: { x: { id: "x", dataURL: "data:text/html;base64,AAAA" } } } });
    render(<WhiteboardTab {...props} />); await settle();
    expect(state.addFiles).not.toHaveBeenCalled();
  });

  describe("upload chạy lâu", () => {
    const image = { id: "e1", type: "image", fileId: "img-r", version: 1 };
    const stroke = { id: "stroke", version: 1 };
    const fileMap = { "img-r": { id: "img-r", mimeType: "image/png", created: 1, dataURL: png } };
    let finishUpload: (url: string) => void;
    beforeEach(() => {
      state.upload.mockImplementation(() => new Promise((resolve) => { finishUpload = (url) => resolve({ data: { url } }); }));
    });

    it("onChange chồng nhau: upload một lần, chỉ lưu và gửi bản mới nhất", async () => {
      const onBroadcast = vi.fn();
      render(<WhiteboardTab {...props} onBroadcast={onBroadcast} />); await settle();
      act(() => state.change?.([image], {}, fileMap));
      await act(async () => { await vi.advanceTimersByTimeAsync(150); });
      act(() => state.change?.([image, stroke], {}, fileMap));
      await act(async () => { await vi.advanceTimersByTimeAsync(150); });
      expect(state.upload).toHaveBeenCalledTimes(1);
      await act(async () => { finishUpload("https://cdn.test/img-r.png"); await vi.advanceTimersByTimeAsync(50); });

      expect(state.post).toHaveBeenCalledTimes(1);
      const saved = state.post.mock.calls[0][1] as { elements: unknown[]; files: Record<string, unknown> };
      expect(saved.elements).toEqual([image, stroke]);
      expect(Object.keys(saved.files)).toEqual(["img-r"]);
      const sent = onBroadcast.mock.calls.map((c) => c[0]);
      expect(sent.filter((e) => e.action === "files")).toHaveLength(1);
      const updates = sent.filter((e) => e.action === "update");
      expect(updates).toHaveLength(1);
      expect(JSON.parse(updates[0].payload)).toEqual([image, stroke]);
    });

    it("đóng bảng giữa lúc upload: không broadcast, không lưu", async () => {
      const onBroadcast = vi.fn();
      const view = render(<WhiteboardTab {...props} onBroadcast={onBroadcast} />); await settle();
      act(() => state.change?.([image], {}, fileMap));
      await act(async () => { await vi.advanceTimersByTimeAsync(150); });
      view.unmount();
      await act(async () => { finishUpload("https://cdn.test/img-r.png"); await vi.advanceTimersByTimeAsync(50); });
      expect(state.post).not.toHaveBeenCalled();
      expect(onBroadcast).not.toHaveBeenCalled();
    });

    it("bảng bị khoá giữa lúc upload: học sinh không broadcast, không lưu", async () => {
      const onBroadcast = vi.fn();
      const student = { ...props, isHost: false, whiteboardPublished: true, onBroadcast };
      const view = render(<WhiteboardTab {...student} />); await settle();
      act(() => state.change?.([image], {}, fileMap));
      await act(async () => { await vi.advanceTimersByTimeAsync(150); });
      view.rerender(<WhiteboardTab {...student} whiteboardPublished={false} />);
      await act(async () => { finishUpload("https://cdn.test/img-r.png"); await vi.advanceTimersByTimeAsync(50); });
      expect(state.post).not.toHaveBeenCalled();
      expect(onBroadcast).not.toHaveBeenCalled();
    });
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

describe("khoá bảng có nhãn chữ dễ thấy", () => {
  beforeEach(() => {
    vi.useFakeTimers(); state.elements = []; state.change = null;
    state.get.mockReset().mockResolvedValue({ data: { elements: [] } });
    state.post.mockReset().mockResolvedValue({});
  });
  afterEach(() => vi.useRealTimers());
  it("GV thấy nút 'Khoá bảng' khi bảng đang mở, bấm thì yêu cầu khoá", async () => {
    const onToggleLock = vi.fn();
    render(<WhiteboardTab {...props} whiteboardPublished onToggleLock={onToggleLock} />); await settle();
    fireEvent.click(screen.getByRole("button", { name: "Khoá bảng" }));
    expect(onToggleLock).toHaveBeenCalledWith(true);
  });
  it("GV thấy nút 'Mở bảng' khi bảng đang khoá, bấm thì yêu cầu mở", async () => {
    const onToggleLock = vi.fn();
    render(<WhiteboardTab {...props} whiteboardPublished={false} onToggleLock={onToggleLock} />); await settle();
    fireEvent.click(screen.getByRole("button", { name: "Mở bảng" }));
    expect(onToggleLock).toHaveBeenCalledWith(false);
  });
  it("học sinh thấy dấu 'Bảng đang khoá', không có nút khoá, không vẽ được", async () => {
    render(<WhiteboardTab {...props} isHost={false} whiteboardPublished={false} />); await settle();
    expect(screen.getByText("Bảng đang khoá")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Khoá bảng|Mở bảng/ })).toBeNull();
    expect((screen.getByRole("button", { name: "Vẽ thử" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
