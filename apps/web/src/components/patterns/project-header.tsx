import type {
  ProjectDto,
  ProjectManagerSummary,
  ProjectQaPositions,
  ProjectStatus,
} from '@aether/contracts';
import { Link, useNavigate } from '@tanstack/react-router';
import { ChevronDown, FolderKanban } from 'lucide-react';
import * as React from 'react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn, getInitials } from '@/lib/utils';
import { ProjectStatusBadge } from './status-badge';

export type ProjectTab = 'overview' | 'requests' | 'team';

export interface ProjectHeaderProject {
  id: string;
  code: string;
  name: string;
  status: ProjectStatus;
  pic: ProjectManagerSummary | null;
  qaPositions: ProjectQaPositions;
}

export interface ProjectSwitcherProject {
  id: string;
  code: string;
  name: string;
}

export interface ProjectHeaderProps {
  project: ProjectHeaderProject;
  activeTab: ProjectTab;
  switchableProjects?: readonly ProjectSwitcherProject[];
  actions?: React.ReactNode;
}

const TABS: readonly { id: ProjectTab; label: string }[] = [
  { id: 'overview', label: 'Tổng quan' },
  { id: 'requests', label: 'Yêu cầu' },
  { id: 'team', label: 'Thành viên' },
];

function tabPath(projectId: string, tab: ProjectTab): string {
  if (tab === 'overview') return `/projects/${projectId}`;
  return `/projects/${projectId}/${tab}`;
}

function AssignmentChip({
  label,
  person,
}: {
  label: string;
  person: ProjectManagerSummary | null;
}) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2 rounded-full border border-line bg-soft py-1 pr-3 pl-1.5">
      <span className="text-xs font-medium text-muted">{label}</span>
      {person ? (
        <>
          <Avatar className="size-5">
            <AvatarFallback className="text-[10px]">
              {getInitials(person.displayName)}
            </AvatarFallback>
          </Avatar>
          <span className="max-w-44 truncate text-[13px] font-medium text-ink">
            {person.displayName}
          </span>
        </>
      ) : (
        <span className="text-[13px] text-subtle">Chưa gán</span>
      )}
    </span>
  );
}

export function ProjectHeader({
  project,
  activeTab,
  switchableProjects = [],
  actions,
}: ProjectHeaderProps) {
  const navigate = useNavigate();
  const others = switchableProjects.filter((item) => item.id !== project.id);

  return (
    <header data-slot="project-header" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-panel bg-brand-tint text-brand">
              <FolderKanban className="size-5" aria-hidden="true" />
            </span>
            <h1 className="truncate text-2xl font-semibold tracking-tight text-ink">
              {project.name}
            </h1>
            <span className="rounded-control bg-soft px-2 py-0.5 text-xs font-semibold tracking-wide text-muted">
              {project.code}
            </span>
            <ProjectStatusBadge status={project.status} />
          </div>
          <div className="flex flex-wrap items-center gap-2" aria-label="Phân công dự án">
            <AssignmentChip label="PIC" person={project.pic} />
            <AssignmentChip label="QA chính" person={project.qaPositions.primary} />
            <AssignmentChip label="QA phụ" person={project.qaPositions.secondary} />
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {others.length > 0 ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  <ChevronDown aria-hidden="true" />
                  Chuyển dự án
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel>Chọn dự án khác</DropdownMenuLabel>
                {others.map((item) => (
                  <DropdownMenuItem
                    key={item.id}
                    onSelect={() => {
                      void navigate({ href: tabPath(item.id, activeTab) });
                    }}
                  >
                    <span className="font-medium">{item.code}</span>
                    <span className="min-w-0 flex-1 truncate text-muted">{item.name}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          {actions}
        </div>
      </div>

      <nav
        aria-label="Mục trong dự án"
        className="-mb-px flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {TABS.map((tab) => {
          const active = tab.id === activeTab;
          return (
            <Link
              key={tab.id}
              to={tabPath(project.id, tab.id)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                '-mb-px border-b-2 px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-brand',
                active
                  ? 'border-brand text-brand'
                  : 'border-transparent text-muted hover:border-control-border hover:text-ink',
              )}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}

export function toProjectHeaderProject(project: ProjectDto): ProjectHeaderProject {
  return {
    id: project.id,
    code: project.code,
    name: project.name,
    status: project.status,
    pic: project.pic,
    qaPositions: project.qaPositions,
  };
}
