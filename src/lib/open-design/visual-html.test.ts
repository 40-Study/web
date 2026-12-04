import { describe, expect, it } from "vitest";
import { visualSvgDataUri } from "./visual-html";

const decode = (uri: string | null) =>
  uri ? decodeURIComponent(uri.replace("data:image/svg+xml;charset=utf-8,", "")) : null;

describe("visualSvgDataUri", () => {
  it("lấy svg đầu tiên, thêm xmlns và giữ nguyên viewBox", () => {
    const uri = visualSvgDataUri('<div><svg viewBox="0 0 400 200"><circle r="5"/></svg></div>');
    expect(uri).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
    expect(decode(uri)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><circle r="5"/></svg>'
    );
  });

  it("suy viewBox từ width/height khi thiếu", () => {
    const svg = decode(visualSvgDataUri('<svg width="600px" height="300"><rect/></svg>'));
    expect(svg).toContain('viewBox="0 0 600 300"');
  });

  it("đưa khối style nằm ngoài svg vào trong ảnh", () => {
    const svg = decode(
      visualSvgDataUri('<style>.a{fill:red}</style><svg viewBox="0 0 10 10"><rect class="a"/></svg>')
    );
    expect(svg).toContain("<style>.a{fill:red}</style>");
    expect(svg!.indexOf("<style")).toBeGreaterThan(svg!.indexOf("<svg"));
  });

  it("từ chối mã không an toàn", () => {
    expect(visualSvgDataUri('<svg viewBox="0 0 1 1"><script>alert(1)</script></svg>')).toBeNull();
    expect(visualSvgDataUri('<svg viewBox="0 0 1 1" onload="x()"></svg>')).toBeNull();
    expect(visualSvgDataUri('<svg viewBox="0 0 1 1"><image href="https://e.com/a.png"/></svg>')).toBeNull();
  });

  it("trả về null khi không có svg hoặc không biết tỉ lệ khung", () => {
    expect(visualSvgDataUri("<div>chỉ có thẻ div</div>")).toBeNull();
    expect(visualSvgDataUri("<svg><rect/></svg>")).toBeNull();
    expect(visualSvgDataUri(undefined)).toBeNull();
  });
});
