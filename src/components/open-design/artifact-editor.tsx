"use client";
import { CheckCircle2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { TeachingArtifact, TeachingSlide } from "@/lib/open-design/project";
import { Label } from "@/components/ui/label";
/** Giá trị đại diện cho "chưa đặt": SelectItem không nhận chuỗi rỗng. */
const UNSET = "__unset__";
export function ArtifactEditor({
  artifact,
  onChange,
  slideIndex,
  onSlideIndexChange,
  disabled = false,
}: {
  /** Slide và trắc nghiệm; dàn ý, bài đọc, bài tập lập trình dùng LessonPartEditor. */
  artifact: Extract<TeachingArtifact, { kind: "slides" | "quiz" }>;
  onChange: (a: TeachingArtifact) => void;
  slideIndex: number;
  onSlideIndexChange: (i: number) => void;
  disabled?: boolean;
}) {
  function updateSlide(patch: Partial<TeachingSlide>) {
    if (artifact.kind === "slides")
      onChange({
        ...artifact,
        slides: artifact.slides.map((s, i) => (i === slideIndex ? { ...s, ...patch } : s)),
      });
  }
  return (
    <fieldset disabled={disabled} className="space-y-5 p-4 sm:p-6">
      <div>
        <Label className="mb-2 block text-sm font-semibold" htmlFor="artifact-title">
          Tên {artifact.kind === "slides" ? "bộ slide" : "bài trắc nghiệm"}
        </Label>
        <Input
          id="artifact-title"
          maxLength={160}
          value={artifact.title}
          onChange={(e) => onChange({ ...artifact, title: e.target.value })}
        />
      </div>
      {artifact.kind === "slides" ? (
        (() => {
          const slide = artifact.slides[slideIndex];
          if (!slide) return null;
          return (
            <div className="space-y-4 rounded-card border bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">Chỉnh sửa slide {slideIndex + 1}</h3>
                <Button
                  type="button"
                  variant="destructiveGhost"
                  size="sm"
                  disabled={artifact.slides.length === 1}
                  onClick={() => {
                    onChange({
                      ...artifact,
                      slides: artifact.slides.filter((_, i) => i !== slideIndex),
                    });
                    onSlideIndexChange(Math.max(0, slideIndex - 1));
                  }}
                >
                  Xoá slide
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={artifact.slides.length >= 20}
                  onClick={() => {
                    const slides = [...artifact.slides];
                    slides.splice(slideIndex + 1, 0, { ...slide, bullets: [...slide.bullets] });
                    onChange({ ...artifact, slides });
                    onSlideIndexChange(slideIndex + 1);
                  }}
                >
                  Nhân đôi slide
                </Button>
                {([-1, 1] as const).map((direction) => (
                  <Button
                    key={direction}
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={
                      slideIndex + direction < 0 || slideIndex + direction >= artifact.slides.length
                    }
                    onClick={() => {
                      const target = slideIndex + direction;
                      const slides = [...artifact.slides];
                      [slides[slideIndex], slides[target]] = [slides[target], slides[slideIndex]];
                      onChange({ ...artifact, slides });
                      onSlideIndexChange(target);
                    }}
                  >
                    {direction === -1 ? "Chuyển slide lên" : "Chuyển slide xuống"}
                  </Button>
                ))}
              </div>
              <Label className="block text-sm">
                Tiêu đề slide
                <Input
                  aria-label="Tiêu đề slide"
                  maxLength={140}
                  value={slide.title}
                  onChange={(e) => updateSlide({ title: e.target.value })}
                  className="mt-2"
                />
              </Label>
              <Label className="block text-sm">
                Mô tả ngắn
                <Textarea
                  aria-label="Mô tả ngắn"
                  maxLength={320}
                  value={slide.subtitle}
                  onChange={(e) => updateSlide({ subtitle: e.target.value })}
                  className="mt-2 min-h-0 resize-y"
                  rows={2}
                />
              </Label>
              <div className="block text-sm">
                <span className="block">Bố cục</span>
                <div className="mt-2">
                  <Select
                    value={slide.layout}
                    onValueChange={(value) =>
                      updateSlide({ layout: value as TeachingSlide["layout"] })
                    }
                  >
                    <SelectTrigger aria-label="Bố cục slide" className="bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cover">Trang bìa</SelectItem>
                      <SelectItem value="section">Ngăn phần</SelectItem>
                      <SelectItem value="content">Nội dung</SelectItem>
                      <SelectItem value="split">Hai cột</SelectItem>
                      <SelectItem value="cards">Thẻ song song</SelectItem>
                      <SelectItem value="kpi">Chỉ số nổi bật</SelectItem>
                      <SelectItem value="statement">Phát biểu trọng tâm</SelectItem>
                      <SelectItem value="visual">Trực quan (HTML/SVG)</SelectItem>
                      <SelectItem value="summary">Tổng kết</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <p className="mb-2 text-sm">Ý chính (tối đa 6)</p>
                {slide.bullets.map((b, i) => (
                  <div key={i} className="mb-2 flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <Input
                        aria-label={`Ý chính ${i + 1}`}
                        maxLength={240}
                        value={b}
                        onChange={(e) =>
                          updateSlide({
                            bullets: slide.bullets.map((v, j) => (j === i ? e.target.value : v)),
                          })
                        }
                      />
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Xoá ý ${i + 1}`}
                      onClick={() =>
                        updateSlide({ bullets: slide.bullets.filter((_, j) => j !== i) })
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={slide.bullets.length >= 6}
                  onClick={() => updateSlide({ bullets: [...slide.bullets, "Ý chính mới"] })}
                >
                  Thêm ý chính
                </Button>
              </div>
              <Label className="block text-sm">
                Ghi nhớ (khối nhấn trên slide)
                <Input
                  aria-label="Ghi nhớ"
                  maxLength={300}
                  value={slide.highlight ?? ""}
                  placeholder="Ý cốt lõi, công thức hoặc ví dụ đắt giá (tuỳ chọn)"
                  onChange={(e) => updateSlide({ highlight: e.target.value || undefined })}
                  className="mt-2"
                />
              </Label>
              {(slide.layout === "cards" ||
                slide.layout === "kpi" ||
                (slide.items && slide.items.length > 0)) && (
                <div className="space-y-2">
                  <p className="text-sm font-medium">
                    {slide.layout === "kpi"
                      ? "Các chỉ số nổi bật (tối đa 6)"
                      : "Các thẻ nội dung (tối đa 6)"}
                  </p>
                  {(slide.items ?? []).map((item, idx) => (
                    <div key={idx} className="space-y-2 rounded-lg border border-border p-3">
                      <div className="flex items-center gap-2">
                        {slide.layout === "kpi" ? (
                          <div className="min-w-0 flex-1">
                            <Input
                              aria-label={`Giá trị chỉ số ${idx + 1}`}
                              maxLength={40}
                              placeholder="Giá trị (vd: 95%, O(log n))"
                              value={item.value ?? ""}
                              onChange={(e) =>
                                updateSlide({
                                  items: (slide.items ?? []).map((it, j) =>
                                    j === idx ? { ...it, value: e.target.value } : it
                                  ),
                                })
                              }
                            />
                          </div>
                        ) : (
                          <div className="min-w-0 flex-1">
                            <Input
                              aria-label={`Tiêu đề thẻ ${idx + 1}`}
                              maxLength={120}
                              placeholder="Tiêu đề thẻ"
                              value={item.title ?? ""}
                              onChange={(e) =>
                                updateSlide({
                                  items: (slide.items ?? []).map((it, j) =>
                                    j === idx ? { ...it, title: e.target.value } : it
                                  ),
                                })
                              }
                            />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <Input
                            aria-label={`Nhãn mục ${idx + 1}`}
                            maxLength={60}
                            placeholder={slide.layout === "kpi" ? "Tên chỉ số" : "Nhãn (tuỳ chọn)"}
                            value={item.label ?? ""}
                            onChange={(e) =>
                              updateSlide({
                                items: (slide.items ?? []).map((it, j) =>
                                  j === idx ? { ...it, label: e.target.value } : it
                                ),
                              })
                            }
                          />
                        </div>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`Xoá thẻ ${idx + 1}`}
                          onClick={() =>
                            updateSlide({
                              items: (slide.items ?? []).filter((_, j) => j !== idx),
                            })
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                      <Input
                        aria-label={`Mô tả mục ${idx + 1}`}
                        maxLength={320}
                        placeholder={slide.layout === "kpi" ? "Ghi chú ngắn" : "Nội dung mô tả"}
                        value={slide.layout === "kpi" ? (item.note ?? "") : (item.text ?? "")}
                        onChange={(e) =>
                          updateSlide({
                            items: (slide.items ?? []).map((it, j) =>
                              j === idx
                                ? slide.layout === "kpi"
                                  ? { ...it, note: e.target.value }
                                  : { ...it, text: e.target.value }
                                : it
                            ),
                          })
                        }
                      />
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={(slide.items ?? []).length >= 6}
                    onClick={() =>
                      updateSlide({
                        items: [
                          ...(slide.items ?? []),
                          slide.layout === "kpi"
                            ? { value: "100%", label: "Chỉ số mới", note: "", title: "", text: "" }
                            : {
                                title: "Thẻ mới",
                                text: "Mô tả ngắn gọn",
                                label: "",
                                value: "",
                                note: "",
                              },
                        ],
                      })
                    }
                  >
                    Thêm mục
                  </Button>
                </div>
              )}
              {(slide.code || slide.layout === "content" || slide.layout === "split") && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Khối mã nguồn minh hoạ (tuỳ chọn)</span>
                    {slide.code && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => updateSlide({ code: null })}
                      >
                        Bỏ khối mã
                      </Button>
                    )}
                  </div>
                  {slide.code ? (
                    <div className="space-y-2 rounded-lg border border-border p-3">
                      <div className="flex gap-2">
                        <div className="min-w-0 flex-1">
                          <Input
                            aria-label="Ngôn ngữ mã"
                            maxLength={32}
                            placeholder="Ngôn ngữ (tsx, python...)"
                            value={slide.code.language ?? ""}
                            onChange={(e) =>
                              updateSlide({ code: { ...slide.code!, language: e.target.value } })
                            }
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <Input
                            aria-label="Chú thích mã"
                            maxLength={160}
                            placeholder="Chú thích ngắn"
                            value={slide.code.caption ?? ""}
                            onChange={(e) =>
                              updateSlide({ code: { ...slide.code!, caption: e.target.value } })
                            }
                          />
                        </div>
                      </div>
                      <Textarea
                        aria-label="Nội dung mã"
                        maxLength={2400}
                        rows={5}
                        value={slide.code.content}
                        onChange={(e) =>
                          updateSlide({ code: { ...slide.code!, content: e.target.value } })
                        }
                        className="min-h-0 resize-y font-mono text-xs"
                      />
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        updateSlide({
                          code: { language: "tsx", content: "// Ví dụ minh hoạ", caption: "" },
                        })
                      }
                    >
                      Thêm khối mã
                    </Button>
                  )}
                </div>
              )}
              {(slide.layout === "visual" || Boolean(slide.visual_html)) && (
                <Label className="block text-sm">
                  Mã trực quan HTML/CSS/SVG (1280×720, không script/URL ngoài)
                  <Textarea
                    aria-label="Mã trực quan HTML/SVG"
                    maxLength={16000}
                    value={slide.visual_html ?? ""}
                    onChange={(e) => updateSlide({ visual_html: e.target.value || undefined })}
                    className="mt-2 min-h-0 resize-y font-mono text-xs"
                    rows={6}
                  />
                </Label>
              )}
              <Label className="block text-sm">
                Ghi chú giảng viên
                <Textarea
                  aria-label="Ghi chú giảng viên"
                  maxLength={3000}
                  value={slide.notes}
                  onChange={(e) => updateSlide({ notes: e.target.value })}
                  className="mt-2 min-h-0 resize-y"
                  rows={4}
                />
              </Label>
              <Button
                type="button"
                variant="outline"
                disabled={artifact.slides.length >= 20}
                onClick={() => {
                  onChange({
                    ...artifact,
                    slides: [
                      ...artifact.slides,
                      {
                        title: "Slide mới",
                        subtitle: "",
                        bullets: ["Nội dung mới"],
                        notes: "",
                        layout: "content",
                      },
                    ],
                  });
                  onSlideIndexChange(artifact.slides.length);
                }}
              >
                <Plus className="mr-2 h-4 w-4" />
                Thêm slide
              </Button>
            </div>
          );
        })()
      ) : (
        <div className="space-y-5">
          {artifact.questions.map((q, index) => (
            <section key={index} className="space-y-4 rounded-card border bg-card p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">Câu {index + 1}</h3>
                <Button
                  type="button"
                  variant="destructiveGhost"
                  size="sm"
                  aria-label={`Xoá câu ${index + 1}`}
                  disabled={artifact.questions.length === 1}
                  onClick={() =>
                    onChange({
                      ...artifact,
                      questions: artifact.questions.filter((_, i) => i !== index),
                    })
                  }
                >
                  Xoá câu
                </Button>
              </div>
              <Label className="block text-sm">
                Câu hỏi
                <Textarea
                  aria-label={`Câu hỏi ${index + 1}`}
                  maxLength={1000}
                  rows={2}
                  value={q.question}
                  onChange={(e) =>
                    onChange({
                      ...artifact,
                      questions: artifact.questions.map((item, i) =>
                        i === index ? { ...item, question: e.target.value } : item
                      ),
                    })
                  }
                  className="mt-2 min-h-0 resize-y"
                />
              </Label>
              <fieldset className="space-y-2">
                <legend className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />
                  Chọn một đáp án đúng
                </legend>
                <RadioGroup
                  name={`correct-${index}`}
                  value={String(q.correct_answer)}
                  className="gap-0 space-y-2"
                  onValueChange={(value) =>
                    onChange({
                      ...artifact,
                      questions: artifact.questions.map((item, i) =>
                        i === index ? { ...item, correct_answer: Number(value) } : item
                      ),
                    })
                  }
                >
                  {q.options.map((option, j) => (
                    <div key={j} className="flex items-center gap-2">
                      <RadioGroupItem
                        value={String(j)}
                        aria-label={`Câu ${index + 1}: đáp án ${String.fromCharCode(65 + j)} đúng`}
                        className="border-green-600 text-green-600 [&_svg]:fill-green-600"
                      />
                      <span className="text-xs font-semibold">{String.fromCharCode(65 + j)}</span>
                      <div className="min-w-0 flex-1">
                        <Input
                          aria-label={`Câu ${index + 1}, lựa chọn ${String.fromCharCode(65 + j)}`}
                          maxLength={500}
                          value={option}
                          onChange={(e) =>
                            onChange({
                              ...artifact,
                              questions: artifact.questions.map((item, i) =>
                                i === index
                                  ? {
                                      ...item,
                                      options: item.options.map((o, k) =>
                                        k === j ? e.target.value : o
                                      ),
                                    }
                                  : item
                              ),
                            })
                          }
                        />
                      </div>
                    </div>
                  ))}
                </RadioGroup>
              </fieldset>
              <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
                <Label className="block text-sm">
                  Độ khó
                  <Select
                    value={q.difficulty ?? UNSET}
                    onValueChange={(value) =>
                      onChange({
                        ...artifact,
                        questions: artifact.questions.map((item, i) =>
                          i === index
                            ? {
                                ...item,
                                difficulty: (value === UNSET
                                  ? undefined
                                  : value) as typeof item.difficulty,
                              }
                            : item
                        ),
                      })
                    }
                  >
                    <SelectTrigger
                      aria-label={`Độ khó câu ${index + 1}`}
                      className="mt-2 bg-background"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={UNSET}>Chưa đặt</SelectItem>
                      <SelectItem value="easy">Dễ</SelectItem>
                      <SelectItem value="medium">Trung bình</SelectItem>
                      <SelectItem value="hard">Khó</SelectItem>
                    </SelectContent>
                  </Select>
                </Label>
                <Label className="block text-sm">
                  Chủ đề
                  <Input
                    aria-label={`Chủ đề câu ${index + 1}`}
                    maxLength={80}
                    value={q.topic ?? ""}
                    onChange={(e) =>
                      onChange({
                        ...artifact,
                        questions: artifact.questions.map((item, i) =>
                          i === index ? { ...item, topic: e.target.value || undefined } : item
                        ),
                      })
                    }
                    className="mt-2"
                  />
                </Label>
              </div>
              <Label className="block text-sm">
                Giải thích đáp án
                <Textarea
                  aria-label={`Giải thích câu ${index + 1}`}
                  maxLength={1600}
                  value={q.explanation}
                  rows={3}
                  onChange={(e) =>
                    onChange({
                      ...artifact,
                      questions: artifact.questions.map((item, i) =>
                        i === index ? { ...item, explanation: e.target.value } : item
                      ),
                    })
                  }
                  className="mt-2 min-h-0 resize-y"
                />
              </Label>
            </section>
          ))}
          <Button
            type="button"
            variant="outline"
            disabled={artifact.questions.length >= 30}
            onClick={() =>
              onChange({
                ...artifact,
                questions: [
                  ...artifact.questions,
                  {
                    question: "Câu hỏi mới",
                    options: ["Lựa chọn A", "Lựa chọn B", "Lựa chọn C", "Lựa chọn D"],
                    correct_answer: 0,
                    explanation: "Giải thích đáp án đúng.",
                  },
                ],
              })
            }
          >
            <Plus className="mr-2 h-4 w-4" />
            Thêm câu hỏi
          </Button>
        </div>
      )}
    </fieldset>
  );
}
