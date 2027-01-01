import { zodResolver } from '@hookform/resolvers/zod';
import {
  createProjectRequestSchema,
  updateProjectRequestSchema,
  type CreateProjectRequest,
  type ProjectDto,
  type UpdateProjectRequest,
} from '@aether/contracts';
import { generateProjectCode } from '@aether/domain';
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
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/patterns/form-field';

export interface ProjectFormValues {
  name: string;
  code: string;
  description: string;
}

export interface ProjectFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  initial?: ProjectDto | null;
  pending?: boolean;
  errorMessage?: string | null;
  onSubmit: (values: ProjectFormValues) => void;
}

export function ProjectFormDialog({
  open,
  onOpenChange,
  mode,
  initial = null,
  pending = false,
  errorMessage = null,
  onSubmit,
}: ProjectFormDialogProps) {
  const schema = mode === 'create' ? createProjectRequestSchema : updateProjectRequestSchema;
  const form = useForm<ProjectFormValues>({
    resolver: zodResolver(schema) as never,
    defaultValues: { name: '', code: '', description: '' },
  });
  const [codeTouched, setCodeTouched] = React.useState(false);

  // Đồng bộ form ngay trong render mỗi lần dialog mở hoặc dữ liệu đích thay đổi.
  const [previousSync, setPreviousSync] = React.useState({
    open,
    initialId: initial?.id ?? null,
    initialUpdatedAt: initial?.updatedAt ?? null,
    mode,
  });
  if (
    open &&
    (previousSync.open !== open ||
      previousSync.initialId !== (initial?.id ?? null) ||
      previousSync.initialUpdatedAt !== (initial?.updatedAt ?? null) ||
      previousSync.mode !== mode)
  ) {
    setPreviousSync({
      open,
      initialId: initial?.id ?? null,
      initialUpdatedAt: initial?.updatedAt ?? null,
      mode,
    });
    form.reset({
      name: initial?.name ?? '',
      code: initial?.code ?? '',
      description: initial?.description ?? '',
    });
    setCodeTouched(mode === 'edit');
  }

  const nameValue = useWatch({ control: form.control, name: 'name' });

  React.useEffect(() => {
    if (mode === 'create' && open && !codeTouched) {
      form.setValue('code', generateProjectCode(nameValue), { shouldValidate: false });
    }
  }, [nameValue, mode, open, codeTouched, form]);

  const handleSubmit = form.handleSubmit((values) => {
    onSubmit(values);
  });

  const { errors } = form.formState;

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === 'create' ? 'Tạo dự án mới' : 'Chỉnh sửa dự án'}</DialogTitle>
          <DialogDescription>
            {mode === 'create'
              ? 'Chỉ Quản trị viên tạo được dự án. Mã dự án tự điền từ tên và có thể sửa trước khi lưu.'
              : 'Mã dự án không thay đổi sau khi tạo. Nếu dự án vừa được người khác cập nhật, hãy tải lại trang.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void handleSubmit(event)} noValidate className="mt-4 space-y-4">
          <FormField label="Tên dự án" htmlFor="project-name" required error={errors.name?.message}>
            <Input id="project-name" placeholder="Ví dụ: Aether Quest" {...form.register('name')} />
          </FormField>

          <FormField
            label="Mã dự án"
            htmlFor="project-code"
            hint={
              mode === 'create' ? '2–16 ký tự chữ/số/dấu gạch nối, tự động viết hoa.' : undefined
            }
            error={errors.code?.message}
          >
            <Input
              id="project-code"
              placeholder="AQ"
              disabled={mode === 'edit'}
              {...form.register('code', {
                onChange: () => setCodeTouched(true),
              })}
            />
          </FormField>

          <FormField
            label="Mô tả"
            htmlFor="project-description"
            error={errors.description?.message}
          >
            <Textarea
              id="project-description"
              rows={3}
              placeholder="Mô tả ngắn về dự án (tùy chọn)"
              {...form.register('description')}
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
              {mode === 'create' ? 'Tạo dự án' : 'Lưu thay đổi'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function toCreateProjectPayload(values: ProjectFormValues): CreateProjectRequest {
  return {
    name: values.name.trim(),
    code: values.code.trim() ? (values.code.trim() as CreateProjectRequest['code']) : undefined,
    description: values.description.trim() ? values.description.trim() : null,
  };
}

export function toUpdateProjectPayload(
  values: ProjectFormValues,
  expectedRevision: number,
): UpdateProjectRequest {
  return {
    name: values.name.trim(),
    description: values.description.trim() ? values.description.trim() : null,
    expectedRevision,
  };
}
