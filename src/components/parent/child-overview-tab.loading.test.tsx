/**
 * Tab "Tổng quan" của phụ huynh gom dữ liệu từ nhiều query chạy sau overview. Nguồn nào chưa về thì khu tương ứng hiện
 * khung chờ, không hiện "Không có khoá nào đang học." như thể đã tải xong và rỗng.
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ChildOverview } from "@/services/parent-dashboard.service";
import { ChildOverviewTab } from "./child-overview-tab";

const overview = { can_view_progress: true, can_view_grades: true, can_view_attendance: true } as ChildOverview;

describe("ChildOverviewTab — trạng thái tải", () => {
  it("nguồn đang tải: khung chờ, không hiện câu 'không có/chưa có'", () => {
    render(
      <ChildOverviewTab
        overview={overview}
        courses={[]}
        assignments={[]}
        attendance={[]}
        loading={{ courses: true, assignments: true, attendance: true }}
      />,
    );
    expect(screen.getAllByRole("status")).toHaveLength(3);
    expect(screen.queryByText("Không có khoá nào đang học.")).toBeNull();
    expect(screen.queryByText("Không có bài tập nào sắp tới hạn.")).toBeNull();
    expect(screen.queryByText("Chưa có dữ liệu điểm danh.")).toBeNull();
  });

  it("tải xong và rỗng: mới hiện câu rỗng, hết khung chờ", () => {
    render(<ChildOverviewTab overview={overview} courses={[]} assignments={[]} attendance={[]} />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByText("Không có khoá nào đang học.")).toBeTruthy();
    expect(screen.getByText("Không có bài tập nào sắp tới hạn.")).toBeTruthy();
    expect(screen.getByText("Chưa có dữ liệu điểm danh.")).toBeTruthy();
  });

  it("chỉ một nguồn đang tải: các khu còn lại hiện bình thường", () => {
    render(
      <ChildOverviewTab overview={overview} courses={[]} assignments={[]} attendance={[]} loading={{ courses: true }} />,
    );
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.queryByText("Không có khoá nào đang học.")).toBeNull();
    expect(screen.getByText("Chưa có dữ liệu điểm danh.")).toBeTruthy();
  });
});
