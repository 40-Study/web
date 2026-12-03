/**
 * Q6-T09: /teacher/ai khi AI chưa cấu hình hiện chỉ dẫn vận hành ("Cấu hình API key, base URL và model Viettel AI trong
 * env backend") cho giảng viên, kèm "Kiểm tra lại" bế tắc. Giảng viên phải đọc câu họ làm được; chỉ quản trị hệ thống
 * thấy chỉ dẫn env. Render workspace thật với /open-design/status trả configured=false.
 */
import { cleanup, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { useAuthStore } from "@/stores/auth.store";
import { useAiAssistantSuppressionStore } from "@/components/ai/global/ai-assistant-suppression";

vi.mock("@/services/open-design.service", () => ({
  openDesignService: { status: vi.fn().mockResolvedValue({ configured: false }) },
}));

import { openDesignService } from "@/services/open-design.service";
import { OpenDesignWorkspace } from "./workspace";

const ENV_HINT = /env backend|API key|base URL/;

function renderAs(role: string) {
  useAuthStore.setState({
    isAuthenticated: true,
    hasHydrated: true,
    sessionStatus: "authenticated",
    activeRole: role,
    user: { id: "u1", name: "GV", email: "gv@x.vn" } as never,
  });
  renderWithQuery(<OpenDesignWorkspace />);
}

describe("OpenDesignWorkspace: AI chưa cấu hình (Q6-T09)", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() =>
    useAuthStore.setState({
      isAuthenticated: false,
      activeRole: null,
      user: null,
      sessionStatus: "checking",
    })
  );

  it("giảng viên: câu liên hệ quản trị viên, không có chỉ dẫn env/API key ở bất kỳ chỗ nào", async () => {
    renderAs("TEACHER");
    expect(
      await screen.findByText("Tính năng AI chưa được bật, vui lòng liên hệ quản trị viên.")
    ).toBeTruthy();
    expect(await screen.findByText(/Sau khi quản trị viên bật AI/)).toBeTruthy();
    expect(screen.queryByText(ENV_HINT)).toBeNull();
    expect(screen.queryByText(/Cần hoàn tất cấu hình/)).toBeNull();
  });

  it("quản trị viên (ở /admin/ai): trạng thái AI được hỏi từ backend chứ không mặc định là chưa cấu hình", async () => {
    vi.mocked(openDesignService.status).mockClear();
    renderAs("SYSTEM_ADMIN");
    await waitFor(() => expect(openDesignService.status).toHaveBeenCalledTimes(1));
  });

  it("ẩn nút trợ lý AI nổi khi mở Studio và trả lại khi rời trang", async () => {
    renderAs("TEACHER");
    expect(useAiAssistantSuppressionStore.getState().count).toBe(1);
    cleanup();
    expect(useAiAssistantSuppressionStore.getState().count).toBe(0);
  });
});
