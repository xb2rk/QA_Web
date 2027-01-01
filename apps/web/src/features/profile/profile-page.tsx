import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  updateProfileRequestSchema,
  type MeResponse,
  type UpdateProfileRequest,
} from '@aether/contracts';
import { Link } from '@tanstack/react-router';
import { ChevronDown, FolderKanban, Pencil, ShieldCheck } from 'lucide-react';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { EmptyState } from '@/components/patterns/empty-state';
import { FormField } from '@/components/patterns/form-field';
import { PageHeader } from '@/components/patterns/page-header';
import { UserStatusBadge } from '@/components/patterns/status-badge';
import {
  CAPABILITY_LABELS,
  PROJECT_QA_POSITION_LABELS,
  PROJECT_ROLE_LABELS,
  SYSTEM_ROLE_LABELS,
  groupCapabilities,
} from '@/lib/auth/labels';
import {
  ApiRequestError,
  sessionQueryKey,
  updateMyDisplayName,
  useSession,
} from '@/lib/auth/session';
import { cn, getInitials } from '@/lib/utils';

export interface ProfilePageContentProps {
  me: MeResponse;
  onEditName?: () => void;
}

export function ProfilePageContent({ me, onEditName }: ProfilePageContentProps) {
  const permissionGroups = groupCapabilities(me.permissions);
  const [permissionsOpen, setPermissionsOpen] = React.useState(false);
  const managerCount = me.projects.filter((project) => project.role === 'manager').length;
  const picCount = me.projects.filter((project) => project.isPic).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Hồ sơ của bạn"
        description="Thông tin tài khoản, quyền hiệu lực và các dự án bạn đang tham gia."
      />

      <div className="grid items-start gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle>Tài khoản</CardTitle>
              <CardDescription>Đăng nhập bằng Google Workspace @garena.vn</CardDescription>
            </div>
            {onEditName ? (
              <Button variant="outline" size="sm" onClick={onEditName}>
                <Pencil aria-hidden="true" />
                Sửa tên hiển thị
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-wrap items-center gap-4">
              <Avatar className="size-14 shrink-0">
                <AvatarFallback className="text-base">
                  {getInitials(me.user.displayName)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1 basis-[180px]">
                <p className="text-lg font-semibold break-words text-ink">{me.user.displayName}</p>
                <p className="text-sm break-all text-muted">{me.user.email}</p>
              </div>
              <div className="flex basis-full flex-wrap gap-1.5 sm:basis-auto sm:shrink-0">
                <Badge variant={me.user.systemRole === 'admin' ? 'default' : 'secondary'}>
                  {SYSTEM_ROLE_LABELS[me.user.systemRole]}
                </Badge>
                <UserStatusBadge status={me.user.status} />
              </div>
            </div>
            <p className="text-xs text-muted">
              Chỉ đổi được tên hiển thị. Email đăng nhập Google, vai trò và trạng thái tài khoản do
              Quản trị viên quản lý.
            </p>

            <Separator />

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs font-medium text-muted">Quyền hiệu lực toàn workspace</p>
                <p className="mt-1 text-lg font-semibold text-ink">{me.permissions.length}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-muted">Dự án đang tham gia</p>
                <p className="mt-1 text-lg font-semibold text-ink">{me.projects.length}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-muted">Phân công PIC/QA</p>
                <p className="mt-1 text-lg font-semibold text-ink">
                  {me.projects.filter((project) => project.isPic || project.qaPosition).length}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-brand" aria-hidden="true" />
              Quyền hiệu lực
            </CardTitle>
            <CardDescription>Quyền toàn workspace cộng với quyền theo từng dự án.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-body">
                {me.permissions.length} quyền toàn workspace
                {managerCount > 0 ? ` · Quản lý ${managerCount} dự án` : ''}
                {picCount > 0 ? ` · PIC ${picCount} dự án` : ''}
              </p>
              <Button
                variant="ghost"
                size="sm"
                aria-expanded={permissionsOpen}
                onClick={() => setPermissionsOpen((value) => !value)}
              >
                {permissionsOpen ? 'Thu gọn' : 'Xem chi tiết quyền'}
                <ChevronDown
                  aria-hidden="true"
                  className={cn('transition-transform', permissionsOpen && 'rotate-180')}
                />
              </Button>
            </div>
            {permissionsOpen ? (
              permissionGroups.length === 0 ? (
                <p className="text-sm text-muted">Tài khoản chưa có quyền nghiệp vụ nào.</p>
              ) : (
                permissionGroups.map((group) => (
                  <div key={group.label}>
                    <p className="text-xs font-medium text-muted">{group.label}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {group.items.map((capability) => (
                        <Badge key={capability} variant="secondary">
                          {CAPABILITY_LABELS[capability]}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ))
              )
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Dự án của bạn</CardTitle>
          <CardDescription>Vai trò, quyền xem lịch và phân công tại từng dự án.</CardDescription>
        </CardHeader>
        <CardContent>
          {me.projects.length === 0 ? (
            <EmptyState
              icon={FolderKanban}
              title="Bạn chưa thuộc dự án nào"
              description="Khi được thêm vào dự án, dự án sẽ xuất hiện tại đây cùng vai trò và phân công của bạn."
              className="border-0 bg-transparent py-4"
            />
          ) : (
            <ul className="divide-y divide-line">
              {me.projects.map((project) => (
                <li key={project.id}>
                  <Link
                    to="/projects/$projectId"
                    params={{ projectId: project.id }}
                    className="flex flex-col gap-1.5 rounded-control px-2 py-3.5 transition-colors hover:bg-soft focus-visible:outline-2 focus-visible:outline-brand sm:flex-row sm:flex-wrap sm:items-center sm:gap-3"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11px] font-semibold tracking-[0.08em] text-muted">
                        {project.code}
                      </span>
                      <span className="block font-medium break-words text-ink">{project.name}</span>
                      {project.title ? (
                        <span className="block text-xs text-muted">{project.title}</span>
                      ) : null}
                    </span>
                    <span className="flex flex-wrap gap-1.5">
                      {project.isPic ? <Badge variant="info">PIC</Badge> : null}
                      {project.qaPosition ? (
                        <Badge variant="outline">
                          {PROJECT_QA_POSITION_LABELS[project.qaPosition]}
                        </Badge>
                      ) : null}
                      <Badge variant="secondary">{PROJECT_ROLE_LABELS[project.role]}</Badge>
                      {project.grants.includes('schedule:read') ? (
                        <Badge variant="success">Xem lịch</Badge>
                      ) : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

interface EditNameDialogProps {
  open: boolean;
  initialName: string;
  pending: boolean;
  errorMessage: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (displayName: string) => void;
}

function EditNameDialog({
  open,
  initialName,
  pending,
  errorMessage,
  onOpenChange,
  onSubmit,
}: EditNameDialogProps) {
  const form = useForm<UpdateProfileRequest>({
    resolver: zodResolver(updateProfileRequestSchema),
    defaultValues: { displayName: initialName },
  });

  // Đồng bộ giá trị khởi tạo mỗi lần mở dialog (điều chỉnh trong render).
  const [previousOpen, setPreviousOpen] = React.useState(false);
  if (open && !previousOpen) {
    setPreviousOpen(true);
    form.reset({ displayName: initialName });
  } else if (!open && previousOpen) {
    setPreviousOpen(false);
  }

  const { errors } = form.formState;
  const handleSubmit = form.handleSubmit((values) => onSubmit(values.displayName));

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="p-5 sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Sửa tên hiển thị</DialogTitle>
          <DialogDescription>
            Tên này hiển thị quanh workspace. Email đăng nhập và vai trò không thay đổi.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void handleSubmit(event)} noValidate className="mt-4 space-y-4">
          <FormField
            label="Tên hiển thị"
            htmlFor="profile-display-name"
            required
            error={errors.displayName?.message}
          >
            <Input id="profile-display-name" maxLength={120} {...form.register('displayName')} />
          </FormField>
          {errorMessage ? (
            <p role="alert" className="text-sm text-danger">
              {errorMessage}
            </p>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => onOpenChange(false)}
            >
              Hủy
            </Button>
            <Button type="submit" loading={pending}>
              Lưu tên
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ProfilePage() {
  const { me } = useSession();
  const queryClient = useQueryClient();
  const [editOpen, setEditOpen] = React.useState(false);
  const [editError, setEditError] = React.useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (displayName: string) => updateMyDisplayName(displayName),
    onSuccess: () => {
      setEditOpen(false);
      setEditError(null);
      void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
      toast.success('Đã cập nhật tên hiển thị.');
    },
    onError: (error) =>
      setEditError(
        error instanceof ApiRequestError ? error.message : 'Không thể cập nhật tên hiển thị.',
      ),
  });

  if (!me) return null;

  return (
    <>
      <ProfilePageContent me={me} onEditName={() => setEditOpen(true)} />
      <EditNameDialog
        open={editOpen}
        initialName={me.user.displayName}
        pending={mutation.isPending}
        errorMessage={editError}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (!open) setEditError(null);
        }}
        onSubmit={(displayName) => mutation.mutate(displayName)}
      />
    </>
  );
}
