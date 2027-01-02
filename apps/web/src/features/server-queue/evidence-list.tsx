import type { ServerRunStatus } from '@aether/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileImage, FileText, Upload } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { ErrorState } from '@/components/patterns/error-state';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiRequestError } from '@/lib/api/client';
import { formatDateTime } from '@/lib/utils';
import { downloadEvidence, evidenceQueryOptions, uploadEvidence } from './api';

const MAX_BYTES = 15 * 1024 * 1024;
const MAX_COUNT = 20;
const ACCEPTED = '.png,.jpg,.jpeg,.webp,.pdf';
const UPLOADABLE_STATUSES: readonly ServerRunStatus[] = ['in_progress', 'blocked', 'completed'];

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError ? error.message : fallback;
}

function formatBytes(size: number): string {
  if (size >= 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MiB`;
  if (size >= 1024) return `${Math.round(size / 1024)} KiB`;
  return `${size} B`;
}

export interface EvidenceListProps {
  runId: string;
  canUpload: boolean;
  runStatus: ServerRunStatus;
}

/** Bằng chứng của một lượt: danh sách, tải xuống và tải lên (chỉ khi đủ quyền + trạng thái). */
export function EvidenceList({ runId, canUpload, runStatus }: EvidenceListProps) {
  const queryClient = useQueryClient();
  const [clientError, setClientError] = React.useState<string | null>(null);
  const query = useQuery(evidenceQueryOptions(runId));
  const items = query.data?.items ?? [];
  const uploadable = canUpload && UPLOADABLE_STATUSES.includes(runStatus);
  const atLimit = items.length >= MAX_COUNT;

  const uploadMutation = useMutation({
    mutationFn: (file: File) => uploadEvidence(runId, file),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['evidence', runId] });
      toast.success('Đã tải bằng chứng lên.');
    },
    onError: (error) => {
      toast.error(errorMessage(error, 'Không thể tải bằng chứng lên.'));
    },
  });

  const downloadMutation = useMutation({
    mutationFn: (input: { id: string; filename: string }) =>
      downloadEvidence(input.id, input.filename),
    onError: (error) => {
      toast.error(errorMessage(error, 'Không thể tải bằng chứng xuống.'));
    },
  });

  const onFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setClientError(null);
    if (file.size > MAX_BYTES) {
      setClientError('Tệp vượt quá 15 MiB.');
      return;
    }
    if (atLimit) {
      setClientError(`Lượt này đã đủ ${MAX_COUNT} tệp bằng chứng tối đa.`);
      return;
    }
    uploadMutation.mutate(file);
  };

  return (
    <section aria-label="Bằng chứng lượt Server" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold text-ink">
          Bằng chứng ({items.length}/{MAX_COUNT})
        </h3>
        {uploadable ? (
          <span className="flex items-center gap-2">
            <label
              htmlFor={`evidence-upload-${runId}`}
              className={`${buttonVariants({ size: 'sm' })} ${atLimit || uploadMutation.isPending ? 'pointer-events-none opacity-50' : 'cursor-pointer'}`}
            >
              <Upload aria-hidden="true" />
              {uploadMutation.isPending ? 'Đang tải lên…' : 'Tải bằng chứng lên'}
            </label>
            <Input
              id={`evidence-upload-${runId}`}
              type="file"
              accept={ACCEPTED}
              aria-label="Chọn tệp bằng chứng để tải lên"
              className="sr-only"
              disabled={uploadMutation.isPending || atLimit}
              onChange={onFileChange}
            />
          </span>
        ) : canUpload ? (
          <span className="text-xs text-muted">
            Chỉ tải bằng chứng khi lượt đang chạy, tạm dừng hoặc đã hoàn tất.
          </span>
        ) : null}
      </div>
      {clientError ? (
        <p role="alert" className="text-sm text-danger">
          {clientError}
        </p>
      ) : null}
      <p className="text-xs text-muted">
        Chỉ nhận PNG, JPEG, WebP, PDF; tối đa 15 MiB mỗi tệp. Nội dung tệp được kiểm tra phía máy
        chủ.
      </p>

      {query.isPending ? (
        <div className="space-y-2" aria-label="Đang tải bằng chứng">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-2/3" />
        </div>
      ) : query.isError ? (
        <ErrorState
          title="Không tải được bằng chứng"
          message={errorMessage(query.error, 'Đã có lỗi khi tải danh sách bằng chứng.')}
          onRetry={() => void query.refetch()}
        />
      ) : items.length === 0 ? (
        <p className="text-sm text-muted">Chưa có bằng chứng nào cho lượt này.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => {
            const isPdf = item.mimeType === 'application/pdf';
            const Icon = isPdf ? FileText : FileImage;
            return (
              <li
                key={item.id}
                className="flex flex-wrap items-center gap-2 rounded-panel border border-line px-3 py-2"
              >
                <Icon aria-hidden="true" className="size-4 shrink-0 text-muted" />
                <span className="min-w-0">
                  <span
                    className="block truncate text-sm font-medium text-body"
                    title={item.filename}
                  >
                    {item.filename}
                  </span>
                  <span className="block text-xs text-muted">
                    {formatBytes(item.sizeBytes)} · {item.uploadedBy.displayName} ·{' '}
                    {formatDateTime(item.createdAt)}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="ml-auto"
                  loading={downloadMutation.isPending && downloadMutation.variables?.id === item.id}
                  onClick={() => downloadMutation.mutate({ id: item.id, filename: item.filename })}
                >
                  <Download aria-hidden="true" /> Tải xuống
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
