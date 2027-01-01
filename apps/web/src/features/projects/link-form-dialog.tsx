import { zodResolver } from '@hookform/resolvers/zod';
import {
  createProjectLinkRequestSchema,
  projectLinkKindSchema,
  type CreateProjectLinkRequest,
  type ProjectLinkDto,
  type ProjectLinkKind,
  type UpdateProjectLinkRequest,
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
import { PROJECT_LINK_KIND_LABELS } from '@/lib/auth/labels';

export interface LinkFormValues {
  title: string;
  url: string;
  kind: ProjectLinkKind;
  sortOrder: string;
}

export interface LinkFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: ProjectLinkDto | null;
  pending?: boolean;
  errorMessage?: string | null;
  onSubmit: (values: LinkFormValues) => void;
}

export function LinkFormDialog({
  open,
  onOpenChange,
  initial = null,
  pending = false,
  errorMessage = null,
  onSubmit,
}: LinkFormDialogProps) {
  const form = useForm<LinkFormValues>({
    resolver: zodResolver(createProjectLinkRequestSchema) as never,
    defaultValues: { title: '', url: '', kind: 'other', sortOrder: '0' },
  });

  React.useEffect(() => {
    if (!open) return;
    form.reset({
      title: initial?.title ?? '',
      url: initial?.url ?? '',
      kind: initial?.kind ?? 'other',
      sortOrder: String(initial?.sortOrder ?? 0),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial]);

  const { errors } = form.formState;
  const kindValue = useWatch({ control: form.control, name: 'kind' });
  const handleSubmit = form.handleSubmit((values) => onSubmit(values));

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{initial ? 'Sửa liên kết' : 'Thêm liên kết'}</DialogTitle>
          <DialogDescription>Chỉ nhận địa chỉ http:// hoặc https://.</DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void handleSubmit(event)} noValidate className="mt-4 space-y-4">
          <FormField label="Tiêu đề" htmlFor="link-title" required error={errors.title?.message}>
            <Input
              id="link-title"
              placeholder="Ví dụ: Tài liệu thiết kế"
              {...form.register('title')}
            />
          </FormField>
          <FormField label="Loại liên kết" htmlFor="link-kind" error={errors.kind?.message}>
            <Select
              value={kindValue}
              onValueChange={(value) =>
                form.setValue('kind', projectLinkKindSchema.parse(value), {
                  shouldValidate: true,
                })
              }
            >
              <SelectTrigger id="link-kind" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {projectLinkKindSchema.options.map((kind) => (
                  <SelectItem key={kind} value={kind}>
                    {PROJECT_LINK_KIND_LABELS[kind]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="Địa chỉ" htmlFor="link-url" required error={errors.url?.message}>
            <Input
              id="link-url"
              placeholder="https://…"
              inputMode="url"
              {...form.register('url')}
            />
          </FormField>
          <FormField
            label="Thứ tự hiển thị"
            htmlFor="link-sort-order"
            hint="Số nhỏ hơn hiển thị trước."
            error={errors.sortOrder?.message}
          >
            <Input
              id="link-sort-order"
              type="number"
              min={0}
              max={9999}
              {...form.register('sortOrder')}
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
              {initial ? 'Lưu thay đổi' : 'Thêm liên kết'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function parseSortOrder(value: string): number | undefined {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function toCreateLinkPayload(values: LinkFormValues): CreateProjectLinkRequest {
  return {
    title: values.title.trim(),
    url: values.url.trim(),
    kind: values.kind,
    sortOrder: parseSortOrder(values.sortOrder),
  };
}

export function toUpdateLinkPayload(values: LinkFormValues): UpdateProjectLinkRequest {
  return {
    title: values.title.trim(),
    url: values.url.trim(),
    kind: values.kind,
    sortOrder: parseSortOrder(values.sortOrder),
  };
}
