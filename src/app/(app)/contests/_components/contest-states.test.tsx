import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ContestLoading } from "./contest-states";

describe("ContestLoading", () => {
  it("có `kind`: khung chờ theo hình dạng nội dung, mang nhãn tải cho trình đọc màn hình", () => {
    render(<ContestLoading kind="cards" label="Đang tải danh sách cuộc thi…" />);
    const region = screen.getByRole("status");
    expect(region.getAttribute("aria-busy")).toBe("true");
    expect(region.textContent).toContain("Đang tải danh sách cuộc thi");
  });

  it("không có `kind`: giữ vòng xoay cho bước chuẩn bị không có hình dạng cố định", () => {
    render(<ContestLoading label="Đang chuẩn bị đề thi…" />);
    expect(screen.getByRole("status").textContent).toContain("Đang chuẩn bị đề thi…");
    expect(screen.getByRole("status").getAttribute("aria-busy")).toBeNull();
  });
});
