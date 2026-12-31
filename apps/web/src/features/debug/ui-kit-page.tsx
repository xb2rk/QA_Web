import {
  Bell,
  Bold,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Info,
  Italic,
  Mail,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useState, type ReactNode, type FormEvent } from 'react';
import { toast } from 'sonner';
import { BrandLockup } from '@/components/layout/brand';
import { EmptyState } from '@/components/patterns/empty-state';
import { ErrorState } from '@/components/patterns/error-state';
import { FormField } from '@/components/patterns/form-field';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Progress } from '@/components/ui/progress';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Toggle } from '@/components/ui/toggle';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function Swatch({ name, className }: { name: string; className: string }) {
  return (
    <div className="space-y-1.5">
      <div className={`h-14 rounded-control border border-line ${className}`} />
      <p className="text-xs text-muted">{name}</p>
    </div>
  );
}

export function DebugUiKitPage() {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>();
  const [search, setSearch] = useState('');
  const [notes, setNotes] = useState('');
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [notifyDesktop, setNotifyDesktop] = useState(false);
  const [priority, setPriority] = useState('normal');
  const [env, setEnv] = useState<string | undefined>();
  const [sliderValue, setSliderValue] = useState([40]);
  const [progress, setProgress] = useState(62);
  const [bold, setBold] = useState(false);
  const [italic, setItalic] = useState(true);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const hasError = !email.trim();
    setEmailError(hasError ? 'Vui lòng nhập email.' : undefined);
    if (!hasError) toast.success('Form hợp lệ (demo giao diện).');
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-brand">UI Kit</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Thư viện component</h1>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-muted">
          Gallery các component dùng chung Aether Heritage: trạng thái, bàn phím, focus, hover và bố
          cục. Dữ liệu ở đây là minh họa giao diện, không phải dữ liệu nghiệp vụ.
        </p>
      </div>

      <Tabs defaultValue="form">
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="form">Form control</TabsTrigger>
          <TabsTrigger value="selection">Lựa chọn</TabsTrigger>
          <TabsTrigger value="overlay">Overlay</TabsTrigger>
          <TabsTrigger value="feedback">Phản hồi & dữ liệu</TabsTrigger>
          <TabsTrigger value="display">Hiển thị</TabsTrigger>
        </TabsList>

        <TabsContent value="form" className="space-y-4">
          <Section
            title="Input, Search, Textarea"
            description="Trạng thái mặc định, hover, focus-visible, disabled, read-only và lỗi (aria-invalid)."
          >
            <div className="grid gap-5 xl:grid-cols-2">
              <form className="space-y-4" onSubmit={handleSubmit} noValidate>
                <FormField
                  label="Email"
                  htmlFor="kit-email"
                  hint="Dùng để kiểm tra hint và lỗi."
                  error={emailError}
                  required
                >
                  <Input
                    id="kit-email"
                    type="email"
                    placeholder="ten@garena.vn"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </FormField>
                <FormField
                  label="Tìm kiếm"
                  htmlFor="kit-search"
                  hint="Input có icon, dùng cho bộ lọc/tìm nhanh."
                >
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle"
                      aria-hidden="true"
                    />
                    <Input
                      id="kit-search"
                      className="pl-9"
                      placeholder="Tìm theo tên, email..."
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </div>
                </FormField>
                <FormField label="Ghi chú" htmlFor="kit-notes" hint={`${notes.length}/200 ký tự.`}>
                  <Textarea
                    id="kit-notes"
                    placeholder="Nhập mô tả ngắn..."
                    maxLength={200}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                  />
                </FormField>
                <div className="flex gap-2">
                  <Button type="submit">Kiểm tra form</Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setEmail('');
                      setNotes('');
                      setSearch('');
                      setEmailError(undefined);
                    }}
                  >
                    Xóa
                  </Button>
                </div>
              </form>

              <div className="space-y-4">
                <FormField label="Chỉ đọc" htmlFor="kit-readonly">
                  <Input id="kit-readonly" value="admin@garena.vn" readOnly />
                </FormField>
                <FormField label="Bị khóa" htmlFor="kit-disabled">
                  <Input id="kit-disabled" value="Không thể chỉnh sửa" disabled />
                </FormField>
                <FormField label="Lỗi sẵn" htmlFor="kit-invalid" error="Giá trị không hợp lệ.">
                  <Input id="kit-invalid" defaultValue="abc" aria-invalid={true} />
                </FormField>
                <div className="grid gap-1.5">
                  <Label htmlFor="kit-plain">Label + Input thường</Label>
                  <Input id="kit-plain" placeholder="Placeholder" />
                </div>
              </div>
            </div>
          </Section>

          <Section
            title="Select & Dropdown"
            description="Select Radix cho giá trị form; DropdownMenu cho hành động."
          >
            <div className="flex flex-wrap items-end gap-4">
              <div className="grid w-full max-w-xs gap-1.5">
                <Label htmlFor="kit-env">Môi trường</Label>
                <Select value={env} onValueChange={setEnv}>
                  <SelectTrigger id="kit-env" aria-label="Chọn môi trường">
                    <SelectValue placeholder="Chọn môi trường" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="staging">Staging</SelectItem>
                    <SelectItem value="production">Production</SelectItem>
                    <SelectItem value="local">Local</SelectItem>
                    <SelectItem value="disabled" disabled>
                      Đã khóa (disabled)
                    </SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted">Giá trị: {env ?? 'chưa chọn'}</p>
              </div>

              <div className="grid w-full max-w-xs gap-1.5">
                <Label>Ưu tiên</Label>
                <Select value={priority} onValueChange={setPriority}>
                  <SelectTrigger aria-label="Chọn ưu tiên">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Thấp</SelectItem>
                    <SelectItem value="normal">Bình thường</SelectItem>
                    <SelectItem value="high">Cao</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline">
                    Hành động
                    <ChevronDown aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuLabel>Quản lý</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => toast('Đã chọn Sao chép (demo).')}>
                    <Copy aria-hidden="true" />
                    Sao chép
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => toast('Đã chọn Cài đặt (demo).')}>
                    <Settings aria-hidden="true" />
                    Cài đặt
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-danger data-[highlighted]:text-danger"
                    onSelect={() => toast.error('Hành động nguy hiểm (demo).')}
                  >
                    <Trash2 aria-hidden="true" />
                    Xóa
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled>Không khả dụng</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" aria-label="Thêm tùy chọn">
                    <SlidersHorizontal aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem>
                    <Check aria-hidden="true" />
                    Đang bật
                  </DropdownMenuItem>
                  <DropdownMenuItem>Đã tắt</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </Section>
        </TabsContent>

        <TabsContent value="selection" className="space-y-4">
          <Section
            title="Checkbox, Radio, Switch"
            description="Control lựa chọn có label, trạng thái disabled và keyboard/focus rõ ràng."
          >
            <div className="grid gap-6 md:grid-cols-3">
              <div className="space-y-3">
                <p className="text-sm font-medium text-ink">Checkbox</p>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-body">
                  <Checkbox
                    checked={notifyEmail}
                    onCheckedChange={(v) => setNotifyEmail(v === true)}
                  />
                  Gửi email thông báo
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-body">
                  <Checkbox
                    checked={notifyDesktop}
                    onCheckedChange={(v) => setNotifyDesktop(v === true)}
                  />
                  Thông báo desktop
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
                  <Checkbox disabled />
                  Tùy chọn bị khóa
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-body">
                  <Checkbox checked="indeterminate" aria-label="Chọn một phần" />
                  Trạng thái indeterminate
                </label>
              </div>

              <div className="space-y-3">
                <p className="text-sm font-medium text-ink">RadioGroup</p>
                <RadioGroup value={priority} onValueChange={setPriority} aria-label="Mức ưu tiên">
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-body">
                    <RadioGroupItem value="low" />
                    Thấp
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-body">
                    <RadioGroupItem value="normal" />
                    Bình thường
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-body">
                    <RadioGroupItem value="high" />
                    Cao
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
                    <RadioGroupItem value="locked" disabled />
                    Bị khóa
                  </label>
                </RadioGroup>
              </div>

              <div className="space-y-3">
                <p className="text-sm font-medium text-ink">Switch</p>
                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-control border border-line bg-soft px-3 py-2 text-sm">
                  <span className="text-body">Bật thông báo email</span>
                  <Switch
                    checked={notifyEmail}
                    onCheckedChange={setNotifyEmail}
                    aria-label="Bật thông báo email"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-control border border-line bg-soft px-3 py-2 text-sm">
                  <span className="text-body">Bật thông báo desktop</span>
                  <Switch
                    checked={notifyDesktop}
                    onCheckedChange={setNotifyDesktop}
                    aria-label="Bật thông báo desktop"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 rounded-control border border-line bg-soft px-3 py-2 text-sm text-muted">
                  <span>Bị khóa</span>
                  <Switch disabled aria-label="Switch bị khóa" />
                </label>
              </div>
            </div>
          </Section>

          <Section
            title="Slider, Progress, Toggle"
            description="Điều khiển giá trị và trạng thái bật/tắt."
          >
            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <Label>Slider</Label>
                    <span className="text-muted">{sliderValue[0]}%</span>
                  </div>
                  <Slider
                    value={sliderValue}
                    onValueChange={setSliderValue}
                    max={100}
                    step={1}
                    aria-label="Mức độ"
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <Label>Progress</Label>
                    <span className="text-muted">{progress}%</span>
                  </div>
                  <Progress value={progress} aria-label="Tiến độ" />
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setProgress((v) => Math.max(0, v - 10))}
                    >
                      -10%
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setProgress((v) => Math.min(100, v + 10))}
                    >
                      +10%
                    </Button>
                  </div>
                </div>
              </div>
              <div className="space-y-3">
                <p className="text-sm font-medium text-ink">Toggle</p>
                <div className="flex flex-wrap gap-2">
                  <Toggle pressed={bold} onPressedChange={setBold} aria-label="In đậm">
                    <Bold aria-hidden="true" />
                    Đậm
                  </Toggle>
                  <Toggle pressed={italic} onPressedChange={setItalic} aria-label="In nghiêng">
                    <Italic aria-hidden="true" />
                    Nghiêng
                  </Toggle>
                  <Toggle aria-label="Đính kèm lịch">
                    <Calendar aria-hidden="true" />
                    Lịch
                  </Toggle>
                  <Toggle disabled aria-label="Bị khóa">
                    Bị khóa
                  </Toggle>
                </div>
                <p className="text-xs text-muted">
                  Trạng thái:{' '}
                  {[bold ? 'đậm' : null, italic ? 'nghiêng' : null].filter(Boolean).join(', ') ||
                    'không có'}
                </p>
              </div>
            </div>
          </Section>
        </TabsContent>

        <TabsContent value="overlay" className="space-y-4">
          <Section
            title="Dialog, Sheet, AlertDialog"
            description="Lớp phủ có focus trap, Escape đóng, và hành động rõ ràng."
          >
            <div className="flex flex-wrap gap-3">
              <Button variant="outline" onClick={() => setDialogOpen(true)}>
                Mở Dialog
              </Button>
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Hộp thoại minh họa</DialogTitle>
                    <DialogDescription>
                      Dialog dùng Radix: focus trap, Escape để đóng, nút đóng rõ ràng.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-3 py-2">
                    <FormField label="Tên hiển thị" htmlFor="dialog-name">
                      <Input id="dialog-name" defaultValue="Aether Admin" />
                    </FormField>
                  </div>
                  <div className="flex justify-end gap-2">
                    <DialogClose asChild>
                      <Button variant="outline">Hủy</Button>
                    </DialogClose>
                    <Button
                      onClick={() => {
                        setDialogOpen(false);
                        toast.success('Đã lưu (demo).');
                      }}
                    >
                      Lưu
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>

              <Button variant="outline" onClick={() => setSheetOpen(true)}>
                Mở Sheet
              </Button>
              <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
                <SheetContent side="right">
                  <SheetTitle>Sheet bên phải</SheetTitle>
                  <SheetDescription>
                    Pattern drawer dùng cho mobile/sidebar chi tiết.
                  </SheetDescription>
                  <div className="space-y-3 px-4">
                    <p className="text-sm text-body">
                      Nội dung bên trong sheet có thể cuộn và giữ focus trap.
                    </p>
                    <Button onClick={() => setSheetOpen(false)}>Đóng</Button>
                  </div>
                </SheetContent>
              </Sheet>

              <AlertDialog open={alertOpen} onOpenChange={setAlertOpen}>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive">Mở AlertDialog</Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Xác nhận hành động nguy hiểm?</AlertDialogTitle>
                    <AlertDialogDescription>
                      AlertDialog dùng cho hành động cần xác nhận rõ. Đây là demo, không có dữ liệu
                      nào bị xóa.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Hủy</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() => toast.error('Đã xác nhận (demo), không xóa gì.')}
                    >
                      Xác nhận
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </Section>

          <Section
            title="Popover & Tooltip"
            description="Popover cho nội dung nhỏ; Tooltip cho giải thích ngắn."
          >
            <div className="flex flex-wrap items-center gap-3">
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline">
                    <Bell aria-hidden="true" />
                    Mở Popover
                  </Button>
                </PopoverTrigger>
                <PopoverContent>
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-ink">Thông báo nhanh</p>
                    <p className="text-sm text-muted">
                      Popover phù hợp cho nội dung tương tác nhẹ, không dùng cho xác nhận nguy hiểm.
                    </p>
                    <Button size="sm" variant="secondary" onClick={() => toast('Đã xem (demo).')}>
                      Đánh dấu đã xem
                    </Button>
                  </div>
                </PopoverContent>
              </Popover>

              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="outline" size="icon" aria-label="Thông tin">
                      <Info aria-hidden="true" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Tooltip hiển thị khi hover hoặc focus.</TooltipContent>
                </Tooltip>
              </TooltipProvider>

              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label="Thêm">
                      <Plus aria-hidden="true" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Thêm mục mới</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          </Section>
        </TabsContent>

        <TabsContent value="feedback" className="space-y-4">
          <Section
            title="Button & Badge"
            description="Biến thể nút, loading/disabled, badge trạng thái."
          >
            <div className="flex flex-wrap items-center gap-2">
              <Button>Chính</Button>
              <Button variant="secondary">Phụ</Button>
              <Button variant="outline">Viền</Button>
              <Button variant="ghost">Mờ</Button>
              <Button variant="destructive">Nguy hiểm</Button>
              <Button variant="link">Liên kết</Button>
              <Button loading>Đang lưu</Button>
              <Button disabled>Không dùng được</Button>
              <Button size="icon" aria-label="Đóng">
                <X aria-hidden="true" />
              </Button>
              <Button size="sm" variant="outline">
                <Plus aria-hidden="true" />
                Nhỏ
              </Button>
              <Button size="lg">Lớn</Button>
            </div>
            <Separator className="my-4" />
            <div className="flex flex-wrap items-center gap-2">
              <Badge>Mặc định</Badge>
              <Badge variant="secondary">Phụ</Badge>
              <Badge variant="outline">Viền</Badge>
              <Badge variant="success">Thành công</Badge>
              <Badge variant="warning">Cảnh báo</Badge>
              <Badge variant="danger">Nguy hiểm</Badge>
              <Badge variant="info">Thông tin</Badge>
            </div>
          </Section>

          <Section
            title="Toast, Empty, Error, Skeleton"
            description="Phản hồi hệ thống và trạng thái dữ liệu."
          >
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => toast.success('Lưu thành công.')}>
                Toast success
              </Button>
              <Button variant="outline" onClick={() => toast.error('Có lỗi xảy ra.')}>
                Toast error
              </Button>
              <Button variant="outline" onClick={() => toast.info('Thông tin cập nhật.')}>
                Toast info
              </Button>
              <Button variant="outline" onClick={() => toast('Hành động đã ghi nhận.')}>
                Toast mặc định
              </Button>
            </div>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <EmptyState
                icon={Mail}
                title="Chưa có dữ liệu"
                description="Pattern rỗng dùng cho màn hình chưa có bản ghi."
                action={
                  <Button variant="outline" size="sm">
                    Hành động gợi ý
                  </Button>
                }
              />
              <ErrorState
                title="Không tải được dữ liệu"
                message="Kiểm tra kết nối rồi thử lại."
                onRetry={() => toast.info('Đã yêu cầu thử lại (demo).')}
              />
            </div>
            <div className="mt-4 space-y-3 rounded-panel border border-line p-4">
              <p className="text-sm font-medium text-ink">Skeleton</p>
              <div className="flex items-center gap-3">
                <Skeleton className="size-10 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
              </div>
              <Skeleton className="h-20 w-full" />
            </div>
          </Section>
        </TabsContent>

        <TabsContent value="display" className="space-y-4">
          <Section
            title="Avatar, Breadcrumb, Pagination"
            description="Thành phần hiển thị và điều hướng danh sách."
          >
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <Avatar>
                  <AvatarFallback>AE</AvatarFallback>
                </Avatar>
                <Avatar>
                  <AvatarFallback>QA</AvatarFallback>
                </Avatar>
                <Avatar className="size-10">
                  <AvatarFallback className="text-sm">AD</AvatarFallback>
                </Avatar>
                <div className="text-sm text-muted">Avatar fallback từ chữ cái.</div>
              </div>

              <div>
                <p className="mb-2 text-sm font-medium text-ink">Breadcrumb</p>
                <nav
                  aria-label="Breadcrumb"
                  className="flex flex-wrap items-center gap-1 text-sm text-muted"
                >
                  <a
                    className="cursor-pointer rounded-sm hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-brand"
                    href="/"
                    onClick={(e) => e.preventDefault()}
                  >
                    Tổng quan
                  </a>
                  <ChevronRight className="size-4 text-subtle" aria-hidden="true" />
                  <a
                    className="cursor-pointer rounded-sm hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-brand"
                    href="/"
                    onClick={(e) => e.preventDefault()}
                  >
                    Yêu cầu QA
                  </a>
                  <ChevronRight className="size-4 text-subtle" aria-hidden="true" />
                  <span className="font-medium text-ink" aria-current="page">
                    Yêu cầu #128
                  </span>
                </nav>
              </div>

              <div>
                <p className="mb-2 text-sm font-medium text-ink">Pagination</p>
                <nav aria-label="Phân trang" className="flex flex-wrap items-center gap-1">
                  <Button variant="outline" size="sm" disabled>
                    Trước
                  </Button>
                  <Button variant="outline" size="sm" className="min-w-9 bg-brand-tint text-brand">
                    1
                  </Button>
                  <Button variant="ghost" size="sm" className="min-w-9">
                    2
                  </Button>
                  <Button variant="ghost" size="sm" className="min-w-9">
                    3
                  </Button>
                  <span className="px-1 text-sm text-muted">…</span>
                  <Button variant="ghost" size="sm" className="min-w-9">
                    12
                  </Button>
                  <Button variant="outline" size="sm">
                    Sau
                  </Button>
                </nav>
              </div>
            </div>
          </Section>

          <Section
            title="Table"
            description="Bảng dữ liệu cơ bản (token Aether), dùng cho danh sách Phase 2+."
          >
            <div className="overflow-x-auto rounded-panel border border-line">
              <table className="w-full min-w-[560px] border-collapse text-sm">
                <thead className="bg-soft text-left text-muted">
                  <tr>
                    <th className="px-3 py-2 font-medium">Yêu cầu</th>
                    <th className="px-3 py-2 font-medium">Trạng thái</th>
                    <th className="px-3 py-2 font-medium">Mức ưu tiên</th>
                    <th className="px-3 py-2 font-medium">Cập nhật</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line bg-surface">
                  {[
                    {
                      name: 'Kiểm tra đăng nhập SSO',
                      status: <Badge variant="success">Đã xong</Badge>,
                      priority: <Badge variant="info">Bình thường</Badge>,
                      date: '31/12/2026',
                    },
                    {
                      name: 'Rà soát lịch QA tuần',
                      status: <Badge variant="warning">Đang chờ</Badge>,
                      priority: <Badge variant="danger">Cao</Badge>,
                      date: '30/12/2026',
                    },
                    {
                      name: 'Cập nhật test case server',
                      status: <Badge variant="secondary">Nháp</Badge>,
                      priority: <Badge variant="outline">Thấp</Badge>,
                      date: '29/12/2026',
                    },
                  ].map((row) => (
                    <tr key={row.name} className="transition-colors hover:bg-hover/50">
                      <td className="px-3 py-2 font-medium text-ink">{row.name}</td>
                      <td className="px-3 py-2">{row.status}</td>
                      <td className="px-3 py-2">{row.priority}</td>
                      <td className="px-3 py-2 text-muted">{row.date}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section
            title="Brand & token màu"
            description="Nhận diện Aether Heritage và một phần token màu."
          >
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="flex min-h-24 items-center justify-center rounded-panel bg-nav px-6 py-8">
                <BrandLockup tone="light" size="md" />
              </div>
              <div className="flex min-h-24 items-center justify-center rounded-panel border border-line bg-cover-2 px-6 py-8">
                <BrandLockup tone="dark" size="md" />
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
              <Swatch name="brand" className="bg-brand" />
              <Swatch name="nav" className="bg-nav" />
              <Swatch name="mint" className="bg-mint" />
              <Swatch name="page" className="bg-page" />
              <Swatch name="success" className="bg-success-soft" />
              <Swatch name="warning" className="bg-warning-soft" />
              <Swatch name="danger" className="bg-danger-soft" />
              <Swatch name="debug" className="bg-debug-soft" />
            </div>
          </Section>
        </TabsContent>
      </Tabs>
    </div>
  );
}
