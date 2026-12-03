import { describe, expect, it } from "vitest";
import { AI_CHAT_MAX_ATTACHMENTS } from "@/services/ai.service";
import { addAttachment, removeAttachment, toRequestAttachments, type AiAttachmentItem } from "./ai-attachments";

const item = (n: number, kind: AiAttachmentItem["kind"] = "course"): AiAttachmentItem => ({
  kind,
  id: `id-${n}`,
  title: `Mục ${n}`,
});

describe("đính kèm cho câu hỏi AI", () => {
  it("giới hạn 5 mục: mục thứ 6 bị từ chối, danh sách giữ nguyên", () => {
    expect(AI_CHAT_MAX_ATTACHMENTS).toBe(5);
    let list: AiAttachmentItem[] = [];
    for (let i = 1; i <= 5; i += 1) {
      const result = addAttachment(list, item(i));
      expect(result.added).toBe(true);
      list = result.list;
    }
    const sixth = addAttachment(list, item(6));
    expect(sixth).toEqual({ added: false, list, reason: "limit" });
    expect(sixth.list).toHaveLength(5);
  });

  it("không thêm trùng (cùng loại + id); cùng id khác loại là mục khác", () => {
    const list = addAttachment([], item(1)).list;
    expect(addAttachment(list, item(1))).toMatchObject({ added: false, reason: "duplicate" });
    expect(addAttachment(list, item(1, "lesson")).added).toBe(true);
    expect(addAttachment(list, { kind: "course", id: "", title: "x" })).toMatchObject({ added: false, reason: "invalid" });
  });

  it("gỡ đúng mục", () => {
    const list = [item(1), item(2), item(1, "lesson")];
    expect(removeAttachment(list, { kind: "course", id: "id-1" })).toEqual([item(2), item(1, "lesson")]);
  });

  it("phần gửi backend chỉ có {kind,id}, không bao giờ vượt 5 mục, rỗng thì bỏ hẳn trường", () => {
    expect(toRequestAttachments([])).toBeUndefined();
    expect(toRequestAttachments(undefined)).toBeUndefined();
    const many = Array.from({ length: 8 }, (_, i) => item(i));
    const out = toRequestAttachments(many)!;
    expect(out).toHaveLength(5);
    expect(out[0]).toEqual({ kind: "course", id: "id-0" });
  });
});
