/** Mã HTML/SVG nội tuyến do AI viết cho slide "visual": bị loại nếu có script, iframe, sự kiện on*, liên kết ngoài... */
export const FORBIDDEN_VISUAL_RE =
  /(<\s*(script|iframe|object|embed|applet|form|link|meta|base)\b|\bon[a-z]+\s*=|javascript\s*:|vbscript\s*:|https?:\/\/)/i;

const SVG_ELEMENT = /<svg\b[^>]*>[\s\S]*<\/svg\s*>/i;
const SVG_OPEN_TAG = /^<svg\b[^>]*>/i;
const STYLE_BLOCK = /<style\b[^>]*>[\s\S]*?<\/style\s*>/gi;

function numericAttr(tag: string, name: string): number | null {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*["']?\\s*([0-9.]+)\\s*(?:px)?\\s*["']?[\\s/>]`, "i"));
  const n = m ? Number(m[1]) : NaN;
  return n > 0 ? n : null;
}

/**
 * Ảnh xem trước tĩnh cho slide visual: lấy `<svg>` đầu tiên (kèm các khối `<style>` đi cùng), thêm xmlns/viewBox rồi
 * trả về data URI để vẽ bằng `<img>` — ảnh SVG không chạy script và không tải tài nguyên ngoài, nên không cần iframe.
 * Trả về null khi mã không an toàn, không có SVG, hoặc không suy ra được tỉ lệ khung.
 */
export function visualSvgDataUri(html: string | undefined | null): string | null {
  if (!html || FORBIDDEN_VISUAL_RE.test(html)) return null;
  const svg = html.match(SVG_ELEMENT)?.[0];
  if (!svg) return null;
  const open = svg.match(SVG_OPEN_TAG)![0];
  let tag = open;
  if (!/\sxmlns\s*=/.test(tag)) tag = tag.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  if (!/\sviewBox\s*=/i.test(tag)) {
    const w = numericAttr(open, "width");
    const h = numericAttr(open, "height");
    if (!w || !h) return null;
    tag = tag.replace(/^<svg\b/i, `<svg viewBox="0 0 ${w} ${h}"`);
  }
  const styles = (html.slice(0, html.indexOf(svg)).match(STYLE_BLOCK) ?? []).join("");
  const markup = tag + styles + svg.slice(open.length);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
}
