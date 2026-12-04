/**
 * Gửi một sự kiện lên kênh dữ liệu LiveKit (topic "whiteboard") — kênh này
 * chở cả nét vẽ lẫn giơ tay, xin chia sẻ màn hình, xin rời lớp, hẹn giờ...
 *
 * Trước đây lỗi `publishData` bị `catch {}` nuốt trọn: khi bảng khoá, backend
 * tắt CanPublishData của học sinh nên mọi thao tác trên hỏng im lặng (bug
 * "khoá bảng vẽ làm hỏng giơ tay, chat, xin share"). Giờ lỗi luôn được log và
 * báo cho người dùng qua `onError` — trừ con trỏ chuột (gửi liên tục, mất một
 * gói không sao) chỉ log để không dội thông báo.
 */
export interface RoomDataPublisher {
  publishData: (payload: Uint8Array, options: { reliable: boolean; topic: string }) => Promise<unknown>;
}

export async function publishRoomData(
  participant: RoomDataPublisher,
  event: { type?: string } & Record<string, unknown>,
  onError?: (message: string) => void
): Promise<boolean> {
  // Cursor: unreliable (nhanh), còn lại: reliable
  const reliable = event.type !== 'cursor';
  try {
    const payload = new TextEncoder().encode(JSON.stringify(event));
    await participant.publishData(payload, { reliable, topic: 'whiteboard' });
    return true;
  } catch (error) {
    console.error('[VideoTab] Không gửi được sự kiện lên phòng:', event.type, error);
    if (reliable) onError?.(ROOM_DATA_SEND_ERROR);
    return false;
  }
}

export const ROOM_DATA_SEND_ERROR =
  'Không gửi được tới phòng học (giơ tay, yêu cầu, bảng vẽ...). Kiểm tra kết nối rồi thử lại.';
