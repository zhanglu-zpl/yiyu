import { z } from 'zod';
import { WORKFLOW_LIMITS } from './workflow-options';

export const userSettingsSchema = z.object({
  mode: z.enum(['theme', 'custom']),
  series: z.string().trim().min(1).max(80),
  targetAge: z.string().trim().min(1).max(30),
  imageStyle: z.string().trim().min(1).max(50),
  generateCount: z.coerce.number().int().min(1).max(WORKFLOW_LIMITS.maxCount),
  includeImage: z.boolean(),
  mainObject: z.string().trim().max(WORKFLOW_LIMITS.objectMaxLength),
  character: z.string().trim().max(WORKFLOW_LIMITS.characterMaxLength),
  topic: z.string().trim().max(WORKFLOW_LIMITS.topicMaxLength),
});

export type UserSettings = z.infer<typeof userSettingsSchema>;

