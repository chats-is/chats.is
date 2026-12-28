import { z } from 'zod';

import { EFFORTS } from '@/lib/constant';

import { paginationSchema } from './pagination';
import { type ProviderType } from './provider';

/**
 * What a model is for — 'audio' covers both TTS and STT models, and
 * `supportsTranscription` distinguishes the direction.
 *
 * A schema rather than a bare union so the console form and the server
 * validate against the same list.
 */
export const modelCapabilitySchema = z.enum([
  'chat',
  'image',
  'video',
  'audio'
]);
export type ModelCapability = z.infer<typeof modelCapabilitySchema>;

// UI options for different model types
export type ModelUIOptions = {
  size?: string;
  sizes?: string[];
  aspectRatio?: string;
  aspectRatios?: string[];
  /** `'auto'` here means the same as it does for the others: send nothing. */
  duration?: number | 'auto';
  durations?: Array<number | 'auto'>;
  resolution?: string;
  resolutions?: string[];
  voice?: string;
  voices?: string[];
  /**
   * How hard the model should think. The values are the AI SDK's own — it
   * hands them to whichever provider is behind the model, so nothing here
   * translates them into one vendor's spelling.
   */
  effort?: ReasoningEffort;
  efforts?: ReasoningEffort[];
};

/**
 * What the AI SDK will take for `reasoning`, and hand to whichever provider
 * is behind the model. `'provider-default'` is its way of saying "you decide",
 * which is where an effort nobody pinned ends up.
 */
export type SentEffort =
  | 'provider-default'
  | 'none'
  | 'minimal'
  | 'low'
  | 'medium'
  | 'high'
  | 'xhigh'
  | 'max';

/**
 * What an admin lists and a user picks from. No `'auto'` among them: the
 * chat's menu puts Auto ahead of them itself, as it does for every option,
 * and Auto is no level — it falls to the model's default, and to the
 * provider's own, `'provider-default'`, without one.
 */
export type ReasoningEffort = Exclude<SentEffort, 'provider-default'>;

// API parameters for model configuration
export type ModelAPIParams = {
  temperature?: number;
  topP?: number;
  topK?: number;
  maxOutputTokens?: number;
  /** The most the model is sent. Not a provider parameter: when a chat has
   *  outgrown it, the oldest messages are left out (see `fitToContext`).
   *  Unset, a chat is always sent whole. */
  maxInputTokens?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
};

// Provider information from database
export type ModelProvider = {
  id: string;
  name: string;
  type: ProviderType;
  image?: string | null;
  isEnabled: boolean;
};

/**
 * How a model stands, as the console's selectors report it.
 *
 * Two switches stop a model answering and they are at different levels, so an
 * admin has to be told which one to go and find: the model's own, or the ones
 * on its providers. A model has several providers, each enabled for it or not,
 * each belonging to a provider that is itself enabled or not — the last state
 * is every one of those being off, whichever of the two switches did it.
 */
export type ModelStatus = 'available' | 'disabled' | 'no-enabled-provider';

/**
 * A single model↔provider binding (row in `model_providers`). A model can have
 * several of these; the app tries them ordered by `priority` (ascending) and
 * fails over to the next enabled one on a retryable error.
 */
export type ModelProviderBinding = {
  id: string;
  modelId: string;
  providerId: string;
  /** The id this provider knows the model by, when not the model's own. */
  providerModelId?: string | null;
  priority: number;
  isEnabled: boolean;
  provider?: ModelProvider | null;
};

/**
 * Model type aligned with database schema
 * This is the unified model type used across the application
 */
export type Model = {
  // Database fields
  id: string;
  name: string;
  modelId: string;
  capability: ModelCapability;
  image?: string | null;
  aliases?: string[] | null;
  supportsVision?: boolean | null;
  supportsReasoning?: boolean | null;
  /** Chat models: the provider offers a web search tool for it. */
  supportsWebSearch?: boolean | null;
  /** Image models: supports image editing (input images). */
  supportsImageEdit?: boolean | null;
  supportsImageToVideo?: boolean | null;
  supportsVideoEdit?: boolean | null;
  /** Audio models: STT (speech→text); unset means TTS. */
  supportsTranscription?: boolean | null;
  isEnabled: boolean;
  uiOptions?: ModelUIOptions | null;
  apiParams?: ModelAPIParams | null;
  /** Inline system prompt for chat models (replaces the old prompt-record FK). */
  systemPrompt?: string | null;
  displayOrder: number;
  /** Provider bindings ordered by priority (ascending). The first is the one
   *  a call reaches for; the rest are what it falls over to. */
  providers?: ModelProviderBinding[] | null;
};

/**
 * A model as the chat app holds it: stripped of operator settings
 * (`systemPrompt`, `apiParams`) and backend provider channel bindings.
 *
 * Only what the chat UI needs crosses the wire: the model's own fields, its
 * resolved icon (`image`), and the usable provider types in priority order
 * (`providerTypes`, deduplicated) — never backend channel IDs, custom names,
 * priorities, or disabled bindings.
 */
export type ClientModel = Omit<
  Model,
  'systemPrompt' | 'apiParams' | 'providers'
> & {
  providerTypes: ProviderType[];
};

// ============================================================================
// What the model server functions accept
// ============================================================================

const providerBindingSchema = z.object({
  providerId: z.string().min(1),
  providerModelId: z.string().trim().max(255).nullable().optional(),
  priority: z.number().int().optional(),
  isEnabled: z.boolean().optional()
});

const modelUIOptionsSchema = z
  .object({
    size: z.string().optional(),
    sizes: z.array(z.string()).optional(),
    aspectRatio: z.string().optional(),
    aspectRatios: z.array(z.string()).optional(),
    duration: z.number().optional(),
    durations: z.array(z.number()).optional(),
    resolution: z.string().optional(),
    resolutions: z.array(z.string()).optional(),
    voice: z.string().optional(),
    voices: z.array(z.string()).optional(),
    // Effort is the one option every provider spells the same way, so
    // unlike its neighbours it can be checked against the list itself.
    effort: z.enum(EFFORTS).optional(),
    efforts: z.array(z.enum(EFFORTS)).optional()
  })
  .strict();

const modelAPIParamsSchema = z
  .object({
    temperature: z.number().optional(),
    topP: z.number().optional(),
    topK: z.number().optional(),
    maxOutputTokens: z.number().optional(),
    maxInputTokens: z.number().int().positive().optional(),
    frequencyPenalty: z.number().optional(),
    presencePenalty: z.number().optional()
  })
  .strict();

/** The console's model table: narrowed, then cut to one page. */
export const modelListSchema = z.object({
  capability: modelCapabilitySchema.optional(),
  /** Only the models with a price, or only those without one. */
  priced: z.enum(['priced', 'unpriced']).optional(),
  /** Matches a model's name, its model id, or the name of a provider it is
   *  bound to. */
  q: z.string().optional(),
  /** Only the models bound to this provider. */
  providerId: z.string().optional(),
  ...paginationSchema.shape
});

export const modelCreateSchema = z.object({
  name: z.string().min(1).max(100),
  modelId: z.string().min(1).max(255),
  providers: z.array(providerBindingSchema).optional(),
  capability: modelCapabilitySchema,
  image: z.string().optional(),
  aliases: z.array(z.string()).optional(),
  supportsVision: z.boolean().default(false),
  supportsReasoning: z.boolean().default(false),
  supportsWebSearch: z.boolean().default(false),
  supportsImageEdit: z.boolean().default(false),
  supportsImageToVideo: z.boolean().default(false),
  supportsVideoEdit: z.boolean().default(false),
  supportsTranscription: z.boolean().default(false),
  isEnabled: z.boolean().default(true),
  uiOptions: modelUIOptionsSchema.optional(),
  apiParams: modelAPIParamsSchema.optional(),
  systemPrompt: z.string().nullable().optional(),
  displayOrder: z.number().int().default(0)
});

export const modelUpdateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(100).optional(),
  modelId: z.string().min(1).max(255).optional(),
  providers: z.array(providerBindingSchema).optional(),
  capability: modelCapabilitySchema.optional(),
  image: z.string().optional(),
  aliases: z.array(z.string()).optional(),
  supportsVision: z.boolean().optional(),
  supportsReasoning: z.boolean().optional(),
  supportsWebSearch: z.boolean().optional(),
  supportsImageEdit: z.boolean().optional(),
  supportsImageToVideo: z.boolean().optional(),
  supportsVideoEdit: z.boolean().optional(),
  supportsTranscription: z.boolean().optional(),
  isEnabled: z.boolean().optional(),
  uiOptions: modelUIOptionsSchema.nullable().optional(),
  apiParams: modelAPIParamsSchema.nullable().optional(),
  systemPrompt: z.string().nullable().optional(),
  displayOrder: z.number().int().optional()
});

export const modelIdSchema = z.object({ id: z.string().min(1) });
export const modelToggleSchema = z.object({
  id: z.string().min(1),
  isEnabled: z.boolean()
});

/** Which of a provider's models to bring into this install. */
export const modelSyncSchema = z.object({
  providerId: z.string().min(1),
  items: z
    .array(
      z.object({
        modelId: z.string().min(1).max(255),
        capability: modelCapabilitySchema
      })
    )
    .min(1)
});
