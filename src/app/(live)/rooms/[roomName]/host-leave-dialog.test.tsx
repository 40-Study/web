import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HostLeaveDialog } from "./host-leave-dialog";

const end = vi.fn();
const leaveOnly = vi.fn();
const ended = vi.fn();
const openChange = vi.fn();

function renderDialog() {
  return render(
    <HostLeaveDialog open onOpenChange={openChange} onEndSession={end} onLeaveOnly={leaveOnly} onEnded={ended} />
  );
}

beforeEach(() => {
  for (const f of [end, leaveOnly, ended, openChange]) f.mockReset();
  end.mockResolvedValue(undefined);
});

describe("HostLeaveDialog", () => {
  it("offers end session, leave only and cancel; nothing happens until a choice is made", () => {
    renderDialog();
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    for (const name of ["Kết thúc buổi học", "Chỉ rời phòng", "Huỷ"]) expect(screen.getByRole("button", { name })).toBeTruthy();
    expect(end).not.toHaveBeenCalled();
    expect(leaveOnly).not.toHaveBeenCalled();
  });

  it("'Chỉ rời phòng' leaves without ending the session", () => {
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Chỉ rời phòng" }));
    expect(leaveOnly).toHaveBeenCalledTimes(1);
    expect(end).not.toHaveBeenCalled();
  });

  it("'Kết thúc buổi học' ends the session, then leaves; a double click ends it once", async () => {
    let release!: () => void;
    end.mockReturnValueOnce(new Promise<void>((r) => (release = r)));
    renderDialog();
    const button = screen.getByRole("button", { name: "Kết thúc buổi học" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(end).toHaveBeenCalledTimes(1);
    expect(ended).not.toHaveBeenCalled();
    release();
    await waitFor(() => expect(ended).toHaveBeenCalledTimes(1));
    expect(leaveOnly).not.toHaveBeenCalled();
  });

  it("when ending fails it stays open with the error and allows a retry or leaving only", async () => {
    end.mockRejectedValueOnce(new Error("boom"));
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Kết thúc buổi học" }));
    expect((await screen.findByRole("alert")).textContent).toBeTruthy();
    expect(ended).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Kết thúc buổi học" }));
    await waitFor(() => expect(ended).toHaveBeenCalledTimes(1));
    expect(end).toHaveBeenCalledTimes(2);
  });

  it("'Huỷ' closes the dialog and does nothing else", () => {
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Huỷ" }));
    expect(openChange).toHaveBeenCalledWith(false);
    expect(end).not.toHaveBeenCalled();
    expect(leaveOnly).not.toHaveBeenCalled();
  });
});
