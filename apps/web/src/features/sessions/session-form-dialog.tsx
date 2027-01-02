import { createQaSessionSchema, updateQaSessionSchema, type QaSession } from '@aether/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { toast } from 'sonner';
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
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/patterns/form-field';
import { ApiRequestError } from '@/lib/api/client';
import { createSession, qaAssigneesQueryOptions, updateSession } from './api';
import { vnInputValue, vnWallTimeToDate } from './schedule-model';

export interface SessionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Tạo phiên cho yêu cầu này. */
  requestId: string;
  /** Có giá trị = sửa phiên này; null = tạo mới. */
  session?: QaSession | null;
}

interface SessionFormValues {
  assigneeId: string;
  startsAtLocal: string;
  endsAtLocal: string;
  note: string;
}

/** Lỗi theo trường từ `details.fieldErrors` của API, ánh xạ tên trường hợp đồng sang khóa trong form. */
function apiFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiRequestError)) return {};
  const fieldErrors = error.details?.fieldErrors;
  if (!fieldErrors || typeof fieldErrors !== 'object' || Array.isArray(fieldErrors)) return {};
  const result: Record<string, string> = {};
  for (const [field, messages] of Object.entries(fieldErrors)) {
    if (Array.isArray(messages) && typeof messages[0] === 'string' && messages[0].length > 0) {
      const key =
        field === 'startsAt' ? 'startsAtLocal' : field === 'endsAt' ? 'endsAtLocal' : field;
      result[key] = messages[0];
    }
  }
  return result;
}

function initialValues(session: QaSession | null): SessionFormValues {
  if (session) {
    return {
      assigneeId: session.assignee.id,
      startsAtLocal: vnInputValue(session.startsAt),
      endsAtLocal: vnInputValue(session.endsAt),
      note: session.note ?? '',
    };
  }
  const startValue = `${vnInputValue(new Date(Date.now() + 24 * 3_600_000).toISOString()).slice(0, 14)}00`;
  const endValue = vnInputValue(
    new Date(vnWallTimeToDate(startValue).getTime() + 2 * 3_600_000).toISOString(),
  );
  return {
    assigneeId: '',
    startsAtLocal: startValue,
    endsAtLocal: endValue,
    note: '',
  };
}

export function SessionFormDialog(props: SessionFormDialogProps) {
  const { open, onOpenChange } = props;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <DialogContent className="p-5 sm:max-w-md">
          <SessionFormContent {...props} />
        </DialogContent>
      ) : null}
    </Dialog>
  );
}

function SessionFormContent({
  onOpenChange,
  requestId,
  session = null,
}: Omit<SessionFormDialogProps, 'open'>) {
  const queryClient = useQueryClient();
  const isEdit = session !== null;
  const isCompleted = session?.status === 'completed';

  const [values, setValues] = React.useState<SessionFormValues>(() => initialValues(session));
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [idempotencyKey] = React.useState(() => crypto.randomUUID());

  const assigneesQuery = useQuery({
    ...qaAssigneesQueryOptions(),
    enabled: true,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['sessions', requestId] });
    void queryClient.invalidateQueries({ queryKey: ['request', requestId] });
    void queryClient.invalidateQueries({ queryKey: ['schedule'] });
  };

  const mutation = useMutation({
    mutationFn: async (formValues: SessionFormValues) => {
      const startsAt = vnWallTimeToDate(formValues.startsAtLocal);
      const endsAt = vnWallTimeToDate(formValues.endsAtLocal);
      if (isEdit && session) {
        const payload = updateQaSessionSchema.parse({
          expectedRevision: session.revision,
          assigneeId: isCompleted ? undefined : formValues.assigneeId,
          startsAt: isCompleted ? undefined : startsAt.toISOString(),
          endsAt: isCompleted ? undefined : endsAt.toISOString(),
          note: formValues.note.trim() === '' ? null : formValues.note.trim(),
        });
        return updateSession(session.id, payload);
      }
      const payload = createQaSessionSchema.parse({
        assigneeId: formValues.assigneeId,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        note: formValues.note.trim() === '' ? undefined : formValues.note.trim(),
        idempotencyKey,
      });
      return createSession(requestId, payload);
    },
    onSuccess: () => {
      invalidate();
      toast.success(isEdit ? 'Đã cập nhật phiên QA.' : 'Đã tạo phiên QA.');
      onOpenChange(false);
    },
    onError: (error) => {
      const fieldErrors = apiFieldErrors(error);
      if (Object.keys(fieldErrors).length > 0) {
        setFieldErrors(fieldErrors);
        setSubmitError(null);
        return;
      }
      setSubmitError(
        error instanceof ApiRequestError ? error.message : 'Đã có lỗi xảy ra. Vui lòng thử lại.',
      );
    },
  });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitError(null);
    setFieldErrors({});
    try {
      // Validate phía máy bằng chính schema hợp đồng trước khi gửi (bắt cả trường hợp đã bị khóa).
      // Giá trị nhập được hiểu theo giờ Việt Nam để khớp quy tắc nửa đêm của API ở mọi múi giờ máy.
      const startsAt = vnWallTimeToDate(values.startsAtLocal);
      const endsAt = vnWallTimeToDate(values.endsAtLocal);
      if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
        setFieldErrors({
          startsAtLocal: 'Vui lòng chọn giờ bắt đầu và kết thúc hợp lệ.',
        });
        return;
      }
      if (isEdit && session) {
        updateQaSessionSchema.parse({
          expectedRevision: session.revision,
          assigneeId: isCompleted ? undefined : values.assigneeId,
          startsAt: isCompleted ? undefined : startsAt.toISOString(),
          endsAt: isCompleted ? undefined : endsAt.toISOString(),
          note: values.note.trim() === '' ? null : values.note.trim(),
        });
      } else {
        createQaSessionSchema.parse({
          assigneeId: values.assigneeId,
          startsAt: startsAt.toISOString(),
          endsAt: endsAt.toISOString(),
          note: values.note.trim() === '' ? undefined : values.note.trim(),
          idempotencyKey,
        });
      }
    } catch (error) {
      const issues =
        error && typeof error === 'object' && 'issues' in error
          ? (error.issues as { path: (string | number)[]; message: string }[])
          : [];
      const mapped: Record<string, string> = {};
      for (const issue of issues) {
        const field = String(issue.path[0] ?? 'startsAtLocal');
        if (field === 'startsAt' || field === 'endsAt') mapped[`${field}Local`] = issue.message;
        else mapped[field] = issue.message;
      }
      setFieldErrors(mapped);
      return;
    }
    mutation.mutate(values);
  };

  const setField = (field: keyof SessionFormValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{isEdit ? 'Sửa phiên QA' : 'Xếp phiên QA'}</DialogTitle>
        <DialogDescription>
          {isCompleted
            ? 'Phiên đã hoàn tất chỉ sửa được ghi chú.'
            : 'Nhập theo giờ Việt Nam. Thời lượng 15 phút–8 giờ theo bước 15 phút, không vượt nửa đêm.'}
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
        <FormField
          label="Người phụ trách"
          htmlFor="session-assignee"
          required
          hint={isCompleted ? 'Người phụ trách cố định khi phiên đã hoàn tất.' : undefined}
          error={fieldErrors.assigneeId}
        >
          <Select
            value={values.assigneeId || undefined}
            disabled={isCompleted}
            onValueChange={(value) => setField('assigneeId', value)}
          >
            <SelectTrigger id="session-assignee" className="w-full">
              <SelectValue
                placeholder={assigneesQuery.isPending ? 'Đang tải danh sách…' : 'Chọn QA phụ trách'}
              />
            </SelectTrigger>
            <SelectContent>
              {(assigneesQuery.data?.items ?? []).map((assignee) => (
                <SelectItem key={assignee.id} value={assignee.id}>
                  {assignee.displayName} — {assignee.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Bắt đầu"
            htmlFor="session-starts"
            required
            error={fieldErrors.startsAtLocal}
          >
            <Input
              id="session-starts"
              type="datetime-local"
              step={900}
              disabled={isCompleted}
              required
              value={values.startsAtLocal}
              onChange={(event) => setField('startsAtLocal', event.target.value)}
            />
          </FormField>
          <FormField
            label="Kết thúc"
            htmlFor="session-ends"
            required
            error={fieldErrors.endsAtLocal}
          >
            <Input
              id="session-ends"
              type="datetime-local"
              step={900}
              disabled={isCompleted}
              required
              value={values.endsAtLocal}
              onChange={(event) => setField('endsAtLocal', event.target.value)}
            />
          </FormField>
        </div>

        <FormField label="Ghi chú" htmlFor="session-note" error={fieldErrors.note}>
          <Textarea
            id="session-note"
            rows={3}
            maxLength={1000}
            placeholder="Ví dụ: Tập trung vào luồng thanh toán…"
            value={values.note}
            onChange={(event) => setField('note', event.target.value)}
          />
        </FormField>

        {submitError ? (
          <p role="alert" className="text-sm text-danger">
            {submitError}
          </p>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={mutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            Hủy bỏ
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            {isEdit ? 'Lưu thay đổi' : 'Tạo phiên'}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}
