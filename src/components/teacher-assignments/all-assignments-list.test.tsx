/**
 * A2 "Tất cả bài tập" — Danh sách: mỗi bộ lọc đổi đúng tham số của GET /teacher/assignments (status/kind csv, class_id,
 * q đã debounce, due_from/due_to, sort), đổi lọc thì về trang 1.
 */
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/utils";
import { assignmentItem } from "@/test/assignment-manage-fixtures";

vi.mock("@/hooks/queries/use-classes", () => ({
  useMyClasses: () => ({ data: [{ id: "c1", name: "K12-A" }, { id: "c2", name: "K11-B" }] }),
}));
vi.mock("@/services/assignment-manage.service", async (orig) => ({
  ...(await orig<typeof import("@/services/assignment-manage.service")>()),
  assignmentManageService: { list: vi.fn() },
}));

import { assignmentManageService as svc } from "@/services/assignment-manage.service";
import { AllAssignmentsList, dueRangeParams } from "./all-assignments-list";

const list = vi.mocked(svc.list);
const lastParams = () => list.mock.calls[list.mock.calls.length - 1][0];

beforeEach(() => {
  list.mockReset();
  list.mockResolvedValue({
    items: [
      assignmentItem(),
      assignmentItem({ id: "a2", title: "Quiz: Chuỗi ký tự", kind: "multiple_choice", status: "draft", end_time: undefined }),
    ],
    total: 2,
    page: 1,
    page_size: 20,
  });
});

async function choose(label: string, option: string) {
  await userEvent.click(screen.getByRole("combobox", { name: label }));
  await userEvent.click(await screen.findByRole("option", { name: option }));
}

describe("AllAssignmentsList", () => {
  it("lần đầu: scope, sort mặc định, trang 1; bảng có link tới chi tiết và Chấm nhanh", async () => {
    renderWithProviders(<AllAssignmentsList scope="me" />);
    expect(await screen.findByRole("link", { name: "Two Pointers cơ bản" })).toBeTruthy();
    expect(lastParams()).toEqual({ scope: "me", sort: "due_asc", page: 1, page_size: 20 });
    expect(screen.getByRole("link", { name: "Two Pointers cơ bản" }).getAttribute("href")).toBe("/teacher/assignments/a1");
    expect(screen.getByRole("link", { name: "Chấm nhanh Two Pointers cơ bản" }).getAttribute("href")).toBe("/teacher/assignments/a1/grade");
    expect(screen.getByText("Nháp")).toBeTruthy();
  });

  it("lọc lớp, trạng thái, loại, sắp xếp → tham số API", async () => {
    renderWithProviders(<AllAssignmentsList scope="org" />);
    await screen.findByRole("link", { name: "Two Pointers cơ bản" });

    await choose("Lớp", "K11-B");
    await waitFor(() => expect(lastParams()).toMatchObject({ scope: "org", class_id: "c2", page: 1 }));

    await choose("Trạng thái", "Còn bài chờ chốt");
    await waitFor(() => expect(lastParams()).toMatchObject({ status: ["awaiting_finalization"] }));

    await choose("Loại", "Trắc nghiệm");
    await waitFor(() => expect(lastParams()).toMatchObject({ kind: ["multiple_choice"] }));

    await choose("Sắp xếp", "Nhiều bài chờ chốt");
    await waitFor(() => expect(lastParams()).toMatchObject({ sort: "awaiting_desc" }));
    // Bốn lần mở Select của Radix: chậm khi cả bộ test chạy song song.
  }, 20_000);

  it("ô tìm kiếm gửi q sau khi ngừng gõ", async () => {
    renderWithProviders(<AllAssignmentsList scope="me" />);
    await screen.findByRole("link", { name: "Two Pointers cơ bản" });
    await userEvent.type(screen.getByLabelText("Tìm bài tập"), "quiz");
    await waitFor(() => expect(lastParams()).toMatchObject({ q: "quiz" }), { timeout: 2000 });
  });

  it("khoảng hạn → due_from/due_to", async () => {
    renderWithProviders(<AllAssignmentsList scope="me" />);
    await screen.findByRole("link", { name: "Two Pointers cơ bản" });
    await choose("Khoảng hạn", "7 ngày tới");
    await waitFor(() => expect(lastParams().due_from).toBeTruthy());
    const { due_from, due_to } = lastParams();
    expect(new Date(due_to!).getTime() - new Date(due_from!).getTime()).toBe(7 * 86_400_000);
  });

  it("dueRangeParams: hôm nay / đã qua 7 ngày / mọi hạn", () => {
    const now = new Date("2026-12-04T05:00:00Z");
    expect(dueRangeParams("", now)).toEqual({});
    const past = dueRangeParams("past7", now);
    expect(past.due_to).toBe(now.toISOString());
    const today = dueRangeParams("today", now);
    expect(new Date(today.due_from!).getTime()).toBeLessThanOrEqual(now.getTime());
    expect(new Date(today.due_to!).getTime()).toBeGreaterThan(now.getTime());
    // "Hôm nay" theo giờ Việt Nam: 23:30 UTC ngày 3 là 06:30 sáng ngày 4 ở VN.
    expect(dueRangeParams("today", new Date("2026-12-03T23:30:00Z"))).toEqual({
      due_from: "2026-12-03T17:00:00.000Z",
      due_to: "2026-12-04T16:59:59.999Z",
    });
  });
});
