import type { SlideTheme, TeachingArtifact, TeachingSlide } from "./project";

const escapeHTML = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c
  );

export function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const themeColors: Record<SlideTheme, string> = {
  blue: "2563EB",
  ink: "162137",
  forest: "17684A",
  ocean: "0B1F33",
  sunset: "B4390B",
};

interface SlidePalette {
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  onAccent: string;
  line: string;
  dark: boolean;
}

const SLIDE_PALETTES: Record<SlideTheme, SlidePalette> = {
  blue: { bg: "FFFFFF", surface: "F1F5F9", ink: "0F172A", muted: "475569", accent: "2563EB", onAccent: "FFFFFF", line: "CBD5E1", dark: false },
  ink: { bg: "FFFFFF", surface: "F4F6FA", ink: "0F172A", muted: "475569", accent: "162137", onAccent: "FFFFFF", line: "CBD5E1", dark: false },
  forest: { bg: "FFFFFF", surface: "EEF5EF", ink: "14281D", muted: "4B5F52", accent: "17684A", onAccent: "FFFFFF", line: "C9DCCD", dark: false },
  ocean: { bg: "0B1F33", surface: "12304D", ink: "F1F5F9", muted: "9FB3C8", accent: "38BDF8", onAccent: "0B1F33", line: "1E4A6E", dark: true },
  sunset: { bg: "FFFBF5", surface: "FDEBD8", ink: "2B1A12", muted: "6B4F3F", accent: "B4390B", onAccent: "FFFFFF", line: "F1C9A5", dark: false },
};

const FORBIDDEN_VISUAL_RE =
  /(<\s*(script|iframe|object|embed|applet|form|link|meta|base)\b|\bon[a-z]+\s*=|javascript\s*:|vbscript\s*:|https?:\/\/)/i;

function renderSlideHTML(slide: TeachingSlide, index: number, total: number): string {
  if (slide.layout === "visual" && slide.visual_html && !FORBIDDEN_VISUAL_RE.test(slide.visual_html)) {
    return `<article class="visual"><div class="visual-canvas">${slide.visual_html}</div></article>`;
  }
  const items = slide.items ?? [];
  let body = "";
  if (slide.layout === "cards" && items.length > 0) {
    body = `<div class="cards">${items
      .map(
        (it) =>
          `<div class="card">${it.label ? `<span class="badge">${escapeHTML(it.label)}</span>` : ""}${it.title ? `<h3>${escapeHTML(it.title)}</h3>` : ""}${it.text ? `<p>${escapeHTML(it.text)}</p>` : ""}</div>`
      )
      .join("")}</div>`;
  } else if (slide.layout === "kpi" && items.length > 0) {
    body = `<div class="kpis">${items
      .map(
        (it) =>
          `<div class="kpi"><strong>${escapeHTML(it.value || it.title || "")}</strong><span>${escapeHTML(it.label || it.title || "")}</span>${it.note || it.text ? `<small>${escapeHTML(it.note || it.text || "")}</small>` : ""}</div>`
      )
      .join("")}</div>`;
  } else {
    body = `<ul>${slide.bullets.map((b) => `<li>${escapeHTML(b)}</li>`).join("")}</ul>`;
    if (slide.code?.content) {
      body += `<pre><code>${escapeHTML(slide.code.content)}</code></pre>`;
    }
  }
  const cls = slide.layout === "cover" || slide.layout === "section" ? "cover" : slide.layout;
  return `<article class="${cls}"><small>ForteX · ${index + 1}/${total}</small><h2>${escapeHTML(slide.title)}</h2>${slide.subtitle ? `<p>${escapeHTML(slide.subtitle)}</p>` : ""}${body}${slide.highlight ? `<blockquote>${escapeHTML(slide.highlight)}</blockquote>` : ""}</article>`;
}

export function buildTeachingHTML(
  artifact: Extract<TeachingArtifact, { kind: "slides" | "quiz" }>,
  theme: SlideTheme = "blue"
): string {
  const title = escapeHTML(artifact.title);
  const pal = SLIDE_PALETTES[theme] ?? SLIDE_PALETTES.blue;
  const color = `#${pal.accent}`;
  const css = `*{box-sizing:border-box}body{margin:0;background:#f1f5f9;color:#${pal.ink};font:18px/1.5 Arial,sans-serif}main{max-width:1100px;margin:auto;padding:24px}h1,h2{line-height:1.25}article,fieldset{background:#${pal.bg};border:1px solid #${pal.line};border-radius:16px;padding:40px;margin:24px 0}article{aspect-ratio:16/9;display:flex;flex-direction:column;justify-content:center;page-break-after:always;overflow:hidden}article.cover{background:${color};color:#${pal.onAccent}}article.visual{padding:0;background:#fff}article.visual .visual-canvas{width:100%;height:100%;overflow:hidden}article h2{font-size:36px;margin:8px 0}article li{font-size:22px;margin:10px 0}.cards,.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;margin-top:16px}.card,.kpi{background:#${pal.surface};border:1px solid #${pal.line};border-radius:12px;padding:18px}.kpi strong{display:block;font-size:38px;color:${color}}.badge{display:inline-block;font-size:12px;font-weight:700;color:${color};text-transform:uppercase}pre{background:#0f172a;color:#e2e8f0;padding:16px;border-radius:12px;overflow:auto;font-size:15px}blockquote{margin:16px 0 0;padding:14px 18px;border-radius:12px;background:${color};color:#${pal.onAccent};font-weight:600}small{opacity:.7}button{background:${color};color:#${pal.onAccent};border:0;border-radius:10px;padding:12px 20px;cursor:pointer}label{display:block;padding:12px;border:1px solid #e2e8f0;border-radius:10px;margin:8px 0}p.result{font-weight:bold;color:${color}}.feedback{color:#475569}.correct{background:#dcfce7}.wrong{background:#fee2e2}@media(max-width:600px){main{padding:12px}article,fieldset{padding:24px}article{aspect-ratio:auto;min-height:300px}article h2{font-size:26px}article li{font-size:18px}}@media print{body{background:white}main{max-width:none;padding:0}article{margin:0;border:0;border-radius:0}button,.hint{display:none}}`;
  let content = "",
    script = "";
  if (artifact.kind === "slides")
    content = artifact.slides.map((s, i) => renderSlideHTML(s, i, artifact.slides.length)).join("");
  else {
    // ui-primitives-ignore: HTML độc lập xuất ra tệp/iframe sandbox (không chạy trong app, không có React hay shadcn)
    content = `<p class="hint">Bản luyện tập offline · đáp án nằm trong file này, không dùng làm đề thi bảo mật.</p><form id="quiz">${artifact.questions.map((q, i) => `<fieldset><legend>Câu ${i + 1}</legend><h2>${escapeHTML(q.question)}</h2>${q.options.map((o, j) => `<label id="o-${i}-${j}"><input required type="radio" name="q${i}" value="${j}"> ${String.fromCharCode(65 + j)}. ${escapeHTML(o)}</label>`).join("")}<p class="feedback" id="f-${i}" hidden></p></fieldset>`).join("")}<button type="submit">Nộp bài</button> <button type="reset">Làm lại</button><p role="status" class="result" id="result"></p></form>`;
    const questions = JSON.stringify(artifact.questions).replace(/</g, "\\u003c");
    script = `const questions=${questions};const form=document.getElementById('quiz');form.addEventListener('submit',event=>{event.preventDefault();let score=0;questions.forEach((q,i)=>{const selected=Number(new FormData(form).get('q'+i));if(selected===q.correct_answer)score++;q.options.forEach((_,j)=>{const label=document.getElementById('o-'+i+'-'+j);label.className=j===q.correct_answer?'correct':selected===j?'wrong':'';});const feedback=document.getElementById('f-'+i);feedback.hidden=false;feedback.textContent='Đáp án '+String.fromCharCode(65+q.correct_answer)+'. '+q.explanation;});document.getElementById('result').textContent='Kết quả: '+score+'/'+questions.length+' câu đúng';});form.addEventListener('reset',()=>{document.querySelectorAll('.correct,.wrong').forEach(n=>n.className='');document.querySelectorAll('.feedback').forEach(n=>n.hidden=true);document.getElementById('result').textContent='';});`;
  }
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'"><title>${title}</title><style>${css}</style></head><body><main><h1>${title}</h1>${content}</main>${script ? `<script>${script}</script>` : ""}</body></html>`;
}

/** Chuyển inline <svg> trong visual_html thành data:image/png để nhúng trực tiếp vào PowerPoint sắc nét. */
async function rasterizeInlineSvg(html: string): Promise<string | null> {
  if (typeof document === "undefined" || typeof Image === "undefined") return null;
  const match = html.match(/<svg\b[\s\S]*?<\/svg>/i);
  if (!match) return null;
  let svg = match[0];
  if (!/xmlns=/.test(svg)) svg = svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 1280;
        canvas.height = 720;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(null);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const ratio = Math.min(1160 / (img.width || 1160), 600 / (img.height || 600));
        const dw = (img.width || 1160) * ratio;
        const dh = (img.height || 600) * ratio;
        ctx.drawImage(img, (1280 - dw) / 2, (720 - dh) / 2, dw, dh);
        resolve(canvas.toDataURL("image/png"));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export async function exportPowerPoint(
  artifact: Extract<TeachingArtifact, { kind: "slides" }>,
  theme: SlideTheme
) {
  const { default: PptxGenJS } = await import("pptxgenjs");
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = "ForteX";
  pptx.subject = "Bản nháp bài giảng";
  pptx.title = artifact.title;
  pptx.theme = { headFontFace: "Arial", bodyFontFace: "Arial" };
  const pal = SLIDE_PALETTES[theme] ?? SLIDE_PALETTES.blue;

  for (let i = 0; i < artifact.slides.length; i += 1) {
    const source = artifact.slides[i];
    const slide = pptx.addSlide();
    const isHero = source.layout === "cover" || source.layout === "section";
    const bg = isHero ? pal.accent : pal.bg;
    const fg = isHero ? pal.onAccent : pal.ink;
    const muted = isHero ? pal.onAccent : pal.muted;
    slide.background = { color: bg };

    slide.addText(`ForteX · ${String(i + 1).padStart(2, "0")}/${String(artifact.slides.length).padStart(2, "0")}`, {
      x: 0.7,
      y: 0.32,
      w: 11.9,
      h: 0.25,
      fontSize: 10,
      color: muted,
      fontFace: "Arial",
    });

    if (source.layout === "cover") {
      slide.addShape(pptx.ShapeType.rect, { x: 0.7, y: 2.0, w: 0.9, h: 0.08, fill: { color: fg } });
      slide.addText(source.title, {
        x: 0.7,
        y: 2.3,
        w: 11.4,
        h: 1.6,
        fontSize: source.title.length > 60 ? 34 : 44,
        bold: true,
        color: fg,
        fontFace: "Arial",
        fit: "shrink",
      });
      if (source.subtitle) {
        slide.addText(source.subtitle, {
          x: 0.7,
          y: 4.1,
          w: 10.8,
          h: 0.9,
          fontSize: 20,
          color: fg,
          fontFace: "Arial",
          fit: "shrink",
        });
      }
      if (source.highlight) {
        slide.addText(source.highlight, {
          x: 0.7,
          y: 5.5,
          w: 11.4,
          h: 0.65,
          fontSize: 15,
          color: pal.accent,
          fill: { color: pal.onAccent },
          bold: true,
          fontFace: "Arial",
          margin: 0.12,
        });
      }
      slide.addNotes(source.notes);
      continue;
    }

    if (source.layout === "section") {
      slide.addText(source.highlight || String(i + 1).padStart(2, "0"), {
        x: 0.7,
        y: 1.8,
        w: 3,
        h: 1.2,
        fontSize: 54,
        bold: true,
        color: fg,
        transparency: 55,
        fontFace: "Arial",
      });
      slide.addText(source.title, {
        x: 0.7,
        y: 3.0,
        w: 11.4,
        h: 1.2,
        fontSize: 38,
        bold: true,
        color: fg,
        fontFace: "Arial",
        fit: "shrink",
      });
      if (source.subtitle) {
        slide.addText(source.subtitle, {
          x: 0.7,
          y: 4.35,
          w: 10.6,
          h: 0.85,
          fontSize: 19,
          color: fg,
          fontFace: "Arial",
        });
      }
      slide.addNotes(source.notes);
      continue;
    }

    if (source.layout === "statement") {
      slide.addShape(pptx.ShapeType.rect, { x: 6.1, y: 1.65, w: 1.1, h: 0.08, fill: { color: pal.accent } });
      slide.addText(`“${source.title}”`, {
        x: 1.1,
        y: 2.1,
        w: 11.1,
        h: 2.4,
        fontSize: 32,
        bold: true,
        align: "center",
        valign: "middle",
        color: fg,
        fontFace: "Arial",
        fit: "shrink",
      });
      if (source.subtitle) {
        slide.addText(source.subtitle, {
          x: 1.5,
          y: 4.75,
          w: 10.3,
          h: 0.8,
          fontSize: 18,
          align: "center",
          color: muted,
          fontFace: "Arial",
        });
      }
      slide.addNotes(source.notes);
      continue;
    }

    // Header chuẩn FileZ với thanh nhấn trái
    slide.addShape(pptx.ShapeType.rect, { x: 0.7, y: 0.82, w: 0.09, h: source.subtitle ? 1.1 : 0.72, fill: { color: pal.accent } });
    slide.addText(source.title, {
      x: 0.95,
      y: 0.78,
      w: 11.6,
      h: 0.75,
      fontSize: source.title.length > 70 ? 24 : 30,
      bold: true,
      color: fg,
      fontFace: "Arial",
      margin: 0,
      fit: "shrink",
    });
    if (source.subtitle) {
      slide.addText(source.subtitle, {
        x: 0.95,
        y: 1.52,
        w: 11.6,
        h: 0.45,
        fontSize: 15,
        color: muted,
        fontFace: "Arial",
        margin: 0,
        fit: "shrink",
      });
    }

    const bodyTop = source.subtitle ? 2.15 : 1.78;
    const bodyH = source.highlight ? 3.9 : 4.95;
    const items = source.items ?? [];

    if (source.layout === "visual" && source.visual_html && !FORBIDDEN_VISUAL_RE.test(source.visual_html)) {
      const png = await rasterizeInlineSvg(source.visual_html);
      if (png) {
        slide.addImage({ data: png, x: 0.7, y: bodyTop, w: 11.9, h: bodyH, sizing: { type: "contain", w: 11.9, h: bodyH } });
      } else {
        source.bullets.forEach((b, j) =>
          slide.addText(`•  ${b}`, {
            x: 0.85,
            y: bodyTop + j * 0.65,
            w: 11.6,
            h: 0.58,
            fontSize: 18,
            color: fg,
            fontFace: "Arial",
            fit: "shrink",
          })
        );
      }
    } else if (source.layout === "cards" && items.length > 0) {
      const cols = items.length <= 2 ? 2 : items.length === 4 ? 2 : 3;
      const rows = Math.ceil(items.length / cols);
      const gap = 0.25;
      const cardW = (11.9 - gap * (cols - 1)) / cols;
      const cardH = (bodyH - gap * (rows - 1)) / rows;
      items.forEach((it, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const cx = 0.7 + col * (cardW + gap);
        const cy = bodyTop + row * (cardH + gap);
        slide.addShape(pptx.ShapeType.roundRect, {
          x: cx,
          y: cy,
          w: cardW,
          h: cardH,
          fill: { color: pal.surface },
          line: { color: pal.line, pt: 1 },
          rectRadius: 0.12,
        });
        const lines: string[] = [];
        if (it.label) lines.push(it.label.toUpperCase());
        if (it.title) lines.push(it.title);
        if (it.text) lines.push(it.text);
        slide.addText(
          [
            ...(it.label ? [{ text: `${it.label.toUpperCase()}\n`, options: { fontSize: 10, bold: true, color: pal.accent } }] : []),
            ...(it.title ? [{ text: `${it.title}\n`, options: { fontSize: 17, bold: true, color: fg } }] : []),
            ...(it.text ? [{ text: it.text, options: { fontSize: 14, color: muted } }] : []),
          ],
          { x: cx + 0.2, y: cy + 0.16, w: cardW - 0.4, h: cardH - 0.32, fontFace: "Arial", valign: "top", fit: "shrink" }
        );
        void lines;
      });
    } else if (source.layout === "kpi" && items.length > 0) {
      const cols = Math.min(items.length, 4);
      const gap = 0.28;
      const tileW = (11.9 - gap * (cols - 1)) / cols;
      items.slice(0, 4).forEach((it, idx) => {
        const tx = 0.7 + idx * (tileW + gap);
        slide.addShape(pptx.ShapeType.roundRect, {
          x: tx,
          y: bodyTop + 0.3,
          w: tileW,
          h: Math.min(bodyH - 0.5, 3.2),
          fill: { color: pal.surface },
          line: { color: pal.line, pt: 1 },
          rectRadius: 0.14,
        });
        slide.addText(
          [
            { text: `${it.value || it.title}\n`, options: { fontSize: 34, bold: true, color: pal.accent } },
            { text: `${it.label || it.title}\n`, options: { fontSize: 16, bold: true, color: fg } },
            ...(it.note || it.text ? [{ text: it.note || it.text, options: { fontSize: 13, color: muted } }] : []),
          ],
          { x: tx + 0.22, y: bodyTop + 0.5, w: tileW - 0.44, h: Math.min(bodyH - 0.8, 2.8), fontFace: "Arial", valign: "middle", fit: "shrink" }
        );
      });
    } else if (source.layout === "split" || source.code) {
      const colW = 5.75;
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.7,
        y: bodyTop,
        w: colW,
        h: bodyH,
        fill: { color: pal.surface },
        line: { color: pal.line, pt: 1 },
        rectRadius: 0.12,
      });
      if (source.code) {
        slide.addText(
          source.bullets.map((b, j) => `${j + 1}.  ${b}`).join("\n\n"),
          { x: 0.95, y: bodyTop + 0.2, w: colW - 0.5, h: bodyH - 0.4, fontSize: 16, color: fg, fontFace: "Arial", valign: "top", fit: "shrink" }
        );
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 6.85,
          y: bodyTop,
          w: colW,
          h: bodyH,
          fill: { color: "0F172A" },
          rectRadius: 0.12,
        });
        slide.addText(source.code.content, {
          x: 7.05,
          y: bodyTop + 0.22,
          w: colW - 0.4,
          h: bodyH - 0.44,
          fontSize: 12,
          color: "E2E8F0",
          fontFace: "Courier New",
          valign: "top",
          fit: "shrink",
        });
      } else if (items.length >= 2) {
        items.slice(0, 2).forEach((it, c) => {
          const cx = c === 0 ? 0.7 : 6.85;
          if (c === 1) {
            slide.addShape(pptx.ShapeType.roundRect, {
              x: cx,
              y: bodyTop,
              w: colW,
              h: bodyH,
              fill: { color: pal.surface },
              line: { color: pal.line, pt: 1 },
              rectRadius: 0.12,
            });
          }
          slide.addText(
            [
              ...(it.title ? [{ text: `${it.title}\n\n`, options: { fontSize: 19, bold: true, color: pal.accent } }] : []),
              { text: it.text || "", options: { fontSize: 16, color: fg } },
            ],
            { x: cx + 0.25, y: bodyTop + 0.25, w: colW - 0.5, h: bodyH - 0.5, fontFace: "Arial", valign: "top", fit: "shrink" }
          );
        });
      } else {
        const half = Math.ceil(source.bullets.length / 2);
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 6.85,
          y: bodyTop,
          w: colW,
          h: bodyH,
          fill: { color: pal.surface },
          line: { color: pal.line, pt: 1 },
          rectRadius: 0.12,
        });
        [source.bullets.slice(0, half), source.bullets.slice(half)].forEach((col, c) => {
          slide.addText(col.map((b) => `•  ${b}`).join("\n\n"), {
            x: (c === 0 ? 0.7 : 6.85) + 0.25,
            y: bodyTop + 0.25,
            w: colW - 0.5,
            h: bodyH - 0.5,
            fontSize: 17,
            color: fg,
            fontFace: "Arial",
            valign: "top",
            fit: "shrink",
          });
        });
      }
    } else if (source.layout === "summary") {
      const cols = 2;
      const rows = Math.max(1, Math.ceil(source.bullets.length / cols));
      const gap = 0.24;
      const cardW = (11.9 - gap) / 2;
      const cardH = Math.min(1.35, (bodyH - gap * (rows - 1)) / rows);
      source.bullets.forEach((b, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const cx = 0.7 + col * (cardW + gap);
        const cy = bodyTop + row * (cardH + gap);
        slide.addShape(pptx.ShapeType.roundRect, {
          x: cx,
          y: cy,
          w: cardW,
          h: cardH,
          fill: { color: pal.surface },
          line: { color: pal.line, pt: 1 },
          rectRadius: 0.12,
        });
        slide.addText(`✓  ${b}`, {
          x: cx + 0.2,
          y: cy + 0.14,
          w: cardW - 0.4,
          h: cardH - 0.28,
          fontSize: 16,
          color: fg,
          fontFace: "Arial",
          valign: "middle",
          fit: "shrink",
        });
      });
    } else {
      source.bullets.forEach((b, j) => {
        const y = bodyTop + j * Math.min(0.72, bodyH / Math.max(source.bullets.length, 1));
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 0.7,
          y: y + 0.06,
          w: 0.36,
          h: 0.36,
          fill: { color: pal.accent },
          rectRadius: 0.08,
        });
        slide.addText(String(j + 1), {
          x: 0.7,
          y: y + 0.06,
          w: 0.36,
          h: 0.36,
          fontSize: 12,
          bold: true,
          color: pal.onAccent,
          align: "center",
          valign: "middle",
          fontFace: "Arial",
        });
        slide.addText(b, {
          x: 1.22,
          y,
          w: 11.3,
          h: 0.56,
          fontSize: 18,
          color: fg,
          fontFace: "Arial",
          margin: 0,
          fit: "shrink",
        });
      });
    }

    if (source.highlight) {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.7,
        y: 6.3,
        w: 11.9,
        h: 0.68,
        fill: { color: pal.accent },
        rectRadius: 0.12,
      });
      slide.addText(source.highlight, {
        x: 0.92,
        y: 6.32,
        w: 11.46,
        h: 0.64,
        fontSize: 15,
        bold: true,
        color: pal.onAccent,
        fontFace: "Arial",
        valign: "middle",
        fit: "shrink",
      });
    }
    slide.addNotes(source.notes);
  }
  await pptx.writeFile({ fileName: `fortex-slides-${Date.now()}.pptx` });
}
