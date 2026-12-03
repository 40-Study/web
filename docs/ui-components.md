# UI components (shadcn/ui)

`src/components/ui` là thư viện component DUY NHẤT của web: shadcn/ui (style `new-york`, Radix UI + Tailwind + `cva`),
cấu hình ở `components.json`. Màu, bo góc, bóng lấy từ biến CSS trong `src/app/globals.css` (`--background`, `--primary`,
`--accent`, `--border`, `--input`, `--ring`, `--radius`...) đã ánh xạ về bảng màu ForteX cho sáng và tối. Đổi biến ở đó rồi
chạy `npm run design:sync`.

## Quy tắc

- Chỉ dùng primitive trong `@/components/ui`. Không viết `<button>`, `<select>`, `<textarea>`, `<input type="checkbox|radio">`
  thô, không tự dựng modal, dropdown, tooltip, tab bằng `div` + `fixed inset-0`/`role="menu"`.
- Không tạo "nút" bằng class (`<Link className="bg-primary rounded-lg px-4 py-2 ...">`): dùng `<Button asChild><Link .../></Button>`.
- Cần biến thể mới thì thêm vào primitive (cva) chứ không ghi đè class ở nơi gọi.
- Kiểm tra máy đọc được: `npm run check:ui` (AST, `scripts/check-ui-primitives.mjs`) liệt kê mọi vi phạm theo thư mục và thoát 1 nếu còn;
  `--files` in tệp:dòng theo loại, `--json out.json`, `--report` không đổi exit code. Loại: `raw-button/input/select/textarea/dialog/label/table`,
  `hand-rolled-overlay/menu/tooltip/tabs/toggle`, `button-look` (link/div dựng giao diện nút: dùng `Button asChild`/`buttonVariants`),
  `chip-badge` (dùng `Badge`), `role-button`. Ngoại lệ có lý do: dòng liền trước ghi comment `ui-primitives-ignore: <lý do>`.
  Đích cuối của việc chuyển đổi: `npm run check:ui` báo 0 vi phạm.
- ESLint `react/forbid-elements` (warn) báo `button/select/textarea/input` thô ngoài `components/ui`. `<input type="file|hidden">`
  hợp lệ thì thêm `// eslint-disable-next-line react/forbid-elements -- <lý do>`.
- Thêm component shadcn mới: `npx shadcn@2.3.0 add <tên>` (style new-york, Tailwind v3), rồi chỉnh class cho khớp token ForteX.

## Primitive

| Cần | Dùng | Ghi chú |
|-----|------|---------|
| Nút | `Button` | variant: `default` `destructive` `destructiveGhost` `outline` `secondary` `ghost` `link`; size: `default` `sm` `lg` `icon`; `isLoading` + `loadingText`; `asChild` cho `<Link>`. Nút `size="icon"` bắt buộc có `aria-label`. |
| Ô nhập | `Input`, `Textarea` | Có sẵn `label`, `error`, `helperText`; `Input type="password"` tự có nút hiện/ẩn. `TimeInput24h` cho giờ 24h. |
| Nhãn | `Label` | Radix Label. |
| Chọn một | `Select` (`SelectTrigger` `SelectValue` `SelectContent` `SelectItem` `SelectGroup` `SelectLabel`) | Radix. `SelectItem value` không được rỗng; giá trị rỗng hiện placeholder. Gõ chữ không dấu nhảy tới mục có dấu. |
| Chọn nhiều/bật tắt | `Checkbox`, `Switch`, `RadioGroup`, `Toggle`, `ToggleGroup` | `onCheckedChange(boolean)`; trạng thái nằm ở `aria-checked`/`data-state`. |
| Khoảng giá trị | `Slider` | `value: number[]`, `onValueChange`; hai giá trị = hai thumb. |
| Tab | `Tabs` `TabsList` `TabsTrigger` `TabsContent` | Điều khiển bằng `value`/`onValueChange` hoặc `defaultValue`. |
| Hộp thoại | `Dialog` (+`DialogContent` `DialogHeader` `DialogTitle` `DialogDescription` `DialogFooter`), `AlertDialog`, `Sheet` | Luôn có `DialogTitle` (dùng `className="sr-only"` nếu ẩn). `Dialog` điều khiển bằng `open` tự trả focus về nút đã mở. Xác nhận xoá: `ConfirmDialog` (`components/common`). |
| Popup/menu | `Popover`, `DropdownMenu`, `Tooltip` | `TooltipProvider` đã nằm ở `Providers`. Menu hành động dùng `DropdownMenu`, không tự dựng `role="menu"`. |
| Hiển thị | `Card`, `Badge` (+`BadgeRemoveButton`), `Avatar`, `ProgressBar`/`Progress`, `Skeleton`, `Table`, `Separator`, `ScrollArea`, `EmptyState`, `SafeImage` | |
| Form RHF | `Form` `FormField` `FormItem` `FormLabel` `FormControl` `FormMessage` | Dùng với `react-hook-form` + `zod`. |

## Test

Radix chỉ dựng mục của `Select`/`DropdownMenu` khi mở và đặt `aria-hidden` lên phần còn lại của trang khi có hộp thoại/danh sách
mở. Test: mở trigger trước rồi mới tìm `option`/`menuitem` (trên `screen`, không phải `within(dialog)` vì popup nằm trong portal);
trigger của `Select` là `role="combobox"`; query phần trang phía sau hộp thoại dùng `{ hidden: true }`. `vitest.setup.ts` đã
bổ sung `ResizeObserver`, pointer capture, `scrollIntoView` cho jsdom.

## Ngoại lệ so với shadcn gốc (mở rộng ForteX trên nền shadcn)

Mọi primitive lấy nguồn shadcn new-york; chỉ các chỗ sau có thêm hành vi mà shadcn không có và 275+ chỗ gọi đang dùng:

| Primitive | Phần thêm | Lý do |
|-----------|-----------|-------|
| `Button` | variant `destructiveGhost`, `isLoading`/`loadingText`, cảnh báo icon thiếu `aria-label`, asChild gộp class bằng tailwind-merge | Chỗ gọi hiện hữu; Radix Slot chỉ nối chuỗi class |
| `Input`, `Textarea` | `label`, `error`, `helperText`, nút hiện/ẩn mật khẩu, class dùng chung `field-styles.ts` | Một chuẩn nhãn + lỗi + `aria-describedby` cho ~100 form; không có tương đương trong shadcn (shadcn dùng `Form`) |
| `Checkbox` | `onCheckedChange(boolean)` (bỏ `"indeterminate"`) | Chỗ gọi truyền thẳng `setState` boolean |
| `Select` | `textValue` bỏ dấu cho gõ-để-nhảy | Gõ "tat" phải khớp "Tất cả" như `<select>` gốc |
| `Tabs` | thêm đường click khi tab chưa chọn | Radix chỉ kích hoạt ở mousedown/focus |
| `Dialog` | cấu trúc khung ngoài + khối `p-6`, nút X là con trực tiếp, trả focus về nút mở khi không có `DialogTrigger`, overlay cuộn | Giữ class của ~120 chỗ gọi; Radix chỉ trả focus về `DialogTrigger` |
| `Card` | prop `hoverable` | 2 chỗ gọi |
| `Badge` | variant gamification/giải đấu, `BadgeRemoveButton` | Thiết kế ForteX |
| `Skeleton` | prop `variant` | 3 chỗ gọi |
| `Avatar` | bản dựng sẵn (chữ viết tắt, trạng thái, SafeImage) cùng `AvatarRoot/AvatarImage/AvatarFallback` gốc | 29 chỗ gọi; test ghim DOM |
| `ProgressBar` | màu theo ngữ cảnh, dựng trên `Progress` gốc | 12 chỗ gọi |
| `EmptyState`, `LoadingScreen`, `SafeImage`, `SkipLink`, `VisuallyHidden`, `TimeInput24h` | không có trong shadcn | Thành phần riêng của app |
