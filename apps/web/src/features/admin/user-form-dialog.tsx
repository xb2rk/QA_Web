import { zodResolver } from '@hookform/resolvers/zod';
import {
  provisionUserRequestSchema,
  systemRoleSchema,
  updateAdminUserRequestSchema,
  type AdminUserDto,
  type ProvisionUserRequest,
  type SystemRole,
  type UpdateAdminUserRequest,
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
import { SYSTEM_ROLE_LABELS } from '@/lib/auth/labels';

export interface UserFormValues {
  email: string;
  displayName: string;
  systemRole: SystemRole;
}

export interface UserFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  initial?: AdminUserDto | null;
  pending?: boolean;
  errorMessage?: string | null;
  onSubmit: (values: UserFormValues) => void;
}

export function UserFormDialog({
  open,
  onOpenChange,
  mode,
  initial = null,
  pending = false,
  errorMessage = null,
  onSubmit,
}: UserFormDialogProps) {
  const schema = mode === 'create' ? provisionUserRequestSchema : updateAdminUserRequestSchema;
  const form = useForm<UserFormValues>({
    resolver: zodResolver(schema) as never,
    defaultValues: { email: '', displayName: '', systemRole: 'member' },
  });

  React.useEffect(() => {
    if (!open) return;
    form.reset({
      email: initial?.email ?? '',
      displayName: initial?.displayName ?? '',
      systemRole: initial?.systemRole ?? 'member',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial, mode]);

  const { errors } = form.formState;
  const systemRoleValue = useWatch({ control: form.control, name: 'systemRole' });
  const handleSubmit = form.handleSubmit((values) => onSubmit(values));

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === 'create' ? 'Cấp tài khoản mới' : 'Sửa tài khoản'}</DialogTitle>
          <DialogDescription>
            {mode === 'create'
              ? 'Tài khoản đăng nhập Google lần đầu sẽ được gắn với email này. Email lạ ngoài miền công ty không được chấp nhận.'
              : 'Đổi vai trò hệ thống có hiệu lực ngay với các request tiếp theo của tài khoản.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void handleSubmit(event)} noValidate className="mt-4 space-y-4">
          {mode === 'create' ? (
            <FormField
              label="Email công ty"
              htmlFor="admin-user-email"
              required
              error={errors.email?.message}
            >
              <Input
                id="admin-user-email"
                type="email"
                autoComplete="off"
                placeholder="ten@garena.vn"
                {...form.register('email')}
              />
            </FormField>
          ) : (
            <FormField label="Email" htmlFor="admin-user-email-readonly">
              <Input
                id="admin-user-email-readonly"
                value={initial?.email ?? ''}
                readOnly
                disabled
              />
            </FormField>
          )}

          <FormField
            label="Tên hiển thị"
            htmlFor="admin-user-name"
            required
            error={errors.displayName?.message}
          >
            <Input id="admin-user-name" placeholder="Họ tên" {...form.register('displayName')} />
          </FormField>

          <FormField
            label="Vai trò hệ thống"
            htmlFor="admin-user-role"
            error={errors.systemRole?.message}
          >
            <Select
              value={systemRoleValue}
              onValueChange={(value) =>
                form.setValue('systemRole', systemRoleSchema.parse(value), {
                  shouldValidate: true,
                })
              }
            >
              <SelectTrigger id="admin-user-role" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {systemRoleSchema.options.map((role) => (
                  <SelectItem key={role} value={role}>
                    {SYSTEM_ROLE_LABELS[role]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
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
              {mode === 'create' ? 'Cấp tài khoản' : 'Lưu thay đổi'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function toProvisionPayload(values: UserFormValues): ProvisionUserRequest {
  return {
    email: values.email.trim(),
    displayName: values.displayName.trim(),
    systemRole: values.systemRole,
  };
}

export function toUpdatePayload(values: UserFormValues): UpdateAdminUserRequest {
  return {
    displayName: values.displayName.trim(),
    systemRole: values.systemRole,
  };
}
