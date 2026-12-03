import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { roomAiNotesService } from "@/services/study-attention.service";
import { RoomAiNotesToggle } from "./room-ai-notes-toggle";

describe("RoomAiNotesToggle", () => {
  beforeEach(() => {
    vi.spyOn(roomAiNotesService, "get").mockResolvedValue(false);
  });

  it("loads the current state and posts the new one on click", async () => {
    const set = vi.spyOn(roomAiNotesService, "set").mockResolvedValue(true);
    render(<RoomAiNotesToggle roomName="room-1" enabledFromRoom={false} />);
    const toggle = screen.getByRole("switch");
    await waitFor(() => expect(roomAiNotesService.get).toHaveBeenCalledWith("room-1"));
    expect((toggle as HTMLInputElement).checked).toBe(false);
    fireEvent.click(toggle);
    await waitFor(() => expect((toggle as HTMLInputElement).checked).toBe(true));
    expect(set).toHaveBeenCalledWith("room-1", true);
  });

  it("follows the room metadata value and turns it off again", async () => {
    const set = vi.spyOn(roomAiNotesService, "set").mockResolvedValue(false);
    const { rerender } = render(<RoomAiNotesToggle roomName="r" enabledFromRoom={false} />);
    rerender(<RoomAiNotesToggle roomName="r" enabledFromRoom />);
    const toggle = screen.getByRole("switch") as HTMLInputElement;
    await waitFor(() => expect(toggle.checked).toBe(true));
    fireEvent.click(toggle);
    await waitFor(() => expect(set).toHaveBeenCalledWith("r", false));
    await waitFor(() => expect(toggle.checked).toBe(false));
  });

  it("keeps the old state and shows an error when the call fails", async () => {
    vi.spyOn(roomAiNotesService, "set").mockRejectedValue(new Error("403"));
    render(<RoomAiNotesToggle roomName="r" enabledFromRoom={false} />);
    fireEvent.click(screen.getByRole("switch"));
    expect((await screen.findByRole("alert")).textContent).toContain("Chưa đổi được");
    expect((screen.getByRole("switch") as HTMLInputElement).checked).toBe(false);
  });
});
