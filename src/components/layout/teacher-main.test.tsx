/** Vùng nội dung giảng viên: trang thường giữ đệm và biến chiều cao cũ, AI Studio tràn sát mép. */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/teacher/classes" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

import { TeacherMain } from "./teacher-main";

const main = () => screen.getByRole("main");

describe("TeacherMain", () => {
  afterEach(cleanup);

  it("trang thường: đệm p-4/md:p-6 và chừa chỗ BottomNav, chiều cao còn lại trừ cả đệm", () => {
    nav.pathname = "/teacher/classes";
    render(<TeacherMain>nội dung</TeacherMain>);
    expect(main().id).toBe("main-content");
    expect(main().className).toContain("p-4 md:p-6 pb-32 md:pb-6");
    expect(main().className).toContain("[--app-main-h:calc(100dvh-13rem-var(--app-banner-h,0px))]");
    expect(main().className).toContain("md:[--app-main-h:calc(100dvh-7rem-var(--app-banner-h,0px))]");
  });

  it("AI Studio (và trang con): bỏ đệm, chiều cao chỉ trừ header, banner phí sàn và BottomNav ở mobile", () => {
    for (const pathname of ["/teacher/ai", "/teacher/ai/anything"]) {
      nav.pathname = pathname;
      const view = render(<TeacherMain>nội dung</TeacherMain>);
      expect(main().className).toContain("p-0 pb-28 md:pb-0");
      expect(main().className).not.toContain("md:p-6");
      expect(main().className).toContain("[--app-main-h:calc(100dvh-11rem-var(--app-banner-h,0px))]");
      expect(main().className).toContain("md:[--app-main-h:calc(100dvh-4rem-var(--app-banner-h,0px))]");
      view.unmount();
    }
  });

  it("Tin nhắn (và hội thoại con): cũng tràn sát mép như Studio", () => {
    for (const pathname of ["/messages", "/messages/anything"]) {
      nav.pathname = pathname;
      const view = render(<TeacherMain>nội dung</TeacherMain>);
      expect(main().className).toContain("p-0 pb-28 md:pb-0");
      expect(main().className).toContain("md:[--app-main-h:calc(100dvh-4rem-var(--app-banner-h,0px))]");
      view.unmount();
    }
  });

  it("đường dẫn chỉ có tiền tố giống tên trang tràn mép vẫn là trang thường", () => {
    nav.pathname = "/messagesboard";
    render(<TeacherMain>nội dung</TeacherMain>);
    expect(main().className).toContain("md:p-6");
  });

  it("đường dẫn chỉ có tiền tố giống tên Studio vẫn là trang thường", () => {
    nav.pathname = "/teacher/aiming";
    render(<TeacherMain>nội dung</TeacherMain>);
    expect(main().className).toContain("md:p-6");
  });
});
