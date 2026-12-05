'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/** Giữ tối đa 2 chữ số, bỏ mọi ký tự khác (dán "1a2b3" -> "12"). */
export function sanitizeTimerDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 2);
}

/** Kẹp về 0-59; chuỗi rỗng coi là 0. */
export function clampTimerUnit(raw: string): number {
  const n = parseInt(raw, 10);
  if (Number.isNaN(n)) return 0;
  return Math.min(59, Math.max(0, n));
}

/**
 * Ô nhập số phút/giây của bộ hẹn giờ: gõ trực tiếp (lọc ký tự, kẹp 0-59), tự chọn hết khi focus,
 * Enter để bắt đầu. Giá trị cha luôn là số hợp lệ nên bấm Bắt đầu ngay khi đang gõ vẫn đúng.
 */
export function TimerSetupField({ value, label, onChange, onEnter }: {
  value: number;
  label: string;
  onChange: (next: number) => void;
  onEnter?: () => void;
}) {
  // Khi đang gõ giữ chuỗi thô ("" hoặc "7") để người dùng xoá hết rồi gõ lại; blur thì quay về dạng 2 chữ số.
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <div style={{ width: '72px' }}>
      <Input
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        value={draft ?? value.toString().padStart(2, '0')}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const digits = sanitizeTimerDigits(e.target.value);
          const next = clampTimerUnit(digits);
          setDraft(digits !== '' && next !== parseInt(digits, 10) ? String(next) : digits);
          onChange(next);
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          setDraft(null);
          onEnter?.();
        }}
        className="h-auto border-0 bg-transparent px-0 py-0 text-center font-extralight tabular-nums leading-none text-white shadow-none focus-visible:ring-1"
        style={{ fontSize: '48px', fontFamily: 'var(--font-ui)' }}
      />
    </div>
  );
}

const PRESET_MINUTES = [1, 3, 5, 10] as const;

/** Mốc nhanh 1/3/5/10 phút: đặt phút, về 0 giây. */
export function TimerPresets({ onPick }: { onPick: (minutes: number) => void }) {
  return (
    <div role="group" aria-label="Mốc nhanh" style={{ display: 'flex', gap: '6px', marginBottom: '16px' }}>
      {PRESET_MINUTES.map((m) => (
        <Button
          key={m}
          type="button"
          variant="ghost"
          className="h-auto whitespace-normal rounded-full text-[length:inherit]"
          onClick={() => onPick(m)}
          style={{ background: '#262626', color: '#adaaaa', padding: '4px 10px', fontSize: '12px' }}
        >
          {m} phút
        </Button>
      ))}
    </div>
  );
}
