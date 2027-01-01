import type { ProjectMemberDto } from '@aether/contracts';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FormField } from '@/components/patterns/form-field';

export interface AssignmentsValue {
  picUserId: string | null;
  primaryUserId: string | null;
  secondaryUserId: string | null;
}

export interface AssignmentsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members: readonly ProjectMemberDto[];
  initial: AssignmentsValue;
  pending?: boolean;
  errorMessage?: string | null;
  onSubmit: (value: AssignmentsValue) => void;
}

const NONE = '__none__';

function toSelectValue(userId: string | null): string {
  return userId ?? NONE;
}

function toUserId(value: string): string | null {
  return value === NONE ? null : value;
}

export function AssignmentsDialog({
  open,
  onOpenChange,
  members,
  initial,
  pending = false,
  errorMessage = null,
  onSubmit,
}: AssignmentsDialogProps) {
  const [pic, setPic] = React.useState<string>(NONE);
  const [primary, setPrimary] = React.useState<string>(NONE);
  const [secondary, setSecondary] = React.useState<string>(NONE);

  // Đồng bộ lựa chọn từ dữ liệu dự án mỗi lần dialog được mở lại.
  const [previousOpenInit, setPreviousOpenInit] = React.useState({
    open,
    pic: initial.picUserId,
    primary: initial.primaryUserId,
    secondary: initial.secondaryUserId,
  });
  if (
    open !== previousOpenInit.open ||
    initial.picUserId !== previousOpenInit.pic ||
    initial.primaryUserId !== previousOpenInit.primary ||
    initial.secondaryUserId !== previousOpenInit.secondary
  ) {
    setPreviousOpenInit({
      open,
      pic: initial.picUserId,
      primary: initial.primaryUserId,
      secondary: initial.secondaryUserId,
    });
    if (open) {
      setPic(toSelectValue(initial.picUserId));
      setPrimary(toSelectValue(initial.primaryUserId));
      setSecondary(toSelectValue(initial.secondaryUserId));
    }
  }

  const samePersonBothQa = primary !== NONE && secondary !== NONE && primary === secondary;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (samePersonBothQa) return;
    onSubmit({
      picUserId: toUserId(pic),
      primaryUserId: toUserId(primary),
      secondaryUserId: toUserId(secondary),
    });
  }

  function personSelect(
    id: string,
    label: string,
    value: string,
    onChange: (value: string) => void,
  ) {
    return (
      <FormField label={label} htmlFor={id}>
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger id={id} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>Chưa gán</SelectItem>
            {members.map((member) => (
              <SelectItem key={member.userId} value={member.userId}>
                {member.displayName} · {member.email}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Phân công dự án</DialogTitle>
          <DialogDescription>
            PIC chịu trách nhiệm chính của dự án; QA chính/phụ là người kiểm thử phụ trách game này.
            Phân công không thay đổi quyền truy cập.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {personSelect('assignment-pic', 'PIC phụ trách', pic, setPic)}
          {personSelect('assignment-qa-primary', 'QA chính', primary, setPrimary)}
          {personSelect('assignment-qa-secondary', 'QA phụ', secondary, setSecondary)}

          {samePersonBothQa ? (
            <p role="alert" className="text-sm text-danger">
              Một người không thể giữ cả vị trí QA chính và QA phụ.
            </p>
          ) : null}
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
            <Button type="submit" loading={pending} disabled={samePersonBothQa}>
              Lưu phân công
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
