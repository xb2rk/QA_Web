import { z } from 'zod';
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
