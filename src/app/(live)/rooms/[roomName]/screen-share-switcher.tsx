"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ScreenLike } from "./screen-share-stage-selection";

type SwitcherScreen = ScreenLike & { participant: ScreenLike["participant"] & { name?: string; isLocal?: boolean } };

const ownerName = (s: SwitcherScreen) => s.participant.name || s.participant.identity;

interface ScreenShareSwitcherProps {
  screens: readonly SwitcherScreen[];
  activeIdentity: string;
  onSelect: (identity: string) => void;
  /** Người điều hành xem được nút dừng chia sẻ của học sinh (màn hình của người điều hành khác thì không có nút). */
  canStopActive: boolean;
  onStopActive: (identity: string) => Promise<void>;
}

/**
 * Điều khiển nhỏ trên khung chia sẻ: khi có nhiều màn hình cùng chia sẻ thì cho biết còn màn hình khác và chuyển qua lại;
 * người điều hành có thêm nút dừng chia sẻ của học sinh đang xem (thu quyền publish qua `screenshare/stop`).
 */
export function ScreenShareSwitcher({ screens, activeIdentity, onSelect, canStopActive, onStopActive }: ScreenShareSwitcherProps) {
  const [stopping, setStopping] = useState(false);
  const active = screens.find((s) => s.participant.identity === activeIdentity);

  const stop = async () => {
    setStopping(true);
    try {
      await onStopActive(activeIdentity);
    } finally {
      setStopping(false);
    }
  };

  if (screens.length < 2 && !(canStopActive && active)) return null;
  return (
    <div className="rl-screen__controls" data-testid="screen-share-switcher">
      {screens.length > 1 && (
        <div className="rl-screen__tabs" role="group" aria-label={`Có ${screens.length} màn hình đang chia sẻ`}>
          {screens.map((s) => {
            const selected = s.participant.identity === activeIdentity;
            return (
              <Button
                key={s.participant.identity}
                type="button"
                size="sm"
                variant={selected ? "default" : "outline"}
                className="h-8 max-w-[10rem] px-3 text-xs"
                aria-pressed={selected}
                title={`Xem màn hình của ${ownerName(s)}${s.participant.isLocal ? " (Bạn)" : ""}`}
                aria-label={`Xem màn hình của ${ownerName(s)}${s.participant.isLocal ? " (Bạn)" : ""}`}
                onClick={() => onSelect(s.participant.identity)}
              >
                <span className="truncate">{s.participant.isLocal ? "Bạn" : ownerName(s)}</span>
              </Button>
            );
          })}
        </div>
      )}
      {canStopActive && active && (
        <Button
          type="button"
          size="sm"
          variant="destructive"
          className="h-8 max-w-full px-3 text-xs"
          disabled={stopping}
          onClick={stop}
          title={`Dừng chia sẻ màn hình của ${ownerName(active)}`}
          aria-label={`Dừng chia sẻ màn hình của ${ownerName(active)}`}
        >
          <span className="truncate">Dừng chia sẻ của {ownerName(active)}</span>
        </Button>
      )}
    </div>
  );
}
