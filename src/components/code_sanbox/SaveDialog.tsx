"use client";
import { memo } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Theme, Language } from "./types";

interface Props {
  T: Theme;
  currentPath: string;
  saveFileName: string;
  setSaveFileName: (v: string) => void;
  saving: boolean;
  saveFile: () => void;
  setSaveDialog: (v: boolean) => void;
  lang: Language;
}

const SaveDialog = memo(
  ({ T, currentPath, saveFileName, setSaveFileName, saving, saveFile, setSaveDialog, lang }: Props) => (
    <Dialog open onOpenChange={(open) => { if (!open) setSaveDialog(false); }}>
      <DialogContent
        showCloseButton={false}
        className="max-w-[340px] rounded-[3px] border"
        style={{ background: T.sidebar, borderColor: T.border }}
      >
        <DialogTitle className="mb-2.5 text-[13px]" style={{ color: T.text, fontFamily: "var(--font-mono)" }}>
          Lưu lên MinIO
        </DialogTitle>
        <DialogDescription className="mb-2 mt-0 text-[11px]" style={{ color: T.textMuted }}>
          /{currentPath || "root"}/
        </DialogDescription>
        <Input
          aria-label="Tên tệp"
          value={saveFileName}
          onChange={(e) => setSaveFileName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && saveFile()}
          autoFocus
          className="mb-3.5 h-7 rounded-sm px-2 py-0 text-xs sm:text-xs"
          style={{
            background: T.inputBg, border: `1px solid ${T.border}`,
            color: T.text, fontFamily: "var(--font-mono)",
          }}
          placeholder={`untitled${lang.ext}`}
        />
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <Button
            variant="outline"
            onClick={() => setSaveDialog(false)}
            className="h-auto rounded-sm px-3 py-1 text-xs font-normal"
            style={{ background: T.inputBg, borderColor: T.border, color: T.textDim, fontFamily: "var(--font-mono)" }}
          >
            Cancel
          </Button>
          <Button
            onClick={saveFile}
            disabled={saving}
            className="h-auto rounded-sm px-4 py-1 text-xs font-semibold text-white hover:shadow-none"
            style={{ background: T.runBtn, fontFamily: "var(--font-mono)" }}
          >
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
);
SaveDialog.displayName = "SaveDialog";
export default SaveDialog;
