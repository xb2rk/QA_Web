import type {
  ProjectDto,
  ProjectMemberDto,
  ProjectQaPosition,
  ProjectRole,
} from '@aether/contracts';
import * as React from 'react';
import { UserMinus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { FormField } from '@/components/patterns/form-field';
import { PROJECT_ROLE_LABELS } from '@/lib/auth/labels';

export interface MemberEditValue {
  role: ProjectRole;
  title: string | null;
  isPic: boolean;
  qaPosition: ProjectQaPosition | null;
}

export interface MemberEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: ProjectMemberDto | null;
  project: ProjectDto | undefined;
  /** Có quyền đổi phân công (`project:update`) hay không. */
  canAssign: boolean;
  pending?: boolean;
  errorMessage?: string | null;
  onSubmit: (value: MemberEditValue) => void;
  onRemoveRequest: () => void;
}

const ROLE_HELP: Record<ProjectRole, string> = {
  manager:
    'Toàn quyền trong dự án: quản lý thành viên và liên kết, sửa mọi yêu cầu, đổi phân công PIC/QA.',
  member:
    'Tạo yêu cầu QA; sửa/hủy yêu cầu của mình khi còn chờ tiếp nhận. Xem được lịch QA của dự án.',
  viewer: 'Chỉ xem thông tin dự án và lịch QA, không tạo/sửa yêu cầu.',
};

export function MemberEditDialog({
  open,
  onOpenChange,
  member,
  project,
  canAssign,
  pending = false,
  errorMessage = null,
  onSubmit,
  onRemoveRequest,
}: MemberEditDialogProps) {
  // Cha remount dialog (key) mỗi lần mở một thành viên nên state khởi tạo luôn đúng dữ liệu hiện tại.
  const [role, setRole] = React.useState<ProjectRole>(() => member?.role ?? 'member');
  const [title, setTitle] = React.useState(() => member?.title ?? '');
  const [isPic, setIsPic] = React.useState(() => member?.isPic ?? false);
  const [qaPosition, setQaPosition] = React.useState<ProjectQaPosition | null>(
    () => member?.qaPosition ?? null,
  );

  if (!member) return null;

  const normalizedTitle = title.trim() ? title.trim() : null;
  const unchanged =
    role === member.role &&
    normalizedTitle === (member.title ?? null) &&
    isPic === member.isPic &&
    qaPosition === member.qaPosition;

  const isViewer = role === 'viewer';
  const demoteClearsAssignments = isViewer && (member.isPic || member.qaPosition !== null);
  const picHolder = project?.pic ?? null;
  const qaPrimaryHolder = project?.qaPositions.primary ?? null;
  const qaSecondaryHolder = project?.qaPositions.secondary ?? null;

  const assignmentRow = (
    label: string,
    description: string,
    checked: boolean,
    onCheckedChange: (checked: boolean) => void,
    holderName: string | null,
  ) => (
    <div className="flex items-center justify-between gap-3 rounded-panel border border-line bg-soft px-3 py-2.5">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">{label}</p>
        <p className="text-xs text-muted">{description}</p>
        {checked && holderName ? (
          <p className="mt-0.5 text-xs text-warning">
            Vị trí đang do {holderName} giữ — lưu sẽ chuyển sang {member.displayName}.
          </p>
        ) : null}
      </div>
      <Switch
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={isViewer}
        aria-label={label}
      />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Chỉnh sửa thành viên</DialogTitle>
          <DialogDescription>
            {member.displayName} · {member.email}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (unchanged || pending) return;
            onSubmit({
              role,
              title: normalizedTitle,
              isPic: isViewer ? false : isPic,
              qaPosition: isViewer ? null : qaPosition,
            });
          }}
          className="mt-4 space-y-4"
        >
          <FormField label="Vai trò dự án" htmlFor="member-edit-role" hint={ROLE_HELP[role]}>
            <Select value={role} onValueChange={(value) => setRole(value as ProjectRole)}>
              <SelectTrigger id="member-edit-role" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(['manager', 'member', 'viewer'] as const).map((option) => (
                  <SelectItem key={option} value={option}>
                    {PROJECT_ROLE_LABELS[option]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField
            label="Chức danh (tùy chọn)"
            htmlFor="member-edit-title"
            hint="Nhãn hiển thị như Dev, PM, GD, OPS — không cấp thêm quyền."
          >
            <Input
              id="member-edit-title"
              value={title}
              maxLength={60}
              placeholder="Ví dụ: Dev, PM, GD…"
              onChange={(event) => setTitle(event.target.value)}
            />
          </FormField>

          {canAssign ? (
            <div className="space-y-2">
              <p className="text-sm font-medium text-ink">Phân công</p>
              {assignmentRow(
                'PIC phụ trách',
                'Chịu trách nhiệm chính của dự án.',
                isPic,
                setIsPic,
                !member.isPic && picHolder && picHolder.userId !== member.userId
                  ? picHolder.displayName
                  : null,
              )}
              {assignmentRow(
                'QA chính',
                'Người kiểm thử chính phụ trách dự án này.',
                qaPosition === 'primary',
                (checked) => setQaPosition(checked ? 'primary' : null),
                qaPosition !== 'primary' &&
                  qaPrimaryHolder &&
                  qaPrimaryHolder.userId !== member.userId
                  ? qaPrimaryHolder.displayName
                  : null,
              )}
              {assignmentRow(
                'QA phụ',
                'Người kiểm thử thứ hai phụ trách dự án này.',
                qaPosition === 'secondary',
                (checked) => setQaPosition(checked ? 'secondary' : null),
                qaPosition !== 'secondary' &&
                  qaSecondaryHolder &&
                  qaSecondaryHolder.userId !== member.userId
                  ? qaSecondaryHolder.displayName
                  : null,
              )}
              {isViewer ? (
                <p className="text-xs text-muted">
                  Vai trò Chỉ xem không giữ được phân công — lưu sẽ tự tháo PIC/QA của người này.
                </p>
              ) : null}
            </div>
          ) : null}

          {demoteClearsAssignments ? (
            <p role="alert" className="text-sm text-warning">
              Người này đang giữ phân công — hạ xuống Chỉ xem sẽ tự tháo phân công (để trống để gán
              lại cho người khác sau).
            </p>
          ) : null}
          {errorMessage ? (
            <p role="alert" className="text-sm text-danger">
              {errorMessage}
            </p>
          ) : null}

          <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              className="text-danger hover:text-danger"
              disabled={pending}
              onClick={onRemoveRequest}
            >
              <UserMinus aria-hidden="true" />
              Gỡ khỏi dự án
            </Button>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => onOpenChange(false)}
              >
                Hủy
              </Button>
              <Button type="submit" loading={pending} disabled={unchanged}>
                Lưu thay đổi
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
