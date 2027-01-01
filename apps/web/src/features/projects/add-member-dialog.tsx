import { zodResolver } from '@hookform/resolvers/zod';
import {
  addProjectMemberRequestSchema,
  projectRoleSchema,
  type AddProjectMemberRequest,
} from '@aether/contracts';
import * as React from 'react';
import { useForm, useWatch } from 'react-hook-form';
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
import { FormField } from '@/components/patterns/form-field';
import { PROJECT_ROLE_LABELS } from '@/lib/auth/labels';

export interface AddMemberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending?: boolean;
  errorMessage?: string | null;
  onSubmit: (input: AddProjectMemberRequest) => void;
}

export function AddMemberDialog({
  open,
  onOpenChange,
  pending = false,
  errorMessage = null,
  onSubmit,
}: AddMemberDialogProps) {
  const form = useForm<AddProjectMemberRequest>({
    resolver: zodResolver(addProjectMemberRequestSchema),
    defaultValues: { email: '', role: 'member', title: '' },
  });

  React.useEffect(() => {
    if (open) form.reset({ email: '', role: 'member', title: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const { errors } = form.formState;
  const roleValue = useWatch({ control: form.control, name: 'role' });
  const handleSubmit = form.handleSubmit((values) => onSubmit(values));

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Thêm thành viên</DialogTitle>
          <DialogDescription>
            Nhập email công ty của tài khoản đã được cấp. Tài khoản bị khóa không thể thêm vào dự
            án.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void handleSubmit(event)} noValidate className="mt-4 space-y-4">
          <FormField
            label="Email tài khoản"
            htmlFor="add-member-email"
            required
            error={errors.email?.message}
          >
            <Input
              id="add-member-email"
              type="email"
              autoComplete="off"
              placeholder="ten@garena.vn"
              {...form.register('email')}
            />
          </FormField>

          <FormField
            label="Vai trò trong dự án"
            htmlFor="add-member-role"
            error={errors.role?.message}
          >
            <Select
              value={roleValue}
              onValueChange={(value) =>
                form.setValue('role', projectRoleSchema.parse(value), { shouldValidate: true })
              }
            >
              <SelectTrigger id="add-member-role" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {projectRoleSchema.options.map((role) => (
                  <SelectItem key={role} value={role}>
                    {PROJECT_ROLE_LABELS[role]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField
            label="Chức danh (tùy chọn)"
            htmlFor="add-member-title"
            hint="Nhãn hiển thị như Dev, PM, GD, OPS — không cấp thêm quyền."
            error={errors.title?.message}
          >
            <Input
              id="add-member-title"
              maxLength={60}
              placeholder="Ví dụ: Dev, PM, GD…"
              {...form.register('title')}
            />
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
              Thêm thành viên
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
