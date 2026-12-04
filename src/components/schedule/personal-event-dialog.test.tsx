import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PersonalEvent } from "@/services/personal-event.service";

const svc = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn(), delete: vi.fn() }));
vi.mock("@/services/personal-event.service", () => ({ personalEventService: svc }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { PersonalEventDialog } from "./personal-event-dialog";

const saved: PersonalEvent = {
  id: "e1",
  user_id: "u1",
  title: "Nhắc tôi nộp báo cáo",
  description: "bản cuối",
  start_time: "2026-12-05T20:00:00+07:00",
  end_time: "2026-12-05T21:00:00+07:00",
  is_all_day: false,
  reminder_minutes: 15,
  created_at: "",
  updated_at: "",
};

function renderDialog(props: Partial<React.ComponentProps<typeof PersonalEventDialog>> = {}) {
  const onOpenChange = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
      <PersonalEventDialog open onOpenChange={onOpenChange} {...props} />
    </QueryClientProvider>
  );
  return onOpenChange;
}

beforeEach(() => {
  for (const f of Object.values(svc)) f.mockReset();
  svc.create.mockResolvedValue(saved);
  svc.update.mockResolvedValue(saved);
  svc.delete.mockResolvedValue({});
});

describe("PersonalEventDialog", () => {
  it("opens an existing event with its saved values", () => {
    renderDialog({ event: saved });
    expect((screen.getByLabelText("Tiêu đề") as HTMLInputElement).value).toBe("Nhắc tôi nộp báo cáo");
    expect((screen.getByLabelText("Ngày") as HTMLInputElement).value).toBe("2026-12-05");
    expect((screen.getByLabelText("Bắt đầu") as HTMLInputElement).value).toBe("20:00");
    expect((screen.getByLabelText("Ghi chú") as HTMLTextAreaElement).value).toBe("bản cuối");
  });

  it("edits through the service and closes", async () => {
    const onOpenChange = renderDialog({ event: saved });
    fireEvent.change(screen.getByLabelText("Tiêu đề"), { target: { value: "Nộp báo cáo sớm" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(svc.update).toHaveBeenCalled());
    expect(svc.update.mock.calls[0][0]).toBe("e1");
    expect(svc.update.mock.calls[0][1]).toMatchObject({
      title: "Nộp báo cáo sớm",
      start_time: "2026-12-05T20:00:00+07:00",
      end_time: "2026-12-05T21:00:00+07:00",
    });
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("refuses an end time before the start without calling the service", async () => {
    renderDialog({ event: saved });
    fireEvent.change(screen.getByLabelText("Kết thúc"), { target: { value: "19:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Giờ kết thúc phải sau giờ bắt đầu");
    expect(svc.update).not.toHaveBeenCalled();
  });

  it("deleting asks first, then calls the service", async () => {
    const onOpenChange = renderDialog({ event: saved });
    fireEvent.click(screen.getByRole("button", { name: "Xoá" }));
    expect(svc.delete).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Xoá việc" }));
    await waitFor(() => expect(svc.delete).toHaveBeenCalledWith("e1"));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("adds a new event on the chosen day", async () => {
    renderDialog({ event: null, defaultDate: new Date(2026, 11, 7), defaultHour: 14 });
    expect(screen.queryByRole("button", { name: "Xoá" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Tiêu đề"), { target: { value: "Họp phụ huynh" } });
    fireEvent.click(screen.getByRole("button", { name: "Thêm vào lịch" }));
    await waitFor(() => expect(svc.create).toHaveBeenCalled());
    expect(svc.create.mock.calls[0][0]).toMatchObject({
      title: "Họp phụ huynh",
      start_time: "2026-12-07T14:00:00+07:00",
      end_time: "2026-12-07T15:00:00+07:00",
      reminder_minutes: 15,
    });
  });

  it("a multi-day event only edits text and keeps its times", async () => {
    renderDialog({ event: { ...saved, end_time: "2026-12-06T10:00:00+07:00" } });
    expect((screen.getByLabelText("Ngày") as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(svc.update).toHaveBeenCalled());
    expect(svc.update.mock.calls[0][1]).not.toHaveProperty("start_time");
  });
});
