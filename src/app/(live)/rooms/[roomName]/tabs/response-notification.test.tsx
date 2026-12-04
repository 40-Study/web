import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ResponseNotification } from "./HostTools";

describe("ResponseNotification (chia sẻ màn hình)", () => {
  it("lỗi cấp quyền không bị hiện thành 'giáo viên chưa cho phép' và kèm lý do", () => {
    render(<ResponseNotification type="share" approved={false} error reason="Không tạo được phòng học trực tuyến." onClose={vi.fn()} />);
    expect(screen.getByText("Không cấp được quyền chia sẻ")).toBeTruthy();
    expect(screen.getByText(/Không cấp được quyền, hãy thử lại\. Không tạo được phòng học trực tuyến\./)).toBeTruthy();
    expect(screen.queryByText(/chưa cho phép/)).toBeNull();
  });

  it("giáo viên từ chối thì vẫn báo bị từ chối", () => {
    render(<ResponseNotification type="share" approved={false} onClose={vi.fn()} />);
    expect(screen.getByText("Yêu cầu bị từ chối")).toBeTruthy();
    expect(screen.getByText("Giáo viên chưa cho phép bạn chia sẻ màn hình.")).toBeTruthy();
  });
});
