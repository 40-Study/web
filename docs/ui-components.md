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
