'use client';

import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ToolType, ToolDef } from './types';

// Inline SVG Icons (Lucide-style outline icons)
const icons = {
  cursor: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 4l7.07 17 2.51-7.39L21 11.07z"/>
    </svg>
  ),
  hand: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 11V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v0"/>
      <path d="M14 10V4a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v2"/>
      <path d="M10 10.5V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v8"/>
      <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>
    </svg>
  ),
  rect: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2"/>
    </svg>
  ),
  diamond: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2l10 10-10 10L2 12z"/>
    </svg>
  ),
  circle: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9"/>
    </svg>
  ),
};

interface ToolbarProps {
  activeTool: ToolType;
  onToolChange: (tool: ToolType) => void;
}

const tools: ToolDef[] = [
  { id: 'select', label: 'Chọn', icon: icons.cursor, shortcut: 'V' },
  { id: 'hand', label: 'Pan', icon: icons.hand, shortcut: 'H' },
  { id: 'rect', label: 'Hình chữ nhật', icon: icons.rect, shortcut: 'R' },
  { id: 'diamond', label: 'Hình thoi', icon: icons.diamond, shortcut: 'D' },
  { id: 'circle', label: 'Hình tròn', icon: icons.circle, shortcut: 'C' },
];

export default function Toolbar({ activeTool, onToolChange }: ToolbarProps) {
  return (
    <ToggleGroup
      type="single"
      value={activeTool}
      // Radix trả "" khi bấm lại công cụ đang chọn: giữ nguyên công cụ hiện tại.
      onValueChange={(next) => next && onToolChange(next as ToolType)}
      aria-label="Công cụ bảng trắng"
      orientation="vertical"
      className="fixed left-3 top-1/2 z-50 -translate-y-1/2 flex-col items-stretch justify-start gap-1.5 rounded-2xl
                 border border-white/[0.06] bg-[#0b0b0b]/90 p-2 shadow-2xl shadow-black/50 backdrop-blur-xl"
    >
      {tools.map((tool) => {
        const isActive = activeTool === tool.id;

        return (
          <Tooltip key={tool.id}>
            <TooltipTrigger asChild>
              <ToggleGroupItem
                value={tool.id}
                aria-label={`${tool.label}${tool.shortcut ? ` (${tool.shortcut})` : ''}`}
                className={`relative h-11 w-11 rounded-xl p-0 transition-all duration-150 ease-out active:scale-95
                  ${isActive
                    ? 'bg-orange-500/20 text-white hover:bg-orange-500/20 hover:text-white'
                    : 'text-white/40 hover:bg-white/[0.08] hover:text-white'
                  }
                  data-[state=on]:bg-orange-500/20 data-[state=on]:text-white`}
              >
                {/* Radio dot indicator */}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1/2 h-1.5 w-1.5 -translate-x-2 -translate-y-1/2 rounded-full bg-orange-500 shadow-lg shadow-orange-500/50"
                  />
                )}
                {tool.icon}
              </ToggleGroupItem>
            </TooltipTrigger>
            <TooltipContent
              side="right"
              sideOffset={12}
              className="rounded-lg border border-white/[0.08] bg-[#1a1a1a] px-3 py-1.5 font-medium text-white shadow-xl"
            >
              {tool.label}
              {tool.shortcut && <span className="ml-2 text-white/30">{tool.shortcut}</span>}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </ToggleGroup>
  );
}
