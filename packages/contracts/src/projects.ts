import { z } from 'zod';
import {
  grantCapabilitySchema,
  projectQaPositionSchema,
  projectRoleSchema,
  projectStatusSchema,
  systemRoleSchema,
  userStatusSchema,
} from './identity.js';

export const projectCodeSchema = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .pipe(
    z
      .string()
      .regex(
        /^[A-Z0-9][A-Z0-9-]{0,14}[A-Z0-9]$/,
        'Mã dự án gồm 2-16 ký tự chữ/số/dấu gạch nối, không bắt đầu hoặc kết thúc bằng dấu gạch nối.',
      ),
  );
export type ProjectCode = z.infer<typeof projectCodeSchema>;

const normalizedEmailSchema = z
  .string()
  .trim()
  .transform((value) => value.toLowerCase())
  .pipe(z.email());

export const projectManagerSummarySchema = z.object({
  userId: z.string().min(1),
  email: z.email(),
  displayName: z.string().min(1),
  title: z.string().nullable(),
});
export type ProjectManagerSummary = z.infer<typeof projectManagerSummarySchema>;

export const projectQaPositionsSchema = z.object({
  primary: projectManagerSummarySchema.nullable(),
  secondary: projectManagerSummarySchema.nullable(),
});
export type ProjectQaPositions = z.infer<typeof projectQaPositionsSchema>;

export const projectSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  name: z.string().min(1),
  description: z.string().nullable(),
  status: projectStatusSchema,
  revision: z.number().int().min(1),
  memberCount: z.number().int().min(0),
  managers: z.array(projectManagerSummarySchema),
  pic: projectManagerSummarySchema.nullable(),
  qaPositions: projectQaPositionsSchema,
  archivedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type ProjectDto = z.infer<typeof projectSchema>;

export const projectSummarySchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  name: z.string().min(1),
  status: projectStatusSchema,
  memberCount: z.number().int().min(0),
  pic: projectManagerSummarySchema.nullable(),
  qaPrimary: projectManagerSummarySchema.nullable(),
  qaSecondary: projectManagerSummarySchema.nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type ProjectSummary = z.infer<typeof projectSummarySchema>;

export const createProjectRequestSchema = z
  .object({
    name: z.string().trim().min(1, 'Vui lòng nhập tên dự án.').max(160),
    code: projectCodeSchema.optional(),
    description: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();
export type CreateProjectRequest = z.infer<typeof createProjectRequestSchema>;

export const updateProjectRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(160).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    expectedRevision: z.number().int().min(1),
  })
  .strict()
  .refine((value) => value.name !== undefined || value.description !== undefined, {
    message: 'Cần ít nhất một trường để cập nhật.',
  });
export type UpdateProjectRequest = z.infer<typeof updateProjectRequestSchema>;

export const projectLinkUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(1024)
  .refine((value) => /^https?:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?(?:[/?#]\S*)?$/.test(value), {
    message: 'URL phải bắt đầu bằng http:// hoặc https://.',
  });

export const projectLinkKindSchema = z.enum(['repo', 'spreadsheet', 'wiki', 'other']);
export type ProjectLinkKind = z.infer<typeof projectLinkKindSchema>;

export const projectLinkSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  title: z.string().min(1),
  url: z.string().min(1),
  kind: projectLinkKindSchema,
  sortOrder: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type ProjectLinkDto = z.infer<typeof projectLinkSchema>;

export const createProjectLinkRequestSchema = z
  .object({
    title: z.string().trim().min(1, 'Vui lòng nhập tiêu đề link.').max(160),
    url: projectLinkUrlSchema,
    kind: projectLinkKindSchema.optional(),
    sortOrder: z.number().int().min(0).max(9999).optional(),
  })
  .strict();
export type CreateProjectLinkRequest = z.infer<typeof createProjectLinkRequestSchema>;

export const updateProjectLinkRequestSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    url: projectLinkUrlSchema.optional(),
    kind: projectLinkKindSchema.optional(),
    sortOrder: z.number().int().min(0).max(9999).optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Cần ít nhất một trường để cập nhật.',
  });
export type UpdateProjectLinkRequest = z.infer<typeof updateProjectLinkRequestSchema>;

export const projectMemberSchema = z.object({
  userId: z.string().min(1),
  email: z.email(),
  displayName: z.string().min(1),
  systemRole: systemRoleSchema,
  userStatus: userStatusSchema,
  title: z.string().nullable(),
  role: projectRoleSchema,
  grants: z.array(grantCapabilitySchema),
  isPic: z.boolean(),
  qaPosition: projectQaPositionSchema.nullable(),
  joinedAt: z.iso.datetime(),
});
export type ProjectMemberDto = z.infer<typeof projectMemberSchema>;

export const projectMemberTitleSchema = z.string().trim().max(60).nullable();

export const addProjectMemberRequestSchema = z
  .object({
    email: normalizedEmailSchema,
    role: projectRoleSchema,
    title: projectMemberTitleSchema.optional(),
  })
  .strict();
export type AddProjectMemberRequest = z.infer<typeof addProjectMemberRequestSchema>;

export const updateProjectMemberRequestSchema = z
  .object({
    role: projectRoleSchema.optional(),
    title: projectMemberTitleSchema.optional(),
  })
  .strict()
  .refine((value) => value.role !== undefined || value.title !== undefined, {
    message: 'Cần ít nhất một trường để cập nhật.',
  });
export type UpdateProjectMemberRequest = z.infer<typeof updateProjectMemberRequestSchema>;

export const setProjectGrantRequestSchema = z
  .object({
    capability: grantCapabilitySchema,
    enabled: z.boolean(),
  })
  .strict();
export type SetProjectGrantRequest = z.infer<typeof setProjectGrantRequestSchema>;

export const setProjectPicRequestSchema = z
  .object({
    userId: z.string().min(1).nullable(),
  })
  .strict();
export type SetProjectPicRequest = z.infer<typeof setProjectPicRequestSchema>;

export const setProjectQaPositionsRequestSchema = z
  .object({
    primaryUserId: z.string().min(1).nullable(),
    secondaryUserId: z.string().min(1).nullable(),
  })
  .strict()
  .refine(
    (value) =>
      value.primaryUserId === null ||
      value.secondaryUserId === null ||
      value.primaryUserId !== value.secondaryUserId,
    { message: 'Một người không thể giữ cả vị trí QA chính và QA phụ.' },
  );
export type SetProjectQaPositionsRequest = z.infer<typeof setProjectQaPositionsRequestSchema>;
