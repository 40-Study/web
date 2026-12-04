/**
 * Hộp thoại/menu shadcn mở từ bảng trong phòng live phải nằm TRÊN mọi bảng nổi của phòng. Phòng render nhiều bảng nổi
 * bằng `zIndex` nội tuyến (cao nhất ~1000); Dialog/Sheet dùng z-[1100], Select/DropdownMenu/Popover/Tooltip z-[1200]
 * và đều render qua portal vào <body> nên không bị kẹt trong khung xếp chồng của phòng.
 */
import fs from "node:fs";
import path from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/services/livestream-recording.service", async (orig) => ({
  ...(await orig<typeof import("@/services/livestream-recording.service")>()),
  livestreamRecordingService: {
    start: vi.fn(),
    stop: vi.fn(),
    listWithMeta: async () => ({ recordings: [] }),
  },
}));

import { RecordingControls } from "./recording-controls";
import { DifficultySelect } from "./tabs/exercise-difficulty-select";

const ROOM_DIR = __dirname;

/** zIndex lớn nhất mà code của phòng tự đặt (nội tuyến `zIndex: N` hoặc CSS `z-index: N`). */
function maxRoomZIndex(): number {
  const found: number[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(tsx|css)$/.test(entry.name) && !/\.test\./.test(entry.name)) {
        const text = fs.readFileSync(full, "utf8");
        for (const m of text.matchAll(/z-?[iI]ndex:\s*(\d+)/g)) found.push(Number(m[1]));
      }
    }
  };
  walk(ROOM_DIR);
  return Math.max(...found);
}

/** z của phần tử gần nhất (kể cả chính nó) mang class `z-[N]`. */
function arbitraryZ(el: Element | null): number {
  const holder = el?.closest('[class*="z-["]');
  const match = holder?.className.toString().match(/(?:^|\s)z-\[(\d+)\]/);
  return match ? Number(match[1]) : 0;
}

function Room({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <div className="rl-root">
        <div data-testid="floating-panel" style={{ position: "fixed", zIndex: maxRoomZIndex() }}>
          {children}
        </div>
      </div>
    </QueryClientProvider>
  );
}

describe("lớp xếp chồng của hộp thoại/menu mở từ bảng trong phòng", () => {
  it("phòng thật sự có bảng nổi z cao để so sánh", () => {
    expect(maxRoomZIndex()).toBeGreaterThanOrEqual(1000);
  });

  it("Dialog (panel bản ghi) render qua portal và z-[1100] cao hơn bảng nổi cao nhất của phòng", async () => {
    render(
      <Room>
        <RecordingControls sessionId="s1" canManage={false} />
      </Room>
    );
    fireEvent.click(screen.getByRole("button", { name: "Bản ghi buổi học" }));
    const dialog = await screen.findByRole("dialog");
    expect(screen.getByTestId("floating-panel").contains(dialog)).toBe(false);
    expect(dialog.closest("body")).toBe(document.body);
    expect(arbitraryZ(dialog)).toBe(1100);
    expect(arbitraryZ(dialog)).toBeGreaterThan(maxRoomZIndex());
    // Lớp phủ cũng ở tầng hộp thoại nên che cả các bảng nổi phía dưới.
    const overlay = document.body.querySelector('[class*="inset-0"][class*="z-["]');
    expect(overlay).not.toBeNull();
    expect(arbitraryZ(overlay)).toBeGreaterThan(maxRoomZIndex());
  });

  it("Select (độ khó) render qua portal và z-[1200] nằm trên cả Dialog lẫn bảng nổi của phòng", async () => {
    render(
      <Room>
        <DifficultySelect value="easy" onChange={() => {}} />
      </Room>
    );
    await userEvent.setup().click(screen.getByRole("combobox", { name: "Độ khó" }));
    const listbox = await screen.findByRole("listbox");
    expect(screen.getByTestId("floating-panel").contains(listbox)).toBe(false);
    expect(arbitraryZ(listbox)).toBe(1200);
    expect(arbitraryZ(listbox)).toBeGreaterThan(1100);
    expect(arbitraryZ(listbox)).toBeGreaterThan(maxRoomZIndex());
  });
});
