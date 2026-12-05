/** Room-wide AI note-taking flag in the LiveKit room metadata (`ai_notes`: "on" | "off"), read-only here. */
export function parseAiNotes(metadata: string | undefined | null): boolean {
  if (!metadata) return false;
  try {
    const value = (JSON.parse(metadata) as { ai_notes?: unknown } | null)?.ai_notes;
    return value === true || (typeof value === "string" && value.toLowerCase() === "on");
  } catch {
    return false;
  }
}
