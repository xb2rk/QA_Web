import type { ServerRun } from '@aether/contracts';
import type { ServerRunStartBlock } from '@aether/domain';
import { useMutation, useQueryClient } from '@tanstack/react-query';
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
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/patterns/form-field';
import { ApiRequestError } from '@/lib/api/client';
import { blockRun, cancelRun, completeRun, requeueRun, startRun } from './api';
import { START_BLOCK_REASONS } from './queue-model';

export interface RunActionsProps {
  run: ServerRun;
  canManage: boolean;
  canCancelRequest: boolean;
  /** Lý do chưa bắt đầu được suy từ bảng hàng đợi; null/undefined = chưa rõ phía client, API kiểm tra lại. */
  startBlock?: ServerRunStartBlock | null;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError ? error.message : fallback;
}

/** Hành động vòng đời một lượt Server theo trạng thái + quyền; nút khóa luôn kèm lý do nhìn thấy được. */
export function RunActions({ run, canManage, canCancelRequest, startBlock }: RunActionsProps) {
  const queryClient = useQueryClient();
  const [dialog, setDialog] = React.useState<'block' | 'cancel' | null>(null);
  const [reason, setReason] = React.useState('');
  const [reasonError, setReasonError] = React.useState<string | null>(null);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['server-queue'] });
    void queryClient.invalidateQueries({ queryKey: ['server-run-by-request'] });
    void queryClient.invalidateQueries({ queryKey: ['server-run-history'] });
    void queryClient.invalidateQueries({ queryKey: ['schedule'] });
    void queryClient.invalidateQueries({ queryKey: ['request', run.requestId] });
    void queryClient.invalidateQueries({ queryKey: ['requests'] });
  };

  const onError = (fallback: string) => (error: unknown) => {
    toast.error(errorMessage(error, fallback));
    invalidate();
  };

  const startMutation = useMutation({
    mutationFn: () => startRun(run.id, run.revision),
    onSuccess: () => {
      invalidate();
      toast.success(
        'Đã bắt đầu lượt Server. Hãy chạy lượt trên công cụ của bạn rồi xác nhận hoàn tất tại đây.',
      );
    },
    onError: onError('Không thể bắt đầu lượt Server.'),
  });
  const blockMutation = useMutation({
    mutationFn: (value: string) => blockRun(run.id, run.revision, value),
    onSuccess: () => {
      invalidate();
      setDialog(null);
      toast.success('Đã tạm dừng lượt Server.');
    },
    onError: onError('Không thể tạm dừng lượt Server.'),
  });
  const requeueMutation = useMutation({
    mutationFn: () => requeueRun(run.id, run.revision),
    onSuccess: () => {
      invalidate();
      toast.success('Đã đưa lượt về cuối hàng đợi.');
    },
    onError: onError('Không thể đưa lượt lại hàng đợi.'),
  });
  const completeMutation = useMutation({
    mutationFn: () => completeRun(run.id, run.revision),
    onSuccess: () => {
      invalidate();
      toast.success('Đã hoàn tất lượt Server.');
    },
    onError: onError('Không thể hoàn tất lượt Server.'),
  });
  const cancelMutation = useMutation({
    mutationFn: (value: string) => cancelRun(run.id, run.revision, value),
    onSuccess: () => {
      invalidate();
      setDialog(null);
      toast.success('Đã hủy lượt Server và yêu cầu liên quan.');
    },
    onError: onError('Không thể hủy lượt Server.'),
  });

  const anyPending =
    startMutation.isPending ||
    blockMutation.isPending ||
    requeueMutation.isPending ||
    completeMutation.isPending ||
    cancelMutation.isPending;

  const submitDialog = () => {
    const trimmed = reason.trim();
    if (trimmed.length < 3 || trimmed.length > 500) {
      setReasonError('Lý do cần từ 3 đến 500 ký tự.');
      return;
    }
    setReasonError(null);
    if (dialog === 'block') blockMutation.mutate(trimmed);
    if (dialog === 'cancel') cancelMutation.mutate(trimmed);
  };

  const openDialog = (kind: 'block' | 'cancel') => {
    setReason('');
    setReasonError(null);
    setDialog(kind);
  };

  const showManage = canManage;
  const showCancel = canCancelRequest && run.status !== 'completed' && run.status !== 'cancelled';
  if (!showManage && !showCancel) return null;

  const dialogPending = blockMutation.isPending || cancelMutation.isPending;

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        {showManage && run.status === 'scheduled' ? (
          <>
            <Button
              type="button"
              size="sm"
              disabled={startBlock != null || anyPending}
              loading={startMutation.isPending}
              onClick={() => startMutation.mutate()}
            >
              Bắt đầu
            </Button>
            {startBlock ? (
              <span role="status" className="w-full text-xs text-muted">
                {START_BLOCK_REASONS[startBlock]}
              </span>
            ) : null}
          </>
        ) : null}
        {showManage && run.status === 'in_progress' ? (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={anyPending}
              onClick={() => openDialog('block')}
            >
              Tạm dừng
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={anyPending}
              loading={completeMutation.isPending}
              onClick={() => completeMutation.mutate()}
            >
              Hoàn tất
            </Button>
          </>
        ) : null}
        {showManage && run.status === 'blocked' ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={anyPending}
            loading={requeueMutation.isPending}
            onClick={() => requeueMutation.mutate()}
          >
            Đưa lại hàng đợi
          </Button>
        ) : null}
        {showCancel ? (
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={anyPending || run.status === 'in_progress'}
            title={
              run.status === 'in_progress'
                ? 'Không hủy trực tiếp lượt đang chạy; hãy Hoàn tất hoặc Tạm dừng trước.'
                : undefined
            }
            onClick={() => openDialog('cancel')}
          >
            Hủy lượt
          </Button>
        ) : null}
        {showCancel && run.status === 'in_progress' ? (
          <span role="status" className="w-full text-xs text-muted">
            Lượt đang chạy không hủy trực tiếp được; hãy Hoàn tất hoặc Tạm dừng trước.
          </span>
        ) : null}
      </div>

      <Dialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open && !dialogPending) setDialog(null);
        }}
      >
        <DialogContent className="p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {dialog === 'block' ? 'Tạm dừng lượt Server' : 'Hủy lượt Server'}
            </DialogTitle>
            <DialogDescription>
              {dialog === 'block'
                ? 'Lượt dừng giữa chừng và giải phóng làn cho các lượt khác. Lý do bắt buộc sẽ hiện trong lịch sử lượt.'
                : 'Yêu cầu liên quan cũng chuyển sang đã hủy. Lý do bắt buộc sẽ hiện trong lịch sử.'}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-3">
            <FormField
              label="Lý do"
              htmlFor="run-action-reason"
              required
              error={reasonError ?? undefined}
            >
              <Textarea
                id="run-action-reason"
                rows={4}
                maxLength={500}
                placeholder={
                  dialog === 'block'
                    ? 'Ví dụ: Dev chưa trả hàng, sẽ chạy lại sau…'
                    : 'Ví dụ: Không còn nhu cầu test lượt này…'
                }
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
                  setReasonError(null);
                }}
              />
            </FormField>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={dialogPending}
                onClick={() => setDialog(null)}
              >
                Quay lại
              </Button>
              <Button
                type="button"
                variant={dialog === 'cancel' ? 'destructive' : 'default'}
                loading={dialogPending}
                onClick={submitDialog}
              >
                Xác nhận
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
