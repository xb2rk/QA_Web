import type { MeResponse } from '@aether/contracts';
import { FolderKanban } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import {
  PROJECT_ROLE_LABELS,
  SYSTEM_ROLE_LABELS,
  USER_STATUS_LABELS,
  groupCapabilities,
} from '@/lib/auth/labels';
import { getInitials } from '@/lib/utils';

export interface ProfileDialogProps {
  me: MeResponse;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProfileDialog({ me, open, onOpenChange }: ProfileDialogProps) {
  const permissionGroups = groupCapabilities(me.permissions);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto p-5">
        <DialogHeader>
          <DialogTitle>Hồ sơ của bạn</DialogTitle>
          <DialogDescription>
            Thông tin tài khoản và quyền hiệu lực lấy từ phiên đăng nhập hiện tại.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-5">
          <div className="flex items-start gap-3">
            <Avatar className="size-12">
              <AvatarFallback className="text-sm">
                {getInitials(me.user.displayName)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="truncate font-semibold text-ink">{me.user.displayName}</p>
              <p className="truncate text-sm text-muted">{me.user.email}</p>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <Badge>{SYSTEM_ROLE_LABELS[me.user.systemRole]}</Badge>
                <Badge variant={me.user.status === 'active' ? 'success' : 'secondary'}>
                  {USER_STATUS_LABELS[me.user.status]}
                </Badge>
              </div>
            </div>
          </div>

          <Separator />

          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-ink">
              Quyền hiệu lực ({me.permissions.length})
            </h3>
            {permissionGroups.length === 0 ? (
              <p className="text-sm text-muted">Tài khoản chưa có quyền nào được cấp.</p>
            ) : (
              <div className="space-y-2.5">
                {permissionGroups.map((group) => (
                  <div key={group.label} className="space-y-1">
                    <p className="text-xs font-semibold tracking-wide text-muted uppercase">
                      {group.label}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {group.items.map((permission) => (
                        <Badge
                          key={permission}
                          variant="secondary"
                          className="font-mono text-[11px]"
                        >
                          {permission}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <FolderKanban className="size-4 text-brand" aria-hidden="true" />
              Dự án được giao ({me.projects.length})
            </h3>
            {me.projects.length === 0 ? (
              <p className="text-sm text-muted">Bạn chưa được cấp quyền vào dự án nào.</p>
            ) : (
              <ul className="space-y-1.5">
                {me.projects.map((project) => (
                  <li
                    key={project.id}
                    className="flex items-center justify-between gap-2 rounded-control border border-line bg-soft px-3 py-2 text-sm"
                  >
                    <span className="min-w-0 truncate font-medium text-ink">{project.name}</span>
                    <Badge variant="secondary">{PROJECT_ROLE_LABELS[project.role]}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <p className="rounded-control border border-dashed border-line bg-soft px-3 py-2.5 text-[13px] leading-relaxed text-muted">
            Hồ sơ chi tiết sẽ được đặt trong phân hệ Thành viên / Nguồn lực khi các giai đoạn đó
            được mở.
          </p>
        </div>

        <div className="mt-5 flex justify-end">
          <DialogClose asChild>
            <Button variant="outline">Đóng</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
