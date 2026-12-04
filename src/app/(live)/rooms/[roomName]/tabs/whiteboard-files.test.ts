import { describe, expect, it } from "vitest";
import { isSupportedImageFile, pickReferencedFiles, sanitizeWhiteboardFiles } from "./whiteboard-files";

describe("whiteboard-files", () => {
  it("chỉ nhận ảnh có URL http(s), bỏ base64 và scheme lạ", () => {
    expect(sanitizeWhiteboardFiles({
      a: { id: "a", mimeType: "image/png", dataURL: "https://cdn.example/a.png", created: 5 },
      b: { id: "b", mimeType: "image/png", dataURL: "data:image/png;base64,AAAA" },
      c: { id: "c", mimeType: "image/png", dataURL: "javascript:alert(1)" },
      d: { id: "d", mimeType: "application/pdf", dataURL: "https://cdn.example/d.pdf" },
      e: "rác",
    })).toEqual({ a: { id: "a", mimeType: "image/png", dataURL: "https://cdn.example/a.png", created: 5 } });
    expect(sanitizeWhiteboardFiles(null)).toEqual({});
    expect(sanitizeWhiteboardFiles([1, 2])).toEqual({});
  });

  it("chỉ gửi ảnh còn được phần tử trên bảng tham chiếu", () => {
    const files = {
      a: { id: "a", mimeType: "image/png", dataURL: "https://x/a.png" },
      b: { id: "b", mimeType: "image/png", dataURL: "https://x/b.png" },
    };
    expect(pickReferencedFiles([{ id: "1", fileId: "a" }, { id: "2" }, null], files)).toEqual({ a: files.a });
  });

  it("nhận ảnh server chấp nhận, từ chối SVG/docx/pdf", () => {
    expect(isSupportedImageFile({ type: "image/png" })).toBe(true);
    expect(isSupportedImageFile({ type: "image/JPEG" })).toBe(true);
    expect(isSupportedImageFile({ type: "image/svg+xml" })).toBe(false);
    expect(isSupportedImageFile({ type: "application/pdf" })).toBe(false);
    expect(isSupportedImageFile({ type: "" })).toBe(false);
  });
});
