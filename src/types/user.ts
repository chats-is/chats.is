import { z } from 'zod';

import { paginationSchema } from './pagination';

/**
 * What the user server functions accept. The profile edit comes from the user
 * themselves; the rest act on one user as an admin.
 */
export const profileUpdateSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  // A picture the user uploaded here. Format is checked here; ownership of the
  // active storage origin is enforced on the server in `updateProfile`.
  image: z
    .url({
      protocol: /^https$/,
      error: 'Upload a picture to use as your avatar'
    })
    .optional()
});

/** The console's user table: narrowed by name or email, then cut to one page. */
export const userSearchSchema = z.object({
  search: z.string().optional(),
  ...paginationSchema.shape
});

export const userIdSchema = z.object({ id: z.string() });

export const userRoleSchema = z.object({
  id: z.string(),
  role: z.enum(['user', 'admin'])
});
