import { describe, expect, it } from 'vitest';
import { classCandidates, indexAtPointer, inRoomCandidates, pickIndex, stopRotation } from './random-picker';

describe('stopRotation', () => {
  it('dừng đúng ô đã chọn với mọi số người, góc hiện tại và độ lệch', () => {
    for (const total of [1, 2, 3, 5, 7, 12, 31]) {
      for (let index = 0; index < total; index++) {
        for (const current of [0, 37.5, 1234, -90, 9999.9]) {
          for (const jitter of [-0.5, -0.2, 0, 0.3, 0.5]) {
            const r = stopRotation(current, index, total, 8, jitter);
            expect(indexAtPointer(r, total)).toBe(index);
            expect(r - current).toBeGreaterThanOrEqual(8 * 360);
            expect(r - current).toBeLessThan(9 * 360);
          }
        }
      }
    }
  });

  it('không quay khi không có ai', () => {
    expect(stopRotation(42, 0, 0)).toBe(42);
  });
});

describe('pickIndex', () => {
  it('trả index trong khoảng, -1 khi rỗng', () => {
    expect(pickIndex(0)).toBe(-1);
    expect(pickIndex(4, () => 0)).toBe(0);
    expect(pickIndex(4, () => 0.9999)).toBe(3);
    expect(pickIndex(4, () => 1)).toBe(3);
  });
});

describe('inRoomCandidates', () => {
  const people = [
    { identity: 'gv', name: 'Cô Lan' },
    { identity: 'hs1', name: 'An' },
    { identity: 'gv2', name: 'Thầy Phụ' },
    { identity: 'hs2', name: 'Bình' },
  ];

  it('bỏ host và chính mình', () => {
    expect(inRoomCandidates(people, { hostId: 'gv', selfId: 'gv2' }).map((p) => p.identity)).toEqual(['hs1', 'hs2']);
  });

  it('có danh sách lớp thì chỉ giữ học viên của lớp', () => {
    expect(
      inRoomCandidates(people, { hostId: 'gv', selfId: 'gv', rosterIds: new Set(['hs2']) }).map((p) => p.identity),
    ).toEqual(['hs2']);
  });

  it('phòng chỉ có GV thì rỗng', () => {
    expect(inRoomCandidates([people[0]], { hostId: 'gv', selfId: 'gv' })).toEqual([]);
  });
});

describe('classCandidates', () => {
  it('chỉ lấy học viên đang học', () => {
    expect(
      classCandidates([
        { student_id: 'a', name: 'A', status: 'active' },
        { student_id: 'b', name: 'B', status: 'dropped' },
        { student_id: 'c', name: 'C', status: 'completed' },
        { student_id: 'd', name: 'D' },
      ]),
    ).toEqual([
      { identity: 'a', name: 'A' },
      { identity: 'd', name: 'D' },
    ]);
  });
});
