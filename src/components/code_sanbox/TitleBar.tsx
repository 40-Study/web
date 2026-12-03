"use client";
import { memo } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LANGUAGES } from "./config/languages";
import { SandboxIconButton, sandboxPopupStyle } from "./sandbox-controls";
import type { Theme, Language } from "./types";

interface Props {
  T: Theme;
  dark: boolean;
  sidebarOpen: boolean;
  setSidebarOpen: (fn: (v: boolean) => boolean) => void;
  lang: Language;
  setLang: (l: Language) => void;
  currentPath: string;
  currentFile: string | null;
  setThemeKey: (fn: (k: string) => string) => void;
  setSaveDialog: (v: boolean) => void;
  setSaveFileName: (v: string) => void;
  runCode: () => void;
  running: boolean;
}

// ── Reusable icon button ───────────────────────────────────────────────────────
function IconBtn({ title, onClick, active, T, dark, children }: {
  title: string; onClick: () => void; active?: boolean;
  T: Theme; dark: boolean; children: React.ReactNode;
}) {
  return (
    <SandboxIconButton
      title={title}
      aria-label={title}
      onClick={onClick}
      style={{
        background: active ? (dark ? "rgba(255,255,255,.12)" : "rgba(0,0,0,.09)") : "none",
        color: active ? T.text : T.textDim,
        padding: "4px 6px",
        borderRadius: 5,
      }}
    >
      {children}
    </SandboxIconButton>
  );
}

const Sep = ({ T }: { T: Theme }) => (
  <div style={{ width: 1, height: 14, background: T.border, margin: "0 3px", flexShrink: 0 }} />
);

const TitleBar = memo(({
  T, dark, sidebarOpen, setSidebarOpen,
  lang, setLang,
  currentPath, currentFile, setThemeKey,
  setSaveDialog, setSaveFileName,
  runCode, running,
}: Props) => (
  <div style={{
    height: 38, display: "flex", alignItems: "center",
    background: T.titlebar, borderBottom: `1px solid ${T.border}`,
    padding: "0 8px", gap: 2, flexShrink: 0, userSelect: "none",
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif",
  }}>

    {/* Logo */}
    <div style={{ display: "flex", alignItems: "center", gap: 6, marginRight: 4 }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
        <rect x="3" y="3" width="8" height="8" rx="2" fill={T.accent}/>
        <rect x="13" y="3" width="8" height="8" rx="2" fill={T.accent} opacity=".55"/>
        <rect x="3" y="13" width="8" height="8" rx="2" fill={T.accent} opacity=".55"/>
        <rect x="13" y="13" width="8" height="8" rx="2" fill={T.accent} opacity=".3"/>
      </svg>
      <span style={{ color: T.text, fontWeight: 600, fontSize: 12.5, letterSpacing: -0.2 }}>
        ForteX
      </span>
    </div>

    <Sep T={T} />

    {/* Sidebar toggle */}
    <IconBtn title="Bật/tắt trình quản lý tệp (Ctrl+B)" onClick={() => setSidebarOpen((v) => !v)} active={sidebarOpen} T={T} dark={dark}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <rect x="3" y="3" width="18" height="18" rx="2"/>
        <path d="M9 3v18"/>
      </svg>
    </IconBtn>

    <Sep T={T} />

    {/* Language selector */}
    <Select
      value={String(lang.id)}
      onValueChange={(next) => {
        const l = LANGUAGES.find((x) => x.id === Number(next));
        if (l) setLang(l);
      }}
    >
      <SelectTrigger
        aria-label="Ngôn ngữ"
        className="h-6 w-auto gap-2 rounded-md px-2 py-0 text-xs font-medium hover:border-inherit"
        style={{
          background: dark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.05)",
          border: `1px solid ${T.border}`,
          color: T.text,
        }}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent style={sandboxPopupStyle(T)}>
        {LANGUAGES.map((l) => (
          <SelectItem key={l.id} value={String(l.id)} className="text-xs">
            {l.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>

    <Sep T={T} />

    {/* Flex spacer + current file */}
    <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      {currentFile && (
        <span style={{
          fontSize: 11.5, color: T.textMuted,
          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
          maxWidth: 320,
        }}>
          {currentPath ? `${currentPath} / ` : ""}<span style={{ color: T.textDim, fontWeight: 500 }}>{currentFile}</span>
        </span>
      )}
    </div>

    {/* Theme toggle */}
    <IconBtn title={dark ? "Light mode" : "Dark mode"} onClick={() => setThemeKey((k) => (k === "dark" ? "light" : "dark"))} T={T} dark={dark}>
      {dark ? (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="12" cy="12" r="4"/>
          <path d="M12 2v2M12 20v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M2 12h2M20 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>
        </svg>
      ) : (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
        </svg>
      )}
    </IconBtn>

    <Sep T={T} />

    {/* Save */}
    <IconBtn title="Lưu (Ctrl+S)" onClick={() => { setSaveFileName(currentFile || `untitled${lang.ext}`); setSaveDialog(true); }} T={T} dark={dark}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
        <polyline points="17,21 17,13 7,13 7,21"/>
        <polyline points="7,3 7,8 15,8"/>
      </svg>
    </IconBtn>

    {/* Run */}
    <Button
      onClick={runCode}
      disabled={running}
      className="ml-0.5 h-auto gap-[5px] rounded-md px-3.5 py-1 text-xs font-semibold text-white hover:shadow-none"
      style={{
        background: T.runBtn,
        fontFamily: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif",
      }}
      onMouseEnter={(e) => { if (!running) e.currentTarget.style.background = T.runHover; }}
      onMouseLeave={(e) => { if (!running) e.currentTarget.style.background = T.runBtn; }}
    >
      {running ? (
        <>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ animation: "spin 1s linear infinite" }}>
            <path d="M12 2a10 10 0 0 1 10 10"/>
          </svg>
          Running
        </>
      ) : (
        <>
          <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor">
            <polygon points="2,1 9,5 2,9"/>
          </svg>
          Run
        </>
      )}
    </Button>

  </div>
));
TitleBar.displayName = "TitleBar";
export default TitleBar;
