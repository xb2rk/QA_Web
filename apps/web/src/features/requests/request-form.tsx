import { zodResolver } from '@hookform/resolvers/zod';
import {
  createRequestSchema,
  requestPrioritySchema,
  serverModeSchema,
  updateRequestSchema,
  type RequestDetail,
  type RequestKind,
} from '@aether/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import * as React from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ErrorState } from '@/components/patterns/error-state';
import { FormField } from '@/components/patterns/form-field';
import { PageHeader } from '@/components/patterns/page-header';
import {
  RequestKindBadge,
  RequestPriorityBadge,
  RequestStatusBadge,
} from '@/components/patterns/status-badge';
import { projectsQueryOptions } from '@/features/projects';
import { ApiRequestError } from '@/lib/api/client';
import {
  REQUEST_KIND_LABELS,
  REQUEST_PRIORITY_LABELS,
  REQUEST_STATUS_LABELS,
  SERVER_MODE_LABELS,
} from '@/lib/auth/labels';
import { useSession } from '@/lib/auth/session';
import { createRequest, requestQueryOptions, updateRequest } from './api';
import { DEFAULT_REQUEST_LIST_PARAMS, requestListSearchFromParams } from './request-list-model';
import {
  buildCreatePayload,
  buildUpdatePayload,
  getFieldErrors,
  getRevisionConflict,
  type RequestFormValues,
  type RevisionConflictInfo,
} from './request-form-model';

interface RequestFormFields extends RequestFormValues {
  expectedRevision?: number | undefined;
}

export interface RequestFormPageProps {
  /** Có giá trị = chế độ sửa yêu cầu này; không truyền = tạo mới. */
  requestId?: string;
  /** Dự án cố định khi tạo từ tab dự án. */
  presetProjectId?: string | null;
  from?: 'project' | 'global' | undefined;
}

const KIND_DESCRIPTIONS: Record<RequestKind, string> = {
  qa: 'Công việc kiểm thử, chia thành nhiều phiên QA.',
  server: 'Một lượt chạy trên hàng đợi Server dùng chung.',
};

function toFormValues(
  request: RequestDetail | null,
  presetProjectId: string | null,
): RequestFormFields {
  if (!request) {
    return {
      kind: 'qa',
      projectId: presetProjectId ?? '',
      title: '',
      description: '',
      priority: 'normal',
      estimatedMinutes: undefined,
      mode: 'draft',
      durationMinutes: 360,
    };
  }
  return {
    kind: request.kind,
    projectId: request.project.id,
    title: request.title,
    description: request.description,
    priority: request.priority,
    estimatedMinutes: request.estimatedMinutes ?? undefined,
    mode: request.mode ?? 'draft',
    durationMinutes: request.durationMinutes ?? 360,
    expectedRevision: request.revision,
  };
}

export function RequestFormPage({
  requestId,
  presetProjectId = null,
  from = 'global',
}: RequestFormPageProps) {
  const isEdit = Boolean(requestId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { me } = useSession();

  const requestQuery = useQuery({
    ...requestQueryOptions(requestId ?? ''),
    enabled: isEdit,
  });
  const existing = isEdit ? (requestQuery.data ?? null) : null;

  const projectsQuery = useQuery({
    ...projectsQueryOptions({ page: 1, pageSize: 100, includeArchived: false }),
    enabled: !isEdit && !presetProjectId,
  });

  const form = useForm<RequestFormFields>({
    resolver: zodResolver(isEdit ? updateRequestSchema : createRequestSchema) as never,
    defaultValues: toFormValues(null, presetProjectId),
  });
  const { reset } = form;

  React.useEffect(() => {
    if (existing) {
      reset(toFormValues(existing, presetProjectId));
    }
  }, [existing, presetProjectId, reset]);

  const [serverFieldErrors, setServerFieldErrors] = React.useState<Record<string, string>>({});
  const [revisionConflict, setRevisionConflict] = React.useState<RevisionConflictInfo | null>(null);

  const kindValue = useWatch({ control: form.control, name: 'kind' });
  const modeValue = useWatch({ control: form.control, name: 'mode' });
  const priorityValue = useWatch({ control: form.control, name: 'priority' });
  const projectIdValue = useWatch({ control: form.control, name: 'projectId' });
  const estimatedValue = useWatch({ control: form.control, name: 'estimatedMinutes' });
  const durationValue = useWatch({ control: form.control, name: 'durationMinutes' });
  const isDirty = form.formState.isDirty;

  // Cảnh báo rời trang khi form đã đổi mà chưa lưu (chưa có cơ chế chặn điều hướng nội bộ).
  React.useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const goBackToDetail = React.useCallback(
    (id: string) => {
      void navigate({
        to: '/requests/$requestId',
        params: { requestId: id },
        search: { from },
      });
    },
    [from, navigate],
  );

  const goCancel = React.useCallback(() => {
    if (isEdit && existing) {
      goBackToDetail(existing.id);
    } else if (presetProjectId) {
      void navigate({
        to: '/projects/$projectId/requests',
        params: { projectId: presetProjectId },
        search: requestListSearchFromParams(DEFAULT_REQUEST_LIST_PARAMS, {
          includeProjectSearch: false,
        }),
      });
    } else {
      void navigate({
        to: '/requests',
        search: requestListSearchFromParams(DEFAULT_REQUEST_LIST_PARAMS, {
          includeProjectSearch: true,
        }),
      });
    }
  }, [existing, goBackToDetail, isEdit, navigate, presetProjectId]);

  const mutation = useMutation({
    mutationFn: async (values: RequestFormFields) => {
      if (isEdit && existing) {
        return updateRequest(
          existing.id,
          buildUpdatePayload(values, values.expectedRevision ?? existing.revision),
        );
      }
      return createRequest(buildCreatePayload(values));
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ['requests'] });
      void queryClient.invalidateQueries({ queryKey: ['request', saved.id] });
      toast.success(isEdit ? 'Đã lưu thay đổi yêu cầu.' : 'Đã tạo yêu cầu thành công.');
      goBackToDetail(saved.id);
    },
    onError: (error) => {
      setServerFieldErrors(getFieldErrors(error));
      setRevisionConflict(getRevisionConflict(error) ?? null);
      toast.error(
        error instanceof ApiRequestError ? error.message : 'Đã có lỗi xảy ra. Vui lòng thử lại.',
      );
    },
  });

  const handleSubmit = form.handleSubmit((values) => {
    setServerFieldErrors({});
    setRevisionConflict(null);
    mutation.mutate(values as RequestFormFields);
  });

  const reloadLatest = async () => {
    const fresh = await requestQuery.refetch();
    if (fresh.data) {
      reset(toFormValues(fresh.data, presetProjectId));
      setRevisionConflict(null);
      setServerFieldErrors({});
      toast.success('Đã tải dữ liệu mới nhất. Kiểm tra lại thay đổi rồi lưu.');
    }
  };

  const switchKind = (next: RequestKind) => {
    if (isEdit || next === kindValue) return;
    const current = form.getValues();
    reset({
      ...current,
      kind: next,
      estimatedMinutes: next === 'qa' ? current.estimatedMinutes : undefined,
      mode: next === 'server' ? 'draft' : undefined,
      durationMinutes: next === 'server' ? 360 : undefined,
    });
  };

  const switchMode = (mode: 'test' | 'draft') => {
    form.setValue('mode', mode, { shouldValidate: true, shouldDirty: true });
    if (mode === 'test') {
      form.setValue('durationMinutes', 360, { shouldValidate: true, shouldDirty: true });
    }
  };

  if (isEdit && requestQuery.isPending) {
    return (
      <div className="space-y-4" aria-label="Đang tải yêu cầu">
        <div className="h-10 w-1/3 animate-pulse rounded-panel bg-soft" />
        <div className="h-64 w-full animate-pulse rounded-panel bg-soft" />
      </div>
    );
  }

  if (isEdit && (requestQuery.isError || !existing)) {
    return (
      <ErrorState
        title="Không thể mở yêu cầu để sửa"
        message="Không tìm thấy yêu cầu hoặc bạn không có quyền sửa yêu cầu này."
        onRetry={() => void requestQuery.refetch()}
      />
    );
  }

  if (
    existing &&
    (existing.status === 'completed' ||
      existing.status === 'cancelled' ||
      existing.project.status === 'archived')
  ) {
    return (
      <div className="space-y-4">
        <ErrorState
          title="Không sửa được yêu cầu này"
          message={
            existing.project.status === 'archived'
              ? 'Dự án đã lưu trữ nên yêu cầu này chỉ xem được.'
              : 'Yêu cầu đã kết thúc nên không sửa được nữa.'
          }
        />
        <Button variant="outline" onClick={() => goBackToDetail(existing.id)}>
          Quay lại chi tiết
        </Button>
      </div>
    );
  }

  const { errors } = form.formState;
  const fieldError = (field: string) =>
    serverFieldErrors[field] ??
    (errors[field as keyof RequestFormFields]?.message as string | undefined);

  const selectedProject =
    projectsQuery.data?.items.find((item) => item.id === projectIdValue) ??
    me?.projects.find((item) => item.id === projectIdValue) ??
    (existing && existing.project.id === projectIdValue ? existing.project : null);
  const serverFieldsLocked = Boolean(
    existing && existing.kind === 'server' && existing.status !== 'submitted',
  );

  const previewDuration =
    kindValue === 'qa'
      ? estimatedValue == null || Number.isNaN(estimatedValue)
        ? 'Chưa có ước lượng thời gian'
        : `Ước lượng ${estimatedValue} phút`
      : `${modeValue === 'test' ? 'Test · 360 phút' : `Draft · ${durationValue ?? '—'} phút`}`;

  return (
    <div className="space-y-5">
      <PageHeader
        title={isEdit ? 'Sửa yêu cầu' : 'Tạo yêu cầu'}
        description={
          isEdit
            ? 'Cập nhật thông tin yêu cầu; loại và dự án không đổi được.'
            : 'Yêu cầu thuộc một dự án và bắt đầu ở trạng thái chờ tiếp nhận.'
        }
      />

      {revisionConflict ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-panel border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          <span>
            Yêu cầu vừa được cập nhật sang trạng thái “
            {REQUEST_STATUS_LABELS[
              revisionConflict.currentStatus as keyof typeof REQUEST_STATUS_LABELS
            ] ?? revisionConflict.currentStatus}
            ” (revision {revisionConflict.currentRevision}). Dữ liệu bạn đang nhập vẫn được giữ
            nguyên — tải bản mới nhất khi đã sẵn sàng ghi đè phần thay đổi của mình.
          </span>
          <Button type="button" size="sm" variant="outline" onClick={() => void reloadLatest()}>
            Tải lại dữ liệu mới nhất
          </Button>
        </div>
      ) : null}

      <form onSubmit={(event) => void handleSubmit(event)} noValidate>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-4">
            {!isEdit ? (
              <div className="space-y-2">
                <span className="text-sm font-medium text-body">
                  Loại yêu cầu <span className="text-danger">*</span>
                </span>
                <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Loại yêu cầu">
                  {(['qa', 'server'] as const).map((kind) => (
                    <Button
                      key={kind}
                      id={`request-kind-${kind}`}
                      type="button"
                      variant={kindValue === kind ? 'default' : 'outline'}
                      aria-pressed={kindValue === kind}
                      className="h-auto flex-col items-start gap-1 px-4 py-3 text-left whitespace-normal"
                      onClick={() => switchKind(kind)}
                    >
                      <span className="font-semibold">{REQUEST_KIND_LABELS[kind]}</span>
                      <span className="text-xs font-normal opacity-80">
                        {KIND_DESCRIPTIONS[kind]}
                      </span>
                    </Button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <span className="text-sm font-medium text-body">Loại yêu cầu</span>
                <div className="flex items-center gap-2">
                  <RequestKindBadge kind={existing!.kind} />
                  {existing ? <RequestStatusBadge status={existing.status} /> : null}
                </div>
                <p className="text-xs text-muted">Loại yêu cầu không đổi được sau khi tạo.</p>
              </div>
            )}

            {presetProjectId || isEdit ? (
              <div className="space-y-2">
                <span className="text-sm font-medium text-body">Dự án</span>
                <p className="text-sm font-medium text-body">
                  {selectedProject
                    ? `${selectedProject.code} — ${selectedProject.name}`
                    : 'Đang tải thông tin dự án…'}
                </p>
                <p className="text-xs text-muted">Dự án cố định cho yêu cầu này.</p>
              </div>
            ) : (
              <FormField
                label="Dự án"
                htmlFor="request-project"
                required
                error={fieldError('projectId')}
              >
                <Select
                  value={projectIdValue || undefined}
                  onValueChange={(value) =>
                    form.setValue('projectId', value, { shouldValidate: true, shouldDirty: true })
                  }
                >
                  <SelectTrigger id="request-project" className="w-full">
                    <SelectValue placeholder="Chọn dự án" />
                  </SelectTrigger>
                  <SelectContent>
                    {(projectsQuery.data?.items ?? []).map((project) => (
                      <SelectItem key={project.id} value={project.id}>
                        {project.code} — {project.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            )}

            <FormField label="Tiêu đề" htmlFor="request-title" required error={fieldError('title')}>
              <Input
                id="request-title"
                placeholder="Ví dụ: Kiểm thử luồng thanh toán"
                maxLength={160}
                {...form.register('title')}
              />
            </FormField>

            <FormField
              label="Mô tả"
              htmlFor="request-description"
              hint="Văn bản thuần, tối đa 5.000 ký tự."
              error={fieldError('description')}
            >
              <Textarea
                id="request-description"
                rows={6}
                maxLength={5000}
                placeholder="Bối cảnh, phạm vi kiểm thử, tiêu chí hoàn thành…"
                {...form.register('description')}
              />
            </FormField>

            <FormField
              label="Mức ưu tiên"
              htmlFor="request-priority"
              error={fieldError('priority')}
            >
              <Select
                value={priorityValue}
                onValueChange={(value) =>
                  form.setValue('priority', requestPrioritySchema.parse(value), {
                    shouldValidate: true,
                    shouldDirty: true,
                  })
                }
              >
                <SelectTrigger id="request-priority" className="w-full sm:w-64">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {requestPrioritySchema.options.map((priority) => (
                    <SelectItem key={priority} value={priority}>
                      {REQUEST_PRIORITY_LABELS[priority]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            {kindValue === 'qa' ? (
              <FormField
                label="Ước lượng thời gian (phút)"
                htmlFor="request-estimated"
                hint="Tuỳ chọn, từ 15 đến 4.800 phút và chia hết cho 15. Để trống nếu chưa ước lượng."
                error={fieldError('estimatedMinutes')}
              >
                <Input
                  id="request-estimated"
                  type="number"
                  min={15}
                  max={4800}
                  step={15}
                  placeholder="Ví dụ: 120"
                  className="sm:w-64"
                  {...form.register('estimatedMinutes', {
                    setValueAs: (value: unknown) => {
                      if (value === '' || value == null) return isEdit ? null : undefined;
                      return Number(value);
                    },
                  })}
                />
              </FormField>
            ) : (
              <>
                <FormField
                  label="Chế độ Server"
                  htmlFor="request-mode"
                  required
                  hint={
                    serverFieldsLocked
                      ? 'Chế độ chỉ sửa được khi yêu cầu còn chờ tiếp nhận.'
                      : undefined
                  }
                  error={fieldError('mode')}
                >
                  <Select
                    value={modeValue}
                    disabled={serverFieldsLocked}
                    onValueChange={(value) => switchMode(serverModeSchema.parse(value))}
                  >
                    <SelectTrigger id="request-mode" className="w-full sm:w-64">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {serverModeSchema.options.map((mode) => (
                        <SelectItem key={mode} value={mode}>
                          {SERVER_MODE_LABELS[mode]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField
                  label="Thời lượng lượt chạy (phút)"
                  htmlFor="request-duration"
                  hint={
                    modeValue === 'test'
                      ? 'Loại Test cố định 360 phút.'
                      : 'Draft: 30–360 phút, chia hết cho 30.'
                  }
                  error={fieldError('durationMinutes')}
                >
                  <Input
                    id="request-duration"
                    type="number"
                    min={30}
                    max={360}
                    step={30}
                    disabled={serverFieldsLocked || modeValue === 'test'}
                    className="sm:w-64"
                    {...form.register('durationMinutes', {
                      setValueAs: (value: unknown) => {
                        if (value === '' || value == null) return undefined;
                        return Number(value);
                      },
                    })}
                  />
                </FormField>
              </>
            )}
          </div>

          <Card className="h-fit lg:sticky lg:top-4">
            <CardHeader>
              <CardTitle className="text-base">Xem trước</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex flex-wrap items-center gap-1.5">
                <RequestKindBadge kind={kindValue} />
                <RequestPriorityBadge priority={priorityValue} />
                {existing ? <RequestStatusBadge status={existing.status} /> : null}
              </div>
              <dl className="space-y-2">
                <div>
                  <dt className="text-muted">Dự án</dt>
                  <dd className="font-medium text-body">
                    {selectedProject
                      ? `${selectedProject.code} — ${selectedProject.name}`
                      : 'Chưa chọn dự án'}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Thời lượng</dt>
                  <dd className="font-medium text-body">{previewDuration}</dd>
                </div>
                <div>
                  <dt className="text-muted">Trạng thái</dt>
                  <dd className="font-medium text-body">
                    {existing ? REQUEST_STATUS_LABELS[existing.status] : 'Chờ tiếp nhận'}
                  </dd>
                </div>
              </dl>
              <p className="text-xs leading-relaxed text-muted">
                {kindValue === 'server'
                  ? 'Tiếp nhận và xếp hàng đợi Server thuộc giai đoạn hàng đợi; yêu cầu này dừng ở trạng thái chờ tiếp nhận.'
                  : 'Sau khi tạo, QA sẽ tiếp nhận rồi phân bổ các phiên kiểm thử.'}
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={mutation.isPending} onClick={goCancel}>
            Hủy bỏ
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            {isEdit ? 'Lưu thay đổi' : 'Tạo yêu cầu'}
          </Button>
        </div>
      </form>
    </div>
  );
}
