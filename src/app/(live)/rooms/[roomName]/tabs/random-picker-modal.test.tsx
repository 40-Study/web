import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RandomPickerModal } from './HostTools';

const base = {
  isHost: true,
  position: { x: 0, y: 0 },
  onClose: () => {},
};

describe('RandomPickerModal', () => {
  it('rỗng: hiện "Chưa có học sinh" và khoá nút quay', () => {
    render(<RandomPickerModal {...base} participants={[]} onPick={() => {}} />);
    expect(screen.getByRole('status').textContent).toContain('Chưa có học sinh');
    expect(screen.getByRole('button', { name: 'Quay ngẫu nhiên' })).toHaveProperty('disabled', true);
  });

  it('có người: đếm đúng số học sinh', () => {
    render(
      <RandomPickerModal
        {...base}
        participants={[
          { identity: 'a', name: 'An' },
          { identity: 'b', name: 'Bình' },
        ]}
      />,
    );
    expect(screen.getByText('2 học sinh')).toBeTruthy();
  });

  it('chỉ hiện chọn chế độ khi có onModeChange', () => {
    const onModeChange = vi.fn();
    const { rerender } = render(<RandomPickerModal {...base} participants={[]} />);
    expect(screen.queryByText('Cả lớp')).toBeNull();
    rerender(<RandomPickerModal {...base} participants={[]} mode="room" onModeChange={onModeChange} />);
    expect(screen.getByText('Trong phòng').closest('button')?.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByText('Cả lớp'));
    expect(onModeChange).toHaveBeenCalledWith('class');
  });
});
