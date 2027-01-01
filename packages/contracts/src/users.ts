import { z } from 'zod';
import { paginationQuerySchema } from './common.js';
import {
  projectQaPositionSchema,
  projectRoleSchema,
  systemRoleSchema,
  userSchema,
  userStatusSchema,
} from './identity.js';

export const adminUserSchema = userSchema.extend({
  createdAt: z.iso.datetime(),
  lastLoginAt: z.iso.datetime().nullable(),
});
export type AdminUserDto = z.infer<typeof adminUserSchema>;

export const provisionUserRequestSchema = z
  .object({
    email: z
      .string()
      .trim()
      .transform((value) => value.toLowerCase())
      .pipe(z.email()),
    displayName: z.string().trim().min(1, 'Vui lòng nhập tên hiển thị.').max(120),
    systemRole: systemRoleSchema.optional(),
  })
  .strict();
export type ProvisionUserRequest = z.infer<typeof provisionUserRequestSchema>;

export const updateAdminUserRequestSchema = z
  .object({
    displayName: z.string().trim().min(1).max(120).optional(),
    systemRole: systemRoleSchema.optional(),
  })
  .strict()
  .refine((value) => value.displayName !== undefined || value.systemRole !== undefined, {
    message: 'Cần ít nhất một trường để cập nhật.',
  });
export type UpdateAdminUserRequest = z.infer<typeof updateAdminUserRequestSchema>;

export const updateProfileRequestSchema = z
  .object({
    displayName: z.string().trim().min(1, 'Vui lòng nhập tên hiển thị.').max(120),
  })
  .strict();
export type UpdateProfileRequest = z.infer<typeof updateProfileRequestSchema>;

export const memberDirectoryEntrySchema = z.object({
  id: z.string().min(1),
  email: z.email(),
  displayName: z.string().min(1),
  systemRole: systemRoleSchema,
});
export type MemberDirectoryEntry = z.infer<typeof memberDirectoryEntrySchema>;

export const memberDirectoryListQuerySchema = paginationQuerySchema.extend({
  systemRole: systemRoleSchema.optional(),
});
export type MemberDirectoryListQuery = z.infer<typeof memberDirectoryListQuerySchema>;

export const memberProjectSummarySchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  name: z.string().min(1),
  title: z.string().nullable(),
  role: projectRoleSchema,
  isPic: z.boolean(),
  qaPosition: projectQaPositionSchema.nullable(),
});
export type MemberProjectSummary = z.infer<typeof memberProjectSummarySchema>;

export const memberDirectoryDetailSchema = memberDirectoryEntrySchema.extend({
  status: userStatusSchema,
  projects: z.array(memberProjectSummarySchema),
});
export type MemberDirectoryDetail = z.infer<typeof memberDirectoryDetailSchema>;

export const accessRequestStatusSchema = z.enum(['pending', 'approved', 'rejected']);
export type AccessRequestStatus = z.infer<typeof accessRequestStatusSchema>;

export const accessRequestSchema = z.object({
  id: z.string().min(1),
  email: z.email(),
  displayName: z.string().min(1),
  status: accessRequestStatusSchema,
  requestCount: z.number().int().min(1),
  decidedBy: z
    .object({
      id: z.string().min(1),
      email: z.email(),
      displayName: z.string().min(1),
    })
    .nullable(),
  decidedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type AccessRequestDto = z.infer<typeof accessRequestSchema>;

export const accessRequestListQuerySchema = paginationQuerySchema.extend({
  status: accessRequestStatusSchema.optional(),
});
export type AccessRequestListQuery = z.infer<typeof accessRequestListQuerySchema>;

export const approveAccessRequestRequestSchema = z
  .object({
    systemRole: systemRoleSchema.optional(),
  })
  .strict();
export type ApproveAccessRequestRequest = z.infer<typeof approveAccessRequestRequestSchema>;

export const rejectAccessRequestRequestSchema = z
  .object({
    reason: z.string().trim().max(200).nullable().optional(),
  })
  .strict();
export type RejectAccessRequestRequest = z.infer<typeof rejectAccessRequestRequestSchema>;
