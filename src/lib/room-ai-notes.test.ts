import { describe, expect, it } from "vitest";
import { parseAiNotes } from "./room-ai-notes";

describe("parseAiNotes", () => {
  it.each([
    ['{"ai_notes":"on"}', true],
    ['{"ai_notes":"ON","is_chat_enabled":true}', true],
    ['{"ai_notes":true}', true],
    ['{"ai_notes":"off"}', false],
    ['{"ai_notes":false}', false],
    ['{"whiteboard_locked":true}', false],
    ["not json", false],
    ["null", false],
    ["", false],
    [undefined, false],
  ])("%s -> %s", (metadata, expected) => {
    expect(parseAiNotes(metadata)).toBe(expected);
  });
});
