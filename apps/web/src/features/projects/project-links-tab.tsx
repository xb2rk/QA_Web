import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  ExternalLink,
  FileSpreadsheet,
  GitBranch,
  Link2,
  Pencil,
  Plus,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfirmDialog } from '@/components/patterns/confirm-dialog';
import { EmptyState } from '@/components/patterns/empty-state';
import { ErrorState } from '@/components/patterns/error-state';
import { FilterBar } from '@/components/patterns/filter-bar';
import type { ProjectLinkDto, ProjectLinkKind } from '@aether/contracts';
import { PROJECT_LINK_KIND_LABELS } from '@/lib/auth/labels';
import { hasProjectPermission } from '@/lib/auth/permissions';
import { ApiRequestError, useSession } from '@/lib/auth/session';
import { createLink, deleteLink, linksQueryOptions, projectQueryOptions, updateLink } from './api';
import {
  LinkFormDialog,
  toCreateLinkPayload,
  toUpdateLinkPayload,
  type LinkFormValues,
} from './link-form-dialog';

const KIND_ICONS: Record<ProjectLinkKind, LucideIcon> = {
  repo: GitBranch,
  spreadsheet: FileSpreadsheet,
  wiki: BookOpen,
  other: Link2,
};

function mutationMessage(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError ? error.message : fallback;
}

export function ProjectLinksTab({ projectId }: { projectId: string }) {
  const { me } = useSession();
  const queryClient = useQueryClient();
  const [kindFilter, setKindFilter] = React.useState<ProjectLinkKind | 'all'>('all');
  const [linkDialogOpen, setLinkDialogOpen] = React.useState(false);
  const [editingLink, setEditingLink] = React.useState<ProjectLinkDto | null>(null);
  const [linkError, setLinkError] = React.useState<string | null>(null);
  const [deletingLink, setDeletingLink] = React.useState<ProjectLinkDto | null>(null);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  const projectQuery = useQuery(projectQueryOptions(projectId));
  const linksQuery = useQuery(linksQueryOptions(projectId, { page: 1, pageSize: 100 }));

  const project = projectQuery.data;
  const archived = project?.status === 'archived';
  const canManageLinks = project
    ? hasProjectPermission(me, projectId, 'project:link:manage') && !archived
    : false;

  const invalidateLinks = () => {
    void queryClient.invalidateQueries({ queryKey: ['project', projectId, 'links'] });
  };

  const linkMutation = useMutation({
    mutationFn: (values: LinkFormValues) =>
      editingLink
        ? updateLink(projectId, editingLink.id, toUpdateLinkPayload(values))
        : createLink(projectId, toCreateLinkPayload(values)),
    onSuccess: () => {
      setLinkDialogOpen(false);
      setEditingLink(null);
      setLinkError(null);
      invalidateLinks();
      toast.success(editingLink ? 'Đã cập nhật liên kết.' : 'Đã thêm liên kết.');
    },
    onError: (error) => setLinkError(mutationMessage(error, 'Không thể lưu liên kết.')),
  });

  const deleteMutation = useMutation({
    mutationFn: (link: ProjectLinkDto) => deleteLink(projectId, link.id),
    onSuccess: () => {
      setDeletingLink(null);
      setDeleteError(null);
      invalidateLinks();
      toast.success('Đã xóa liên kết.');
    },
    onError: (error) => setDeleteError(mutationMessage(error, 'Không thể xóa liên kết.')),
  });

  const allLinks = linksQuery.data?.items ?? [];
  const visibleLinks =
    kindFilter === 'all' ? allLinks : allLinks.filter((link) => link.kind === kindFilter);

  return (
    <div className="space-y-4">
      {archived ? (
        <p className="rounded-panel border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning">
          Dự án đã lưu trữ nên liên kết chỉ để xem.
        </p>
      ) : null}

      <FilterBar
        activeFilterCount={kindFilter === 'all' ? 0 : 1}
        activeFilterChips={
          kindFilter === 'all'
            ? []
            : [
                {
                  key: 'kind',
                  label: PROJECT_LINK_KIND_LABELS[kindFilter],
                  onRemove: () => setKindFilter('all'),
                },
              ]
        }
        onResetFilters={() => setKindFilter('all')}
        actions={
          canManageLinks ? (
            <Button
              onClick={() => {
                setEditingLink(null);
                setLinkError(null);
                setLinkDialogOpen(true);
              }}
            >
              <Plus aria-hidden="true" />
              Thêm liên kết
            </Button>
          ) : undefined
        }
      >
        <Select
          value={kindFilter}
          onValueChange={(value) => setKindFilter(value as ProjectLinkKind | 'all')}
        >
          <SelectTrigger className="w-full" aria-label="Lọc theo loại liên kết">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Mọi loại liên kết</SelectItem>
            {(Object.keys(PROJECT_LINK_KIND_LABELS) as ProjectLinkKind[]).map((kind) => (
              <SelectItem key={kind} value={kind}>
                {PROJECT_LINK_KIND_LABELS[kind]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterBar>

      {linksQuery.isPending ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : linksQuery.isError ? (
        <ErrorState
          message={mutationMessage(linksQuery.error, 'Không thể tải liên kết.')}
          onRetry={() => void linksQuery.refetch()}
        />
      ) : visibleLinks.length === 0 ? (
        <EmptyState
          icon={Link2}
          title={kindFilter === 'all' ? 'Chưa có liên kết nào' : 'Không có liên kết thuộc loại này'}
          description={
            kindFilter === 'all'
              ? 'Thêm repo, bảng tính hoặc tài liệu của dự án để mọi người tìm nhanh.'
              : 'Thử chọn loại liên kết khác.'
          }
          action={
            canManageLinks && kindFilter === 'all' ? (
              <Button
                onClick={() => {
                  setEditingLink(null);
                  setLinkError(null);
                  setLinkDialogOpen(true);
                }}
              >
                <Plus aria-hidden="true" />
                Thêm liên kết đầu tiên
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-hidden rounded-panel border border-line bg-surface">
          <ul className="divide-y divide-line">
            {visibleLinks.map((link) => {
              const Icon = KIND_ICONS[link.kind];
              return (
                <li
                  key={link.id}
                  className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-soft sm:px-5"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-panel bg-brand-tint text-brand">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="min-w-0 flex-1 rounded-control focus-visible:outline-2 focus-visible:outline-brand"
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-medium break-words text-ink">{link.title}</span>
                      <span className="rounded-full bg-soft px-2 py-0.5 text-xs font-medium text-muted">
                        {PROJECT_LINK_KIND_LABELS[link.kind]}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center gap-1 text-sm break-all text-muted">
                      <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
                      {link.url}
                    </span>
                  </a>
                  {canManageLinks ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm">
                          Sửa
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => {
                            setEditingLink(link);
                            setLinkError(null);
                            setLinkDialogOpen(true);
                          }}
                        >
                          <Pencil aria-hidden="true" />
                          Chỉnh sửa
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-danger focus:text-danger"
                          onSelect={() => {
                            setDeletingLink(link);
                            setDeleteError(null);
                          }}
                        >
                          <Trash2 aria-hidden="true" />
                          Xóa liên kết
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <LinkFormDialog
        open={linkDialogOpen}
        onOpenChange={(open) => {
          setLinkDialogOpen(open);
          if (!open) {
            setEditingLink(null);
            setLinkError(null);
          }
        }}
        initial={editingLink}
        pending={linkMutation.isPending}
        errorMessage={linkError}
        onSubmit={(values) => linkMutation.mutate(values)}
      />

      <ConfirmDialog
        open={deletingLink !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingLink(null);
            setDeleteError(null);
          }
        }}
        title="Xóa liên kết này?"
        description={`Liên kết “${deletingLink?.title ?? ''}” sẽ không còn hiển thị trong dự án.`}
        confirmLabel="Xóa liên kết"
        destructive
        pending={deleteMutation.isPending}
        errorMessage={deleteError}
        onConfirm={() => {
          if (deletingLink) deleteMutation.mutate(deletingLink);
        }}
      />
    </div>
  );
}
