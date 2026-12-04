import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TimerModal, sanitizeTimerDigits, clampTimerPart } from './HostTools';

function renderSetup(onStart = vi.fn()) {
  render(
    <TimerModal
      isHost
      timeLeft={0}
      totalTime={0}
      isRunning={false}
      isPaused={false}
      position={{ x: 0, y: 0 }}
      onStart={onStart}
      onClose={() => {}}
    />,
  );
  return {
    onStart,
    minutes: screen.getByLabelText('Số phút') as HTMLInputElement,
    seconds: screen.getByLabelText('Số giây') as HTMLInputElement,
  };
}

describe('helpers nhập số bấm giờ', () => {
  it('lọc ký tự không phải số và giữ tối đa 2 chữ số', () => {
    expect(sanitizeTimerDigits('1a2b3')).toBe('12');
    expect(sanitizeTimerDigits('abc')).toBe('');
  });

  it('kẹp giá trị trong 0-59, rỗng thành 0', () => {
    expect(clampTimerPart('75')).toBe(59);
    expect(clampTimerPart('07')).toBe(7);
    expect(clampTimerPart('')).toBe(0);
  });
});

describe('TimerModal - nhập phút/giây bằng bàn phím', () => {
  it('hiển thị ô nhập số với inputMode numeric, mặc định 05:00', () => {
    const { minutes, seconds } = renderSetup();
    expect(minutes.tagName).toBe('INPUT');
    expect(minutes.getAttribute('inputmode')).toBe('numeric');
    expect(minutes.value).toBe('05');
    expect(seconds.value).toBe('00');
  });

  it('lọc chữ khi gõ và kẹp về 59 khi blur', () => {
    const { seconds } = renderSetup();
    fireEvent.focus(seconds);
    fireEvent.change(seconds, { target: { value: '9x9' } });
    expect(seconds.value).toBe('99');
    fireEvent.blur(seconds);
    expect(seconds.value).toBe('59');
  });

  it('chọn hết nội dung khi focus', () => {
    const { minutes } = renderSetup();
    const select = vi.spyOn(minutes, 'select');
    fireEvent.focus(minutes);
    expect(select).toHaveBeenCalled();
  });

  it('Enter bắt đầu đếm giờ với giá trị vừa gõ', () => {
    const { minutes, seconds, onStart } = renderSetup();
    fireEvent.focus(seconds);
    fireEvent.change(seconds, { target: { value: '30' } });
    fireEvent.blur(seconds);
    fireEvent.focus(minutes);
    fireEvent.change(minutes, { target: { value: '2' } });
    fireEvent.keyDown(minutes, { key: 'Enter' });
    expect(onStart).toHaveBeenCalledWith(2 * 60 + 30);
  });

  it('Enter không bắt đầu khi tổng thời gian bằng 0', () => {
    const { minutes, onStart } = renderSetup();
    fireEvent.focus(minutes);
    fireEvent.change(minutes, { target: { value: '' } });
    fireEvent.keyDown(minutes, { key: 'Enter' });
    expect(onStart).not.toHaveBeenCalled();
  });

  it('vẫn giữ nút tăng/giảm', () => {
    const { minutes } = renderSetup();
    fireEvent.click(screen.getByLabelText('Tăng phút'));
    expect(minutes.value).toBe('06');
    fireEvent.click(screen.getByLabelText('Giảm phút'));
    fireEvent.click(screen.getByLabelText('Giảm phút'));
    expect(minutes.value).toBe('04');
  });

  it('mốc nhanh đặt phút và về 0 giây', () => {
    const { minutes, seconds, onStart } = renderSetup();
    fireEvent.focus(seconds);
    fireEvent.change(seconds, { target: { value: '15' } });
    fireEvent.blur(seconds);
    for (const m of [1, 3, 5, 10]) {
      expect(screen.getByLabelText(`Đặt ${m} phút`)).toBeTruthy();
    }
    fireEvent.click(screen.getByLabelText('Đặt 10 phút'));
    expect(minutes.value).toBe('10');
    expect(seconds.value).toBe('00');
    fireEvent.click(screen.getByLabelText('Bắt đầu đếm giờ'));
    expect(onStart).toHaveBeenCalledWith(600);
  });
});
