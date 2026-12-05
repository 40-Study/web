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
  `chip-badge` (dùng `Badge`), `role-button`, `dom-created-control` (`createElement("input"...)`), `raw-html-string` (HTML dựng bằng chuỗi). Quét cả `.ts`. Ngoại lệ có lý do: dòng liền trước ghi comment `ui-primitives-ignore: <lý do>`.
  CI (Web CI) chạy `npm run check:ui` và chặn merge khi còn vi phạm.
- ESLint `react/forbid-elements` (error, chặn lint trong CI) báo `button/select/textarea/input` thô ngoài `components/ui`. `<input type="file|hidden">`
  hợp lệ thì thêm `// eslint-disable-next-line react/forbid-elements -- <lý do>`.
- Thêm component shadcn mới: `npx shadcn@2.3.0 add <tên>` (style new-york, Tailwind v3), rồi chỉnh class cho khớp token ForteX.

## Primitive

| Cần | Dùng | Ghi chú |
|-----|------|---------|
| Nút | `Button` | variant: `default` `destructive` `destructiveGhost` `outline` `secondary` `ghost` `link`; size: `default` `sm` `lg` `icon`; `isLoading` + `loadingText`; `asChild` cho `<Link>`. Nút `size="icon"` bắt buộc có `aria-label`. |
| Ô nhập | `Input`, `Textarea` | Có sẵn `label`, `error`, `helperText`; `Input type="password"` tự có nút hiện/ẩn. `TimeInput24h` cho giờ 24h. |
| Nhãn | `Label` | Radix Label. |
| Chọn một | `Select` (`SelectTrigger` `SelectValue` `SelectContent` `SelectItem` `SelectGroup` `SelectLabel`) | Radix. `SelectContent` tự giới hạn bề rộng theo viewport (`max-w-[calc(100vw-1rem)]`), không cần đặt thêm ở chỗ gọi. `SelectItem value` không được rỗng; giá trị rỗng hiện placeholder. Gõ chữ không dấu nhảy tới mục có dấu. |
| Chọn nhiều/bật tắt | `Checkbox`, `Switch`, `RadioGroup`, `Toggle`, `ToggleGroup` | `onCheckedChange` của Checkbox nhận `CheckedState` (so `=== true`), của Switch nhận boolean; trạng thái nằm ở `aria-checked`/`data-state`. |
| Khoảng giá trị | `Slider` | `value: number[]`, `onValueChange`; hai giá trị = hai thumb. |
| Tab | `Tabs` `TabsList` `TabsTrigger` `TabsContent` | Điều khiển bằng `value`/`onValueChange` hoặc `defaultValue`. |
| Hộp thoại | `Dialog` (+`DialogContent` `DialogHeader` `DialogTitle` `DialogDescription` `DialogFooter`), `AlertDialog`, `Sheet` | Luôn có `DialogTitle` (dùng `className="sr-only"` nếu ẩn). `Dialog` điều khiển bằng `open` tự trả focus về nút đã mở. Xác nhận xoá: `ConfirmDialog` (`components/common`). |
| Popup/menu | `Popover`, `DropdownMenu`, `Tooltip` | `TooltipProvider` đã nằm ở `Providers`. Menu hành động dùng `DropdownMenu`, không tự dựng `role="menu"`. |
| Hiển thị | `Card`, `Badge` (+`BadgeRemoveButton`), `Avatar`, `ProgressBar`/`Progress`, `Skeleton`, `Table`, `Separator`, `ScrollArea`, `EmptyState`, `SafeImage` | |
| Form RHF | `Form` `FormField` `FormItem` `FormLabel` `FormControl` `FormMessage` | Dùng với `react-hook-form` + `zod`. |

## Test

Radix chỉ dựng mục của `Select`/`DropdownMenu` khi mở và đặt `aria-hidden` lên phần còn lại của trang khi có hộp thoại/danh sách
mở. Test: mở trigger trước rồi mới tìm `option`/`menuitem` (trên `screen`, không phải `within(dialog)` vì popup nằm trong portal);
trigger của `Select` là `role="combobox"`; `TabsTrigger` Radix kích hoạt ở mousedown nên dùng `clickTab` (`@/test/utils`) hoặc `userEvent.click`; query phần trang phía sau hộp thoại dùng `{ hidden: true }`. `vitest.setup.ts` đã
bổ sung `ResizeObserver`, pointer capture, `scrollIntoView` cho jsdom.

## Ngoại lệ so với shadcn gốc (mở rộng ForteX trên nền shadcn)

Mọi primitive lấy nguồn shadcn new-york (Tabs, Checkbox, Switch, Table nguyên bản; chỉ đổi token/kích thước). Chỉ các chỗ sau có thêm hành vi mà shadcn không có và 275+ chỗ gọi đang dùng:

| Primitive | Phần thêm | Lý do |
|-----------|-----------|-------|
| `Button` | variant `destructiveGhost`, `isLoading`/`loadingText`, cảnh báo icon thiếu `aria-label`, asChild gộp class bằng tailwind-merge | Chỗ gọi hiện hữu; Radix Slot chỉ nối chuỗi class |
| `Input`, `Textarea` | `label`, `error`, `helperText`, nút hiện/ẩn mật khẩu, class dùng chung `field-styles.ts` | Một chuẩn nhãn + lỗi + `aria-describedby` cho ~100 form; không có tương đương trong shadcn (shadcn dùng `Form`) |
| `Select` | `textValue` bỏ dấu cho gõ-để-nhảy | Gõ "tat" phải khớp "Tất cả" như `<select>` gốc |
| `Dialog` | trả focus về nút mở khi không có `DialogTrigger` (lắng nghe focusin lúc đóng); chỉ nối `aria-describedby` khi có `DialogDescription`; `max-h` + cuộn mặc định; bo/nền/bóng ForteX | Radix chỉ trả focus về `DialogTrigger`; tránh cảnh báo thiếu mô tả. Cấu trúc (Overlay + Content, `p-6 gap-4` trên Content) là bản gốc |
| `Card` | prop `hoverable` | 2 chỗ gọi |
| `Badge` | variant gamification/giải đấu, `BadgeRemoveButton` | Thiết kế ForteX |
| `Skeleton` | prop `variant` | 3 chỗ gọi |
| `Slider` | `aria-label`/`aria-labelledby` của Root chuyển xuống từng Thumb; `thumbLabels` đặt tên riêng từng thumb của slider khoảng | Radix đặt `role=slider` trên Thumb |
| `Avatar` | bản dựng sẵn (chữ viết tắt, trạng thái, SafeImage) cùng `AvatarRoot/AvatarImage/AvatarFallback` gốc | 29 chỗ gọi; test ghim DOM |
| `ProgressBar` | màu theo ngữ cảnh, dựng trên `Progress` gốc | 12 chỗ gọi |
| `EmptyState`, `LoadingScreen`, `SafeImage`, `SkipLink`, `VisuallyHidden`, `TimeInput24h` | không có trong shadcn | Thành phần riêng của app |

## Biểu đồ (`ui/chart.tsx`)

Biểu đồ dùng recharts qua `ChartContainer` (mẫu shadcn `chart`): khai `config` (nhãn + màu `hsl(var(--chart-N))`, token sáng/tối trong globals.css), series dùng `fill="var(--color-<key>)"`, tooltip/legend là `ChartTooltipContent`/`ChartLegendContent`. Mỗi biểu đồ nằm trong thẻ có trạng thái rỗng riêng (xem `app/(teacher)/teacher/analytics/overview-*.tsx`). Không import `ui/chart` từ `ui/index.ts` để recharts chỉ vào bundle của trang cần.

## Vòng focus và "viền đôi"

Cả app có MỘT chỉ báo focus bàn phím: vầng sáng 3px sát mép (`focusRingClassName` trong `components/ui/field-styles.ts`: `focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/75`; 75% giữ tương phản ≥3:1 với nền theo WCAG 1.4.11). Điều khiển có viền thêm `focus-visible:border-ring`, nên khi focus ta thấy viền đổi màu cộng vầng sáng, không có viền thứ hai (`fieldBaseClassName` của Input/Textarea/SelectTrigger và variant `outline` của Button đã có). Checkbox và RadioGroup (16px) dùng `focus-visible:ring-2` để không phình to. Mọi primitive (Button, Input, Select, Tabs, Switch, Checkbox, RadioGroup, Toggle, Slider, nút đóng Dialog/Sheet) dùng chung hằng này; đổi diện mạo focus ở đó, không ghi đè ở chỗ gọi.

- Không dùng `ring-offset-*` cho focus: khoảng hở giữa viền và vòng chính là "viền đôi". Không dùng `outline` cùng lúc với `ring`.
- Rule `*:focus-visible` trong `globals.css` chỉ là dự phòng cho phần tử không tự định kiểu focus (link, `div tabindex`): cùng vòng mềm, nằm ở layer base nên mọi `focus-visible:ring-*` đè hẳn `box-shadow` của nó, không cộng dồn. Rule `forced-colors` giữ nguyên (viền CanvasText).
- Khung bọc có `focus-within:ring-*` chứa ô nhập bên trong: ô nhập phải tắt vòng của chính nó (`border-0 focus-visible:ring-0 focus-visible:shadow-none`) để chỉ còn một vòng ở khung (xem `global-search.tsx`).
- Mục đang chọn (thẻ, hàng danh sách) có viền trung tính: đổi viền sang màu nhấn rồi thêm đúng một vòng mảnh (`border-primary ring-1 ring-primary`), không để viền xám nằm trong vòng xanh.
- Thẻ lồng thẻ: thẻ con trong `Card` dùng nền `bg-muted/…` hoặc ngăn cách bằng `Separator`, không thêm một `Card`/`border rounded` sát mép thẻ cha.
- CSS tuỳ biến (FullCalendar, phòng live) không tự thêm `outline` cho `button`/`select` đã là primitive.

## Tầng z-index của overlay

Hộp thoại/ngăn kéo (`Dialog`, `AlertDialog`, `Sheet`: overlay + content) cùng tầng `z-[1100]`, nằm trên các panel nổi của phòng live (bộ đếm z-index bắt đầu từ 200, tối đa khoảng 1000). Popup (`Select`, `DropdownMenu`, `Popover`, `Tooltip`) ở `z-[1200]` để luôn nằm trên hộp thoại chứa chúng; toast (sonner) cao hơn cả hai. Cần tầng khác thì đổi cả hai: `className` cho content và `overlayClassName` cho lớp nền mờ.

## Panel ẩn và class display

Radix ẩn panel không hoạt động bằng thuộc tính `hidden` (chỉ khi `forceMount`) hoặc gỡ khỏi DOM. Thuộc tính `hidden` chỉ là `display:none` của trình duyệt nên class display của chỗ gọi (`flex`, `grid`) đè được và panel ẩn vẫn chiếm chỗ. `TabsContent` vì vậy luôn mang `data-[state=inactive]:hidden`. Primitive mới có nội dung ẩn bằng `data-state` (Collapsible, Accordion, v.v.) phải thêm class tương ứng ngay trong primitive. Hiện trong `components/ui` chỉ `TabsContent` ẩn nội dung kiểu này; Collapsible/Accordion chưa có.

## Trang lấp đầy màn hình (`h-app-main`)

Khung ứng dụng (`TeacherFrame`, `AppShellLayout`) đặt biến CSS `--app-main-h` = chiều cao còn lại của vùng nội dung (đã trừ header, đệm của `main` và thanh tab dưới ở mobile). Trang cần lấp đầy màn hình (AI Studio, `/ai-chat`, `/messages`) dùng `h-app-main` rồi chia bằng flex (`min-h-0 flex-1`, cuộn bên trong); không tự trừ pixel kiểu `h-[calc(100dvh-200px)]`, vì mỗi khung có phần trừ khác nhau và màn hình cao sẽ để lại dải trống. Không có biến thì `h-app-main` rơi về `100dvh - 4rem`.

### AI Studio là không gian làm việc, không phải trang

`/teacher/ai` tràn sát mép: `TeacherMain` (`components/layout/teacher-main.tsx`, vùng `main` của `TeacherFrame`) bỏ đệm `p-4 md:p-6` cho đường dẫn này và đặt lại `--app-main-h` chỉ trừ header, banner phí sàn và (mobile) thanh tab dưới. Studio không dùng `PageHeader`/`page-shell`: đầu trang là một thanh mảnh (`StudioToolbar`: lịch sử, tiêu đề, trạng thái AI, Tạo mới, Skills, Kết quả); hội thoại và panel kết quả liền sát nhau và sát mép (panel chỉ có viền trái, không lề, không bo góc). Mỗi lượt trả lời chỉ có một thẻ kết quả. Lưu vào bài giảng nằm ở nút "Lưu vào bài giảng" của panel (đã lưu thì header panel đổi "Bản nháp" thành "Đã lưu vào bài giảng" kèm link "Mở khoá học") và chip bài giảng ở ô nhập. Màn hình đầu của Studio lớn dần theo chiều cao có sẵn (`[@media(min-height:...)]`), không theo chiều rộng, để laptop thấp không bị cắt.

Tin nhắn của giảng viên (`/messages` trong khung giảng viên) cũng là không gian làm việc: `TeacherMain` bỏ đệm cho `/messages`, trang dùng thanh mảnh (h-14) và đặt danh sách + hội thoại sát mép trên một mặt phẳng `bg-card` cao hết vùng nội dung (`MessagesSurface`). Học viên và phụ huynh vẫn dùng thẻ `Card` trong `page-shell`.

### Sidebar giảng viên thu gọn được

`TeacherSidebar` thu về thanh biểu tượng (`w-14`; nhãn thành tooltip shadcn `Tooltip`, nút thu gọn/mở rộng ở cuối menu). Trạng thái do `useTeacherSidebarCollapsed` giữ, nhớ ở localStorage (có try/catch) theo hai phạm vi: AI Studio (`/teacher/ai`) mặc định thu gọn, các trang giảng viên khác mặc định mở; chỉnh ở phạm vi này không đổi phạm vi kia. Không dùng chung `useSidebarStore` với sidebar học viên.

## Khung trang và đầu trang (`page-shell`, `PageHeader`)

Mọi trang trong khu đã đăng nhập (học viên, phụ huynh, giảng viên, admin) dùng chung: `PageHeader` (`@/components/common/page-header`) cho tiêu đề, mô tả mờ và nút bên phải, và lớp `page-shell` (globals.css) cho lề: `px-4 sm:px-6 py-6`, rộng `max-w-6xl`. Thêm `page-shell-narrow` (3xl) cho form và danh sách một cột, `page-shell-wide` (1600px) cho lịch, bảng và dashboard. Trang trong khung giảng viên (đã có đệm riêng) thêm `page-shell-flush` để không đệm đôi. Không tự dựng `<h1>` hay đặt `mx-auto max-w-* px-*` riêng cho từng trang.

Thẻ nội dung dùng `Card`; nếu phải dựng bằng thẻ ngữ nghĩa khác (`section`, `form`, `ul`) thì dùng đúng bộ lớp của `Card`: `rounded-2xl border border-border bg-card shadow-card`. Hàng nhỏ lồng bên trong một thẻ giữ `rounded-xl` để bo nhỏ hơn thẻ chứa.

Tiêu đề của thẻ/khối trong trang là `<h2 className="text-base font-semibold text-foreground">` (không dùng `text-lg`/`text-xl` hay `dark:text-gray-*`). Tên của một đối tượng (khoá học, lớp, đơn), tiêu đề hộp thoại, trạng thái lỗi/rỗng và banner không thuộc quy tắc này.

### Ô nhập gọn và panel lịch sử của AI Studio

`StudioComposer` là ô nhập một dòng (tự cao lên tới 160px rồi cuộn) với một hàng nút biểu tượng nhỏ: thêm tệp, gắn skill (tooltip, chỉ hiện khi chưa gắn skill), gắn bài giảng (`LessonPickButton`, hiện số bài đã chọn) và nút gửi tròn; chip skill, tài liệu và bài giảng đã gắn nằm trên ô nhập. Từ `lg` trở lên, lịch sử hội thoại là panel bên trái (`StudioHistoryPanel`) thay cho nút và ngăn trượt: mở rộng (`w-64`, tìm kiếm, danh sách) hoặc thu gọn thành thanh biểu tượng (`w-12`, tooltip). Trạng thái do `useStudioHistoryCollapsed` giữ, nhớ ở localStorage (try/catch); chưa có lựa chọn thì mở sẵn từ 1440px trở lên, hẹp hơn thì thu gọn. Dưới `lg` vẫn là ngăn trượt (`StudioHistoryDrawer`), cả hai dùng chung `StudioHistoryList`.
