"use client";
import type { ReactNode } from "react";
import { ChevronRight, ListChecks, Presentation, Sparkles, Wand2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { KIND_META } from "@/lib/open-design/project";
import { BUILTIN_SKILLS } from "@/lib/open-design/skills";
import { aiNotConfiguredHint } from "@/lib/open-design/ai-unavailable-copy";
import { KindIcon } from "./kind-icon";

const STARTER =
  "group h-auto flex-col items-stretch justify-start overflow-hidden whitespace-normal rounded-card border bg-card p-0 text-left text-base font-normal shadow-card transition-[box-shadow,transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-input hover:bg-card hover:shadow-raised focus-visible:ring-primary disabled:opacity-60 motion-reduce:transform-none";
const STARTER_VISUAL = "relative grid h-36 place-items-center overflow-hidden px-4";

/** Màn hình đầu của AI Studio: ô nhập, chọn loại học liệu và ba gợi ý bắt đầu nhanh. */
export function StudioHome({
  composer,
  configured,
  checking,
  statusError,
  isAdmin,
  locked,
  selectedSkillID,
  onRecheck,
  onChooseSkill,
  onStarter,
  onSkills,
}: {
  composer: ReactNode;
  configured: boolean;
  /** Đang kiểm tra kết nối lần đầu. */
  checking: boolean;
  statusError: boolean;
  isAdmin: boolean;
  locked: boolean;
  selectedSkillID: string | null;
  onRecheck: () => void;
  onChooseSkill: (skillID: string) => void;
  onStarter: (starter: "slides" | "quiz") => void;
  onSkills: () => void;
}) {
  return (
    // Cuộn trong khung và căn giữa theo chiều dọc: màn hình cao không để lại dải trống bên dưới.
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col justify-center py-4 sm:py-8">
        <div className="text-center">
          <Badge className="gap-2 bg-primary/10 px-3 py-1 font-semibold uppercase tracking-wider text-primary">
            <Wand2 className="h-3.5 w-3.5" />
            Không gian sáng tạo của giáo viên
          </Badge>
          <h2 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
            Từ ý tưởng đến <span className="text-primary">bài giảng.</span>
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-base text-muted-foreground">
            Đưa tài liệu vào, nói điều bạn cần. Cùng AI tạo slide và bài kiểm tra cho lớp học.
          </p>
        </div>
        <div className="mt-6">{composer}</div>
        {!configured && (
          <p className="mt-3 text-center text-sm text-muted-foreground">
            {checking
              ? "Đang kiểm tra kết nối…"
              : statusError
                ? "Chưa kết nối được máy chủ AI."
                : aiNotConfiguredHint(isAdmin)}{" "}
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 text-[length:inherit] font-medium"
              disabled={checking}
              onClick={onRecheck}
            >
              Kiểm tra lại
            </Button>
          </p>
        )}
        <ToggleGroup
          type="single"
          value={selectedSkillID ?? ""}
          onValueChange={(value) => value && onChooseSkill(value)}
          disabled={locked}
          className="mt-5 flex-wrap gap-2"
          aria-label="Loại học liệu"
        >
          {BUILTIN_SKILLS.map((skill) => (
            <ToggleGroupItem
              key={skill.id}
              value={skill.id}
              className="h-9 gap-2 rounded-full border bg-card px-3.5 font-normal text-muted-foreground data-[state=off]:hover:bg-muted data-[state=off]:hover:text-foreground data-[state=on]:border-primary/40 data-[state=on]:bg-primary/10 data-[state=on]:font-medium data-[state=on]:text-primary data-[state=on]:hover:bg-primary/10 data-[state=on]:hover:text-primary focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
            >
              <KindIcon kind={skill.output} className="h-4 w-4" />
              {KIND_META[skill.output].label}
            </ToggleGroupItem>
          ))}
          <Button variant="outline" size="sm" className="rounded-full" disabled={locked} onClick={onSkills}>
            <Sparkles className="mr-1.5 h-4 w-4" />
            Skills
          </Button>
        </ToggleGroup>
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <Button type="button" variant="ghost" className={STARTER} disabled={locked} onClick={() => onStarter("slides")}>
            <div className={cn(STARTER_VISUAL, "bg-gradient-to-br from-primary/15 to-primary/5")}>
              <span className="grid aspect-video w-3/4 content-center gap-1 rounded-lg bg-gradient-to-br from-primary to-secondary-500 p-3 text-primary-foreground shadow-card">
                <small className="text-[10px] font-semibold uppercase tracking-widest opacity-80">Bài giảng / 01</small>
                <b className="text-sm leading-tight">Kiến thức. Thật dễ hiểu.</b>
                <i className="mt-1 block h-1 w-1/2 rounded-full bg-white/50" />
              </span>
              <Presentation className="absolute bottom-2 right-3 h-5 w-5 text-primary/60" />
            </div>
            <StarterCaption title="Tài liệu thành bài giảng" hint="Slide rõ ý, có ví dụ và ghi chú giảng dạy" />
          </Button>
          <Button type="button" variant="ghost" className={STARTER} disabled={locked} onClick={() => onStarter("quiz")}>
            <div className={cn(STARTER_VISUAL, "bg-gradient-to-br from-green-500/15 to-green-500/5")}>
              <span className="grid w-3/4 gap-1 rounded-lg border bg-card p-2.5 shadow-card">
                <b className="text-xs">Cùng kiểm tra kiến thức</b>
                <i className="block rounded border px-1.5 py-0.5 text-[10px] not-italic text-muted-foreground">A. Đáp án A</i>
                <i className="block rounded border border-green-500/50 bg-green-500/10 px-1.5 py-0.5 text-[10px] not-italic text-green-700 dark:text-green-300">B. Đáp án B ✓</i>
              </span>
              <ListChecks className="absolute bottom-2 right-3 h-5 w-5 text-green-600/70" />
            </div>
            <StarterCaption title="Tạo bài trắc nghiệm" hint="Có đáp án, giải thích và preview làm thử" />
          </Button>
          <Button type="button" variant="ghost" className={STARTER} disabled={locked} onClick={onSkills}>
            <div className={cn(STARTER_VISUAL, "bg-gradient-to-br from-amber-500/15 to-amber-500/5")}>
              <span className="grid w-3/4 justify-items-center gap-1 rounded-lg border bg-card p-3 text-center shadow-card">
                <Sparkles className="h-5 w-5 text-amber-600" />
                <b className="text-xs">Phong cách của bạn.</b>
                <small className="font-mono text-[10px] text-muted-foreground">SKILL.md</small>
              </span>
            </div>
            <StarterCaption title="Gắn skill cho AI" hint="Dạy AI cách soạn bài theo yêu cầu riêng" />
          </Button>
        </div>
        <p className="mt-6 text-center text-xs text-muted-foreground">
          PDF · Word · PowerPoint · TXT &nbsp;·&nbsp; Tối đa 3 file, 3 MB/file
        </p>
      </div>
    </div>
  );
}

function StarterCaption({ title, hint }: { title: string; hint: string }) {
  return (
    <span className="block p-4">
      <strong className="flex items-center justify-between gap-2 text-sm font-semibold">
        {title}
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </strong>
      <small className="mt-1 block text-sm text-muted-foreground">{hint}</small>
    </span>
  );
}
