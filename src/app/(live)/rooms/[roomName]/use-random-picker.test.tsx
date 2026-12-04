import { act, renderHook, waitFor } from '@testing-library/react';
import { queryClient } from '@/lib/query-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const roster = vi.hoisted(() => ({
  listStudentsByClassId: vi.fn(),
}));

vi.mock('@/services/class.service', () => ({ classService: roster }));

import { RANDOM_SPIN_MS, indexAtPointer, stopRotation } from './random-picker';
import { useRandomPicker } from './use-random-picker';

const participants = [
  { identity: 'gv', name: 'Cô Lan' },
  { identity: 'hs1', name: 'An' },
  { identity: 'hs2', name: 'Bình' },
  { identity: 'khach', name: 'Khách' },
];

function setup(overrides: Partial<Parameters<typeof useRandomPicker>[0]> = {}) {
  const broadcast = vi.fn();
  const broadcastRef = { current: broadcast };
  const hook = renderHook(
    (props: Partial<Parameters<typeof useRandomPicker>[0]>) =>
      useRandomPicker({
        participants,
        hostId: 'gv',
        selfId: 'gv',
        isHost: true,
        classId: 'class-1',
        broadcastRef,
        ...props,
      }),
    { initialProps: overrides },
  );
  return { ...hook, broadcast };
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  queryClient.clear();
  roster.listStudentsByClassId.mockReset().mockResolvedValue({
    total: 4,
    items: [
      { student_id: 'hs1', name: 'An', status: 'active' },
      { student_id: 'hs2', name: 'Bình', status: 'active' },
      { student_id: 'hs3', name: 'Chi', status: 'active' },
      { student_id: 'hs4', name: 'Dũng', status: 'dropped' },
    ],
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useRandomPicker', () => {
  it('chế độ "Trong phòng" bỏ GV; có danh sách lớp thì bỏ cả người ngoài lớp', async () => {
    const { result } = setup();
    act(() => result.current.toggle());
    expect(result.current.mode).toBe('room');
    expect(result.current.liveCandidates.map((c) => c.identity)).toEqual(['hs1', 'hs2', 'khach']);
    await waitFor(() => expect(result.current.liveCandidates.map((c) => c.identity)).toEqual(['hs1', 'hs2']));
  });

  it('chỉ tải danh sách lớp khi host mở công cụ', async () => {
    const { result } = setup();
    expect(roster.listStudentsByClassId).not.toHaveBeenCalled();
    act(() => result.current.toggle());
    await waitFor(() => expect(roster.listStudentsByClassId).toHaveBeenCalledWith('class-1'));
  });

  it('HS không tải danh sách lớp', () => {
    const { result } = setup({ isHost: false, selfId: 'hs1' });
    act(() => result.current.handleEvent({ type: 'random', action: 'show' }));
    expect(roster.listStudentsByClassId).not.toHaveBeenCalled();
  });

  it('chế độ "Cả lớp" lấy học viên đang học của lớp, kể cả người chưa vào phòng', async () => {
    const { result } = setup();
    act(() => result.current.toggle());
    act(() => result.current.setMode('class'));
    expect(result.current.emptyMessage).toBe('Đang tải danh sách lớp…');
    await waitFor(() => expect(result.current.liveCandidates.map((c) => c.name)).toEqual(['An', 'Bình', 'Chi']));
  });

  it('chế độ "Cả lớp" tải lỗi thì báo rõ', async () => {
    roster.listStudentsByClassId.mockRejectedValue(new Error('403'));
    const { result } = setup();
    act(() => result.current.toggle());
    act(() => result.current.setMode('class'));
    await waitFor(() => expect(result.current.emptyMessage).toBe('Không tải được danh sách lớp'), { timeout: 10_000 });
    expect(result.current.liveCandidates).toEqual([]);
  });

  it('buổi không gắn lớp thì ẩn chế độ "Cả lớp" và chỉ bỏ GV', () => {
    const { result } = setup({ classId: null });
    act(() => result.current.toggle());
    expect(result.current.hasClass).toBe(false);
    act(() => result.current.setMode('class'));
    expect(result.current.mode).toBe('room');
    expect(result.current.liveCandidates.map((c) => c.identity)).toEqual(['hs1', 'hs2', 'khach']);
  });

  it('phòng chỉ có GV: rỗng, báo "Chưa có học sinh", quay không làm gì', () => {
    const { result, broadcast } = setup({ participants: [participants[0]], classId: null });
    act(() => result.current.toggle());
    broadcast.mockClear();
    expect(result.current.liveCandidates).toEqual([]);
    expect(result.current.emptyMessage).toMatch(/Chưa có học sinh/);
    act(() => result.current.pick());
    expect(result.current.spinning).toBe(false);
    expect(broadcast).not.toHaveBeenCalled();
  });

  it('chọn người trúng trước, bánh xe dừng đúng ô và kết quả khớp gói gửi HS', async () => {
    const rand = vi.fn().mockReturnValueOnce(0.7).mockReturnValueOnce(0.5);
    const { result, broadcast } = setup({ rand });
    act(() => result.current.toggle());
    await waitFor(() => expect(result.current.liveCandidates).toHaveLength(2));
    broadcast.mockClear();
    act(() => result.current.pick());

    const spin = result.current.spin!;
    expect(result.current.spinning).toBe(true);
    expect(spin.index).toBe(1);
    expect(broadcast).toHaveBeenCalledWith({ type: 'random', action: 'spin', names: ['An', 'Bình'], index: 1, jitter: 0 });
    expect(indexAtPointer(stopRotation(0, spin.index, spin.candidates.length, 8, spin.jitter), 2)).toBe(1);

    act(() => vi.advanceTimersByTime(RANDOM_SPIN_MS));
    expect(result.current.spinning).toBe(false);
    expect(result.current.result).toBe('Bình');
    expect(broadcast).toHaveBeenLastCalledWith({ type: 'random', action: 'result', name: 'Bình', index: 1 });
  });

  it('dọn hẹn giờ khi rời phòng giữa lúc quay', () => {
    const { result, broadcast, unmount } = setup();
    act(() => result.current.toggle());
    act(() => result.current.pick());
    broadcast.mockClear();
    unmount();
    vi.advanceTimersByTime(RANDOM_SPIN_MS * 2);
    expect(broadcast).not.toHaveBeenCalled();
  });

  it('đóng giữa lúc quay thì không gửi kết quả', () => {
    const { result, broadcast } = setup();
    act(() => result.current.toggle());
    act(() => result.current.pick());
    act(() => result.current.close());
    broadcast.mockClear();
    act(() => vi.advanceTimersByTime(RANDOM_SPIN_MS));
    expect(broadcast).not.toHaveBeenCalled();
    expect(result.current.result).toBeNull();
  });

  it('phía HS: dựng bánh xe theo danh sách host gửi và hiện tên trúng', () => {
    const { result } = setup({ isHost: false, selfId: 'hs1' });
    act(() => result.current.handleEvent({ type: 'random', action: 'spin', names: ['An', 'Bình', 'Chi'], index: 2, jitter: 0.1 }));
    expect(result.current.show).toBe(true);
    expect(result.current.spinning).toBe(true);
    expect(result.current.wheelCandidates.map((c) => c.name)).toEqual(['An', 'Bình', 'Chi']);
    expect(result.current.spin).toMatchObject({ index: 2, jitter: 0.1 });
    act(() => result.current.handleEvent({ type: 'random', action: 'result', name: 'Chi' }));
    expect(result.current.spinning).toBe(false);
    expect(result.current.result).toBe('Chi');
  });

  it('phía HS: gói spin kiểu cũ (không có names) vẫn hiện, bánh xe dùng người trong phòng trừ GV', () => {
    const { result } = setup({ isHost: false, selfId: 'hs1' });
    act(() => result.current.handleEvent({ type: 'random', action: 'spin', name: 'An' }));
    expect(result.current.spinning).toBe(true);
    expect(result.current.spin).toBeNull();
    expect(result.current.wheelCandidates.map((c) => c.identity)).toEqual(['hs1', 'hs2', 'khach']);
  });
});
