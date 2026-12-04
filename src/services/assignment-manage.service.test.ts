/**
 * Hợp đồng HTTP của "Quản lý bài tập của giảng viên" (backend #251): đúng route, đúng tên tham số / body, giữ `code` lỗi.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", () => ({ api: { request: vi.fn() } }));

import { api } from "@/lib/api-client";
import { BusinessApiError } from "./business-request";
import { assignmentManageService, buildTeacherAssignmentListQuery } from "./assignment-manage.service";

const request = vi.mocked(api.request);
const ok = (data: unknown) => ({ status: 200, data: { data }, headers: {} });

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue(ok({}));
});

describe("buildTeacherAssignmentListQuery", () => {
  it("nhiều giá trị thành csv, bỏ tham số rỗng, scope=me không gửi", () => {
    expect(
      buildTeacherAssignmentListQuery({
        scope: "me",
        status: ["open", "awaiting_finalization"],
        kind: ["code"],
        type: [],
        q: "  two  ",
        class_id: "",
        sort: "due_asc",
        page: 2,
        page_size: 20,
      })
    ).toEqual({ status: "open,awaiting_finalization", kind: "code", q: "two", sort: "due_asc", page: 2, page_size: 20 });
  });

  it("scope=org được gửi", () => {
    expect(buildTeacherAssignmentListQuery({ scope: "org" })).toEqual({ scope: "org" });
  });
});

describe("assignmentManageService", () => {
  it("việc cần làm và badge gọi đúng route, scope=org khi chọn", async () => {
    await assignmentManageService.getTodo({ scope: "org" });
    expect(request).toHaveBeenLastCalledWith(
      expect.objectContaining({ method: "GET", url: "/teacher/assignments/todo", params: { scope: "org" } })
    );
    await assignmentManageService.getTodoCount();
    expect(request).toHaveBeenLastCalledWith(
      expect.objectContaining({ method: "GET", url: "/teacher/assignments/todo/count", params: {} })
    );
  });

  it("roster bỏ state=all, gửi state khác", async () => {
    await assignmentManageService.getRoster("a1", { state: "all", page: 1, page_size: 50 });
    expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ url: "/assignments/a1/roster", params: { page: 1, page_size: 50 } }));
    await assignmentManageService.getRoster("a1", { state: "not_submitted" });
    expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ params: { state: "not_submitted" } }));
  });

  it("thao tác ghi gửi đúng body", async () => {
    await assignmentManageService.remind("a1", { student_ids: ["s1"] });
    expect(request).toHaveBeenLastCalledWith(
      expect.objectContaining({ method: "POST", url: "/assignments/a1/reminders", data: { student_ids: ["s1"] } })
    );
    await assignmentManageService.finalizeGrades("a1", { mode: "accepted", dry_run: true });
    expect(request).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: "/assignments/a1/finalize-grades", data: { mode: "accepted", dry_run: true } })
    );
    await assignmentManageService.undoZeroGrades("a1", ["s1", "s2"]);
    expect(request).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: "/assignments/a1/zero-grades/undo", data: { student_ids: ["s1", "s2"] } })
    );
    await assignmentManageService.extend("a1", "2026-12-10T10:00:00.000Z");
    expect(request).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: "/assignments/a1/extend", data: { end_time: "2026-12-10T10:00:00.000Z" } })
    );
    await assignmentManageService.duplicate("a1", { class_id: "c2", title: undefined });
    expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ url: "/assignments/a1/duplicate", data: { class_id: "c2" } }));
    await assignmentManageService.approveExtension("r1");
    expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ url: "/extension-requests/r1/approve", data: {} }));
    await assignmentManageService.rejectExtension("r1", { note: "Hạn đã đủ" });
    expect(request).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: "/extension-requests/r1/reject", data: { note: "Hạn đã đủ" } })
    );
  });

  it("409 REMINDER_COOLDOWN giữ code và next_allowed_at", async () => {
    request.mockResolvedValueOnce({
      status: 409,
      data: { code: "REMINDER_COOLDOWN", message: "Đã nhắc", next_allowed_at: "2026-12-05T01:00:00Z" },
      headers: {},
    });
    const err = await assignmentManageService.remind("a1").catch((e) => e);
    expect(err).toBeInstanceOf(BusinessApiError);
    expect(err.code).toBe("REMINDER_COOLDOWN");
    expect(err.responseBody.next_allowed_at).toBe("2026-12-05T01:00:00Z");
  });
});
