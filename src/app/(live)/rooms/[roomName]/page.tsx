import RoomClient from './RoomClient';
import { joinLivestream } from './join-livestream';
import { forbiddenFlagsFromCode } from '@/lib/meet/forbidden-code';
import { HttpError, serverApi } from '@/lib/server-api';
import { RoomUnavailableNotice } from './room-unavailable-notice';
import { describeRoomUnavailable, type RoomUnavailableInfo, type RoomUnavailableInput } from './room-unavailable-reason';

/** Trạng thái buổi để chọn thông điệp; lỗi HTTP chỉ ghi lại mã (401/404), lỗi khác coi như không biết. */
async function readSessionBrief(sessionId: string): Promise<RoomUnavailableInput> {
  try {
    const session = await serverApi.get<{ status?: string; scheduled_at?: string }>(`/livestream/${encodeURIComponent(sessionId)}`);
    return { session };
  } catch (err) {
    return err instanceof HttpError ? { fetchStatus: err.status } : {};
  }
}

/**
 * H5 fix (plans/reports/code-reviewer-260909-1340-web-logic-integration.md):
 * LiveKit token trước đây đi qua query string (?token=...) — lưu vào lịch sử
 * trình duyệt / access log / Referer. Không có nơi nào trong web thực sự
 * truyền token qua URL này (đã grep), nên route trước đó luôn nhận
 * token="" và không hoạt động.
 *
 * Fix: lấy token qua POST /livestream/:id/join ở SERVER (cookie httpOnly
 * forward qua serverApi), sessionId = roomName. Token/serverUrl không bao
 * giờ xuất hiện trên URL.
 */

export default async function RoomPage({
  params,
}: {
  params: Promise<{ roomName: string }>;
}) {
  const { roomName } = await params;
  const { result: join, forbiddenCode, user } = await joinLivestream(roomName);

  if (!join?.token || !join?.server_url || !user) {
    // I2 (review vòng 2 web PR #18): trước đây chỉ phân nhánh NOT_SESSION_MEMBER
    // — học sinh bị đuổi (KICKED) rồi F5 thấy nhầm thông báo chung chung.
    const { isNotMember, isKicked } = forbiddenFlagsFromCode(forbiddenCode);

    // Còn lại (không phải 403 uỷ quyền): API tham gia không nói LÝ DO, nên đọc trạng thái buổi để báo đúng
    // (chưa bắt đầu + giờ bắt đầu / đã kết thúc / đã huỷ / chưa đăng nhập) thay cho một câu chung chung.
    const info: RoomUnavailableInfo = isNotMember
      ? {
          heading: 'Bạn không thuộc lớp này.',
          detail:
            'Buổi học trực tiếp này chỉ dành cho học sinh của lớp được gán. Liên hệ giáo viên nếu bạn nghĩ đây là nhầm lẫn.',
          showRecordings: false,
          backTo: 'courses',
          showLogin: false,
        }
      : isKicked
        ? {
            heading: 'Bạn đã bị mời ra khỏi buổi học này.',
            detail: 'Giáo viên đã yêu cầu bạn rời khỏi buổi học. Liên hệ giáo viên nếu bạn nghĩ đây là nhầm lẫn.',
            showRecordings: false,
            backTo: 'courses',
            showLogin: false,
          }
        : describeRoomUnavailable(await readSessionBrief(roomName), new Date());

    return <RoomUnavailableNotice roomName={roomName} info={info} hideRecordings={isNotMember || isKicked} />;
  }

  return (
    <RoomClient
      sessionId={roomName}
      initialUser={{ id: user.id, name: user.full_name || user.username }}
      token={join.token}
      serverUrl={join.server_url}
      livekitRoomName={join.room_name ?? ''}
    />
  );
}
