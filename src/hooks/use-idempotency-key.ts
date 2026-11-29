import { useCallback, useRef } from "react";
import { v4 as uuidv4 } from "uuid";

/**
 * Idempotency-Key cho thao tác tiêu xu (mua thẻ đóng băng, đổi quà).
 *
 * Vì sao giữ key theo "ý định" thay vì sinh mới mỗi lần bấm: mạng chập chờn hay 5xx thì người dùng bấm lại, request
 * thứ hai phải mang CÙNG key để backend trả lại kết quả lần đầu (không trừ xu hai lần). 409 (thiếu xu, hết hàng) backend
 * không lưu, nên thử lại cùng key vẫn đúng. Chỉ sau khi THÀNH CÔNG mới bỏ key: lần mua kế tiếp là ý định mới, dùng lại
 * key cũ sẽ bị backend replay kết quả cũ và không mua thêm gì. `scope` đổi (vd. chọn phần quà khác) cũng ra key mới.
 */
export function useIdempotencyKey() {
  const ref = useRef<{ scope: string; key: string } | null>(null);

  const keyFor = useCallback((scope: string) => {
    if (ref.current?.scope !== scope) ref.current = { scope, key: uuidv4() };
    return ref.current.key;
  }, []);

  const reset = useCallback(() => {
    ref.current = null;
  }, []);

  return { keyFor, reset };
}
