import { z } from 'zod';
import { WORKFLOW_LIMITS } from './workflow-options';

export const workflowRequestSchema = z
  .object({
    mode: z.enum(['theme', 'custom']).default('theme'),
    series: z.string().trim().optional(),
    topic: z.string().trim().max(WORKFLOW_LIMITS.topicMaxLength).default(''),
    mainObject: z.string().trim().max(WORKFLOW_LIMITS.objectMaxLength).default(''),
    character: z.string().trim().max(WORKFLOW_LIMITS.characterMaxLength).default(''),
    targetAge: z.string().trim().min(1).default('3-6岁'),
    imageStyle: z.string().trim().min(1).default('children_watercolor'),
    count: z.coerce.number().int().min(1).max(WORKFLOW_LIMITS.maxCount).default(1),
    includeImage: z.boolean().default(true),
  })
  .superRefine((value, ctx) => {
    if (value.mode === 'theme' && !value.series) {
      ctx.addIssue({
        code: 'custom',
        path: ['series'],
        message: '请选择主题系列',
      });
    }

    if (value.mode === 'custom' && !value.mainObject && !value.character) {
      ctx.addIssue({
        code: 'custom',
        path: ['mainObject'],
        message: '自定义模式下，主物品和主角色至少填写一个',
      });
    }
  });
