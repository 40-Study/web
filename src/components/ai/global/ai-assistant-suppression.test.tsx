import { render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useAiAssistantSuppressionStore, useSuppressAiAssistant } from "./ai-assistant-suppression";

function Graded({ active }: { active: boolean }) {
  useSuppressAiAssistant(active);
  return null;
}

const count = () => useAiAssistantSuppressionStore.getState().count;
afterEach(() => useAiAssistantSuppressionStore.setState({ count: 0 }));

describe("useSuppressAiAssistant", () => {
  it("giữ khi active, nhả khi hết active hoặc bị gỡ", () => {
    const { rerender, unmount } = render(<Graded active={false} />);
    expect(count()).toBe(0);
    rerender(<Graded active />);
    expect(count()).toBe(1);
    rerender(<Graded active={false} />);
    expect(count()).toBe(0);
    rerender(<Graded active />);
    unmount();
    expect(count()).toBe(0);
  });

  it("hai lớp làm bài chồng nhau: đóng một lớp vẫn còn bị ẩn", () => {
    const a = render(<Graded active />);
    const b = render(<Graded active />);
    expect(count()).toBe(2);
    a.unmount();
    expect(count()).toBe(1);
    b.unmount();
    expect(count()).toBe(0);
  });
});
