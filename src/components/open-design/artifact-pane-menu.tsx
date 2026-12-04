"use client";
import { Download, FileCode2, MoreHorizontal, Palette, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { SlideTheme, TeachingArtifact } from "@/lib/open-design/project";

export const THEMES: { value: SlideTheme; label: string }[] = [
  { value: "blue", label: "ForteX" },
  { value: "ink", label: "Tối giản" },
  { value: "forest", label: "Học thuật" },
  { value: "ocean", label: "Đại dương" },
  { value: "sunset", label: "Ấm áp" },
];

/** Menu "…" của panel kết quả: tải xuống, lưu bản nháp và phong cách trình bày. */
export function ArtifactPaneMenu({
  kind,
  lessonPart,
  theme,
  dirty,
  busy,
  valid,
  exporting,
  onSave,
  onTheme,
  onPowerPoint,
  onHTML,
  onJSON,
}: {
  kind: TeachingArtifact["kind"];
  lessonPart: boolean;
  theme: SlideTheme;
  dirty: boolean;
  busy: boolean;
  valid: boolean;
  exporting: boolean;
  onSave: () => void;
  onTheme: (t: SlideTheme) => void;
  onPowerPoint: () => void;
  onHTML: () => void;
  onJSON: () => void;
}) {
  const themed = kind === "slides" || kind === "quiz";
  const primary = kind === "slides" ? "Tải PowerPoint" : lessonPart ? "Tải JSON" : "Tải form HTML";
  const runPrimary = kind === "slides" ? onPowerPoint : lessonPart ? onJSON : onHTML;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="icon" className="h-8 w-8" aria-label="Thêm tuỳ chọn">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem disabled={!valid || exporting} onSelect={runPrimary}>
          <Download className="mr-2 h-4 w-4" />
          {exporting ? "Đang xuất…" : primary}
        </DropdownMenuItem>
        {kind === "slides" && (
          <DropdownMenuItem disabled={!valid} onSelect={onHTML}>
            <FileCode2 className="mr-2 h-4 w-4" />
            Xuất HTML
          </DropdownMenuItem>
        )}
        {kind === "quiz" && (
          <DropdownMenuItem disabled={!valid} onSelect={onJSON}>
            <FileCode2 className="mr-2 h-4 w-4" />
            Câu hỏi và đáp án JSON
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={!dirty || busy} onSelect={onSave}>
          <Save className="mr-2 h-4 w-4" />
          Lưu bản nháp
        </DropdownMenuItem>
        {themed && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Palette className="h-3.5 w-3.5" />
              Phong cách
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup value={theme} onValueChange={(value) => onTheme(value as SlideTheme)}>
              {THEMES.map((item) => (
                <DropdownMenuRadioItem key={item.value} value={item.value} disabled={busy}>
                  {item.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
