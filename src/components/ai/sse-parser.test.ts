import { describe, expect, it } from "vitest";
import { SseParser, type ChatStreamEvent } from "./sse-parser";

const enc = new TextEncoder();

/** Nạp chuỗi bytes theo các điểm cắt cho sẵn, trả mọi event (kể cả lúc end). */
function feed(bytes: Uint8Array, cuts: number[]): ChatStreamEvent[] {
  const parser = new SseParser();
  const events: ChatStreamEvent[] = [];
  let start = 0;
  for (const cut of [...cuts, bytes.length]) {
    events.push(...parser.push(bytes.slice(start, cut)));
    start = cut;
  }
  events.push(...parser.end());
  return events;
}

const text = (events: ChatStreamEvent[]) =>
  events.map((e) => (e.kind === "chunk" ? e.chunk : e.kind === "error" ? `!${e.error}` : "")).join("");

describe("SseParser — luồng /api/ai/chat/stream", () => {
  const stream =
    'data: {"chunk":"Xin ","is_final":false}\n\n' +
    'data: {"chunk":"chào bạn","is_final":false}\n\n' +
    'data: {"chunk":"","is_final":true}\n\n';

  it("nhiều event trong một chunk", () => {
    const events = feed(enc.encode(stream), []);
    expect(text(events)).toBe("Xin chào bạn");
    expect(events.at(-1)).toEqual({ kind: "chunk", chunk: "", isFinal: true });
  });

  it("chunk mạng cắt giữa dòng data và giữa JSON vẫn ghép đúng", () => {
    const bytes = enc.encode(stream);
    // Cắt ở mọi vị trí có thể: kết quả phải luôn như nhau.
    for (let cut = 1; cut < bytes.length; cut += 1) {
      expect(text(feed(bytes, [cut]))).toBe("Xin chào bạn");
    }
  });

  it("cắt giữa ký tự UTF-8 nhiều byte (chữ có dấu) không sinh ký tự lỗi", () => {
    const bytes = enc.encode('data: {"chunk":"Đệ quy","is_final":true}\n\n');
    const mid = bytes.findIndex((b) => b === 0xc4) + 1; // giữa 2 byte của "Đ"
    const events = feed(bytes, [mid, mid + 3, mid + 5]);
    expect(text(events)).toBe("Đệ quy");
    expect(text(events)).not.toContain("�");
  });

  it("CRLF và \\r cuối chunk + \\n đầu chunk sau", () => {
    const bytes = enc.encode('data: {"chunk":"a","is_final":false}\r\n\r\ndata: {"chunk":"b","is_final":true}\r\n\r\n');
    const firstCr = bytes.indexOf(0x0d) + 1;
    expect(text(feed(bytes, [firstCr]))).toBe("ab");
  });

  it("event lỗi giữa chừng {\"error\":\"ai_unavailable\"}", () => {
    const events = feed(enc.encode('data: {"chunk":"Một","is_final":false}\n\ndata: {"error":"ai_unavailable"}\n\n'), [10]);
    expect(events).toEqual([
      { kind: "chunk", chunk: "Một", isFinal: false },
      { kind: "error", error: "ai_unavailable" },
    ]);
  });

  it("event cuối thiếu dòng trống vẫn được xả khi luồng đóng; dòng rác/comment bị bỏ qua", () => {
    const events = feed(enc.encode(': ping\n\ndata: không-phải-json\n\ndata: {"chunk":"x","is_final":true}'), []);
    expect(events).toEqual([{ kind: "chunk", chunk: "x", isFinal: true }]);
  });

  it("chưa trọn event thì push không phát gì", () => {
    const parser = new SseParser();
    expect(parser.push(enc.encode('data: {"chunk":"a"'))).toEqual([]);
    expect(parser.push(enc.encode(',"is_final":false}\n'))).toEqual([]);
    expect(parser.push(enc.encode("\n"))).toEqual([{ kind: "chunk", chunk: "a", isFinal: false }]);
  });

  it("parse event thinking từ AI harness giữ nguyên cấu trúc", () => {
    const bytes = enc.encode(
      'data: {"chunk":"","is_final":false,"thinking":{"id":"think-1","kind":"thinking","phase":"context","status":"running","title":"Chuẩn bị ngữ cảnh"}}\n\n' +
        'data: {"chunk":"Xong","is_final":true,"session_id":"s9"}\n\n'
    );
    const events = feed(bytes, [30]);
    expect(events).toEqual([
      {
        kind: "thinking",
        thinking: { id: "think-1", kind: "thinking", phase: "context", status: "running", title: "Chuẩn bị ngữ cảnh" },
      },
      { kind: "chunk", chunk: "Xong", isFinal: true, sessionId: "s9" },
    ]);
  });

  it("event cuối kèm actions: chuẩn hoá, bỏ thẻ sai dạng hoặc dẫn ra ngoài", () => {
    const actions = [
      { kind: "message_teacher", target_id: "t1", label: "Nhắn cô Lan", text: "Chào cô" },
      { kind: "open_course", target_id: "c1", label: "Mở khoá học", href: "/courses/python" },
      { kind: "open_course", target_id: "c2", label: "Ra ngoài", href: "https://evil.example/x" },
      { kind: "open_lesson", target_id: "l1", label: "Giao thức lạ", href: "//evil.example" },
      { kind: "open_lesson", target_id: "l2", label: "Thiếu href" },
      { kind: "open_course", target_id: "c3", label: "Tab", href: "/\t/evil.example" },
      { kind: "open_course", target_id: "c4", label: "Xuống dòng", href: "/\n/evil.example" },
      { kind: "open_course", target_id: "c5", label: "Gạch ngược", href: "/\\evil.example" },
      { kind: "open_course", target_id: "c6", label: "Khoảng trắng đầu", href: " /courses/x" },
      { kind: "open_course", target_id: "c7", label: "Khoảng trắng giữa", href: "/courses/a b" },
      { kind: "open_course", target_id: "c8", label: "Ký tự điều khiển", href: "/courses/\u0000x" },
      { kind: "delete_account", target_id: "u1", label: "Loại lạ" },
      { kind: "message_child", label: "Thiếu đích" },
      "rác",
    ];
    const events = feed(enc.encode(`data: ${JSON.stringify({ chunk: "", is_final: true, session_id: "s1", actions })}\n\n`), [40]);
    expect(events).toEqual([
      {
        kind: "chunk",
        chunk: "",
        isFinal: true,
        sessionId: "s1",
        actions: [
          { kind: "message_teacher", target_id: "t1", label: "Nhắn cô Lan", text: "Chào cô" },
          { kind: "open_course", target_id: "c1", label: "Mở khoá học", href: "/courses/python" },
        ],
      },
    ]);
  });

  it("actions ở event chưa phải cuối bị bỏ qua; actions không phải mảng không làm hỏng luồng", () => {
    const events = feed(
      enc.encode(
        'data: {"chunk":"a","is_final":false,"actions":[{"kind":"open_course","target_id":"c","href":"/courses/c"}]}\n\n' +
          'data: {"chunk":"","is_final":true,"actions":"oops"}\n\n'
      ),
      [25]
    );
    expect(events).toEqual([
      { kind: "chunk", chunk: "a", isFinal: false },
      { kind: "chunk", chunk: "", isFinal: true },
    ]);
  });
});
