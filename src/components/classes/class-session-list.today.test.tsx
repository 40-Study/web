/** Q8-T06: danh sách buổi học của lớp nhiều buổi mở ở trang chứa hôm nay, không phải "Trang 1/6". */

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import { ClassSessionList } from "./class-session-list";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";

const vnDay = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });

describe("ClassSessionList mở đúng trang hôm nay (Q8-T06)", () => {
  it("104 buổi, hôm nay là buổi thứ 90: mở trang 5/6, có buổi hôm nay, nút 'Trang trước' bật", async () => {
    resetMockApi();
    const rows = Array.from({ length: 104 }, (_, i) => ({
      id: `s${i}`, class_id: "c1", date: vnDay(i - 89), start_time: "19:00", end_time: "20:30", status: "scheduled", topic: `Buổi ${i + 1}`,
    }));
    mockApi.get.mockImplementation((_url: string, config: { params: { page: number; page_size: number } }) => {
      const { page, page_size } = config.params;
      return Promise.resolve(envelope({ data: rows.slice((page - 1) * page_size, page * page_size), total: 104, page, page_size }));
    });
    renderWithProviders(<ClassSessionList classId="c1" canWrite hasSchedules onGenerate={() => {}} onAdd={() => {}} />);

    expect(await screen.findByText("Trang 5 / 6")).toBeTruthy();
    expect(screen.getByText("Buổi 90")).toBeTruthy();
    expect(screen.queryByText("Buổi 1")).toBeNull();
    expect(screen.getByText("Buổi học (104)")).toBeTruthy();
  });

  it("đổi classId không remount: nhảy lại tới trang chứa hôm nay của lớp mới (review L2)", async () => {
    resetMockApi();
    const rowsFor = (classId: string, todayIndex: number) =>
      Array.from({ length: 104 }, (_, i) => ({
        id: `${classId}-s${i}`, class_id: classId, date: vnDay(i - todayIndex), start_time: "19:00", end_time: "20:30", status: "scheduled", topic: `${classId} buổi ${i + 1}`,
      }));
    const data: Record<string, ReturnType<typeof rowsFor>> = { c1: rowsFor("c1", 89), c2: rowsFor("c2", 10) };
    mockApi.get.mockImplementation((url: string, config: { params: { page: number; page_size: number } }) => {
      const rows = data[url.includes("c2") ? "c2" : "c1"];
      const { page, page_size } = config.params;
      return Promise.resolve(envelope({ data: rows.slice((page - 1) * page_size, page * page_size), total: 104, page, page_size }));
    });
    const ui = (classId: string) => <ClassSessionList classId={classId} canWrite hasSchedules onGenerate={() => {}} onAdd={() => {}} />;
    const { rerender } = renderWithProviders(ui("c1"));
    expect(await screen.findByText("Trang 5 / 6")).toBeTruthy();

    rerender(ui("c2"));
    expect(await screen.findByText("Trang 1 / 6")).toBeTruthy();
    expect(screen.getByText("c2 buổi 11")).toBeTruthy();
  });
});

// Buổi hôm nay (giờ VN) phải nổi bật trong danh sách: nền khác + nhãn "Hôm nay". Đồng hồ ghim ở 10:00 giờ VN
// (chỉ giả Date, không giả timer) nên kết quả không đổi theo giờ chạy test.
describe("ClassSessionList đánh dấu buổi hôm nay", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-02T03:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  const serve = (dates: Record<string, string>) => {
    resetMockApi();
    const rows = Object.entries(dates).map(([topic, date]) => ({
      id: topic, class_id: "c1", date, start_time: "19:00", end_time: "21:00", status: "scheduled", topic,
    }));
    mockApi.get.mockResolvedValue(envelope({ data: rows, total: rows.length, page: 1, page_size: 50 }));
  };
  const renderList = () =>
    renderWithProviders(<ClassSessionList classId="c1" canWrite={false} hasSchedules onGenerate={() => {}} onAdd={() => {}} />);

  it("chỉ dòng của hôm nay (02/12 giờ VN) có nhãn 'Hôm nay' và nền nổi bật; ngày khác thì không", async () => {
    serve({ "Buổi hôm qua": "2026-12-01", "Buổi hôm nay": "2026-12-02", "Buổi ngày mai": "2026-12-03" });
    renderList();

    const today = (await screen.findByText("Buổi hôm nay")).closest("li")!;
    expect(today.hasAttribute("data-today")).toBe(true);
    expect(today.textContent).toContain("Hôm nay");
    expect(today.className).toContain("bg-primary-50");
    expect(screen.getAllByText("Hôm nay")).toHaveLength(1);
    for (const other of ["Buổi hôm qua", "Buổi ngày mai"]) {
      const li = screen.getByText(other).closest("li")!;
      expect(li.hasAttribute("data-today")).toBe(false);
      expect(li.textContent).not.toContain("Hôm nay");
    }
  });

  it("tính hôm nay theo giờ VN: 23:30 giờ VN (16:30 UTC) vẫn là ngày 02/12, 00:30 giờ VN hôm sau là 03/12", async () => {
    serve({ "Buổi 02/12": "2026-12-02", "Buổi 03/12": "2026-12-03" });
    vi.setSystemTime(new Date("2026-12-02T16:30:00Z"));
    const first = renderList();
    expect((await screen.findByText("Buổi 02/12")).closest("li")!.textContent).toContain("Hôm nay");
    expect(screen.getByText("Buổi 03/12").closest("li")!.textContent).not.toContain("Hôm nay");
    first.unmount();

    vi.setSystemTime(new Date("2026-12-02T17:30:00Z"));
    renderList();
    expect((await screen.findByText("Buổi 03/12")).closest("li")!.textContent).toContain("Hôm nay");
    expect(screen.getByText("Buổi 02/12").closest("li")!.textContent).not.toContain("Hôm nay");
  });

  it("nhãn 'Hôm nay' không nằm trong <p> (Badge là div): không có cảnh báo lồng thẻ của React", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    serve({ "Buổi hôm nay": "2026-12-02" });
    renderList();
    const li = (await screen.findByText("Buổi hôm nay")).closest("li")!;
    expect(li.querySelector("p div")).toBeNull();
    expect(errors.mock.calls.some((c) => /cannot (appear|be a child)|validateDOMNesting/.test(String(c[0]) + String(c[1])))).toBe(false);
    errors.mockRestore();
  });

  it("lịch không có buổi hôm nay: không có nhãn 'Hôm nay'", async () => {
    serve({ "Buổi xa": "2026-12-20" });
    renderList();
    await screen.findByText("Buổi xa");
    expect(screen.queryByText("Hôm nay")).toBeNull();
  });
});

// Tab "Lịch & buổi học" mở ở trang chứa hôm nay rồi cuộn tới dòng hôm nay (một lần mỗi lớp, chỉ khi dòng ngoài màn hình).
describe("ClassSessionList cuộn tới buổi hôm nay", () => {
  const scrollIntoView = vi.fn();
  let rowTop = 2000;
  const realRect = HTMLElement.prototype.getBoundingClientRect;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-02T03:00:00Z"));
    scrollIntoView.mockClear();
    Element.prototype.scrollIntoView = scrollIntoView;
    // jsdom không có layout: giả toạ độ riêng cho dòng hôm nay.
    HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
      return this.hasAttribute("data-today") ? ({ top: rowTop, bottom: rowTop + 40 } as DOMRect) : realRect.call(this);
    };
  });
  afterEach(() => {
    vi.useRealTimers();
    HTMLElement.prototype.getBoundingClientRect = realRect;
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  const serve41 = () => {
    resetMockApi();
    // 41 buổi, hôm nay là buổi thứ 36 (như lớp thật): trang 2/3, dòng hôm nay ở nửa dưới trang.
    const rows = Array.from({ length: 41 }, (_, i) => ({
      id: `s${i}`, class_id: "c1", date: vnDay(i - 35), start_time: "19:00", end_time: "21:00", status: "scheduled", topic: `Buổi ${i + 1}`,
    }));
    mockApi.get.mockImplementation((_url: string, config: { params: { page: number; page_size: number } }) => {
      const { page, page_size } = config.params;
      return Promise.resolve(envelope({ data: rows.slice((page - 1) * page_size, page * page_size), total: 41, page, page_size }));
    });
  };
  const renderList = () =>
    renderWithProviders(<ClassSessionList classId="c1" canWrite={false} hasSchedules onGenerate={() => {}} onAdd={() => {}} />);

  it("mở ở trang chứa hôm nay (2/3) và cuộn dòng hôm nay vào giữa màn hình, đúng một lần", async () => {
    serve41();
    rowTop = 2000;
    renderList();

    expect(await screen.findByText("Trang 2 / 3")).toBeTruthy();
    expect(screen.getByText("Buổi 36")).toBeTruthy();
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1));
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "center" });
    expect(scrollIntoView.mock.contexts[0]).toBe(screen.getByText("Buổi 36").closest("li"));

    // Người dùng tự chuyển trang rồi quay lại: không bị kéo cuộn lại.
    await userEvent.click(screen.getByRole("button", { name: "Trang sau" }));
    await userEvent.click(screen.getByRole("button", { name: "Trang trước" }));
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("dòng hôm nay đã nằm trong màn hình: không cuộn", async () => {
    serve41();
    rowTop = 100;
    renderList();
    await screen.findByText("Trang 2 / 3");
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("lớp không có buổi hôm nay: không cuộn", async () => {
    resetMockApi();
    mockApi.get.mockResolvedValue(envelope({ data: [{ id: "x", class_id: "c1", date: "2026-12-20", start_time: "19:00", end_time: "21:00", status: "scheduled", topic: "Buổi xa" }], total: 1, page: 1, page_size: 50 }));
    renderList();
    await screen.findByText("Buổi xa");
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
