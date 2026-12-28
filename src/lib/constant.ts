import {
  CalendarCheck,
  ChartColumn,
  ChartLine,
  CircleDollarSign,
  Cpu,
  CreditCard,
  FileText,
  Gauge,
  LayoutGrid,
  LibraryBig,
  Logs,
  MessageSquare,
  Package,
  Percent,
  Plug,
  Settings,
  SquareSparkles,
  Tickets,
  Users
} from 'lucide-react';

import {
  type ChatMediaToolName,
  type MediaToolsOptions
} from '@/types/chat-tools';
import { type ModelCapability, type ModelStatus } from '@/types/model';
import {
  type BillingInterval,
  type PaymentKind,
  type PaymentProcessorId,
  type PaymentStatus,
  type RefundRequestStatus,
  type SubscriptionReason,
  type SubscriptionStatus
} from '@/types/payment';
import { type PricingKind, type PricingMode } from '@/types/pricing';
import { type ProviderType } from '@/types/provider';
import { type MediaOptionKey } from '@/lib/media-settings';

/**
 * What this installation calls itself before an admin says otherwise.
 *
 * Read from here by both the settings query and the title builder — they used
 * to keep a copy each, with a comment on one asking that they be kept in
 * step, which is the kind of promise a rename breaks quietly.
 */
export const DEFAULT_APP_NAME = 'Chats.is';
export const DEFAULT_APP_SUBTITLE = 'Your AI Assistant';
export const DEFAULT_APP_DESCRIPTION =
  'Chats.is is an AI assistant that answers questions, writes, makes images and video, and turns ideas into code you can run.';

/**
 * The site's own pages, each written by the operator in the console (setting
 * `pages.<page>`) and shown to anyone at `/<page>`.
 */
export const SITE_PAGES = ['about', 'terms', 'privacy'] as const;

/**
 * Provider types: label and canonical icon, used by both the console and the
 * chat menus so backend channel details never cross to the user side.
 */
export const PROVIDER_TYPES = [
  { value: 'openai', label: 'OpenAI', icon: 'OpenAI' },
  { value: 'azure', label: 'Azure OpenAI', icon: 'Azure' },
  { value: 'google', label: 'Google AI', icon: 'Google' },
  { value: 'vertex', label: 'Google Vertex AI', icon: 'VertexAI' },
  { value: 'anthropic', label: 'Anthropic', icon: 'Anthropic' },
  { value: 'bedrock', label: 'AWS Bedrock', icon: 'Bedrock' },
  { value: 'xai', label: 'xAI', icon: 'XAI' },
  { value: 'deepseek', label: 'DeepSeek', icon: 'DeepSeek' }
] as const;

/** What the console's usage figures are broken down by. */
export const USAGE_GROUPINGS = [
  { id: 'model', label: 'Model' },
  { id: 'provider', label: 'Provider' },
  { id: 'capability', label: 'Capability' }
] as const;

/**
 * Model and prompt capabilities
 */
export const CAPABILITIES = [
  { value: 'chat', label: 'Chat' },
  { value: 'image', label: 'Image' },
  { value: 'video', label: 'Video' },
  { value: 'audio', label: 'Audio' }
] satisfies Array<{ value: ModelCapability; label: string }>;

/**
 * Image size labels mapping
 */
export const IMAGE_SIZE_LABELS: Record<string, string> = {
  auto: 'Auto',
  '256x256': 'Small Square (256x256)',
  '512x512': 'Medium Square (512x512)',
  '1024x1024': 'Large Square (1024x1024)',
  '512': '512px',
  '1K': '1K',
  '2K': '2K',
  '4K': '4K',
  '1536x1024': 'Landscape (1536x1024)',
  '1024x1536': 'Portrait (1024x1536)',
  '1792x1024': 'Landscape (1792x1024)',
  '1024x1792': 'Portrait (1024x1792)',
  '1280x720': 'Landscape (1280x720)',
  '720x1280': 'Portrait (720x1280)'
};

/**
 * Aspect ratio labels mapping
 */
export const ASPECT_RATIO_LABELS: Record<string, string> = {
  auto: 'Auto',
  '1:1': 'Square (1:1)',
  '1:4': 'Ultra Portrait (1:4)',
  '1:8': 'Ultra Portrait (1:8)',
  '2:3': 'Portrait (2:3)',
  '3:2': 'Landscape (3:2)',
  '3:4': 'Portrait (3:4)',
  '4:1': 'Ultra Landscape (4:1)',
  '4:3': 'Landscape (4:3)',
  '4:5': 'Portrait (4:5)',
  '5:4': 'Landscape (5:4)',
  '8:1': 'Ultra Landscape (8:1)',
  '9:16': 'Portrait (9:16)',
  '16:9': 'Landscape (16:9)',
  '21:9': 'Ultrawide (21:9)'
};

/**
 * Reasoning effort labels mapping
 */
export const REASONING_EFFORT_LABELS: Record<string, string> = {
  none: 'None',
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra High',
  max: 'Max'
};

/**
 * Video resolution labels mapping
 */
export const VIDEO_RESOLUTION_LABELS: Record<string, string> = {
  auto: 'Auto',
  '480p': '480p (SD)',
  '720p': '720p (HD)',
  '1080p': '1080p (Full HD)',
  '4k': '4K (Ultra HD)'
};

/**
 * What each media tool is for, said once — on the tool itself, as its
 * description, where the model reads it beside the parameters. The system
 * prompt no longer repeats it: two copies of the same guidance drifted apart.
 * The values a model offers (sizes, voices, durations) are appended per
 * model where the tool is registered.
 */
export const MEDIA_TOOL_GUIDANCE: Record<ChatMediaToolName, string> = {
  generate_image:
    'Create a new image from a text description. Use when the user asks for a picture, illustration, photo, logo, or any visual.',
  edit_image:
    'Modify an existing image from this conversation (a user upload or a previously generated image), or combine several into one. Pass their URLs as `imageUrls` — the one to change first — and describe the change in `prompt`.',
  remove_background:
    "Remove the background from an image in this conversation (a user upload or a previously generated image), leaving the subject on a transparent background — use this, not edit_image, when the user asks to remove or cut out the background or for a transparent image. Pass that image's URL as `imageUrl` and what to keep as `subject`.",
  generate_video:
    'Create a video from a text description, or animate an image from this conversation by passing its URL as `imageUrl` — with `lastImageUrl` as well, from that first frame to this last one. Or pass images as `referenceImageUrls` — people, objects, a style — for a new video that draws on them rather than starting from one; references do not combine with frames.',
  edit_video:
    "Modify an existing video from this conversation (a user upload or a previously generated one) — use this whenever the user asks to change a video that already exists, never generate_video. Pass that video's URL as `videoUrl` and describe the change in `prompt`. Length, aspect ratio and resolution are inherited from the source.",
  text_to_speech:
    'Convert text to spoken audio (e.g. "read this aloud", "say this"). Pass the exact final text to speak — write it out first if it needs composing.',
  transcribe_audio:
    "Transcribe an audio file from this conversation to text (speech-to-text). Pass that audio's URL as `audioUrl`. Use when the user asks what an audio says or to transcribe it; translating or summarising the transcript is then yours to do."
};

/**
 * What a React artifact's preview can import besides React, each as the
 * model writes it, with what it is for. The one list the import check, the
 * model's prompt and the frame's loaders all follow — the frame refuses to
 * build without a loader for every one.
 */
export const PREVIEW_PACKAGES = [
  { name: 'lucide-react', use: 'icons' },
  { name: 'recharts', use: 'charts' },
  { name: 'framer-motion', use: 'animation' },
  { name: 'clsx', use: 'class names' },
  { name: 'class-variance-authority', use: 'component variants' },
  { name: 'lodash', use: 'utilities' },
  { name: 'd3', use: 'data visualisation' },
  { name: 'chart.js/auto', use: 'Chart.js charts' },
  { name: 'plotly.js-dist-min', use: 'Plotly charts' },
  { name: 'three', use: '3D' },
  { name: 'mathjs', use: 'math' },
  { name: 'papaparse', use: 'CSV parsing' },
  { name: 'xlsx', use: 'spreadsheets (SheetJS)' },
  { name: '@/components/ui/avatar', use: 'shadcn/ui' },
  { name: '@/components/ui/badge', use: 'shadcn/ui' },
  { name: '@/components/ui/button', use: 'shadcn/ui' },
  { name: '@/components/ui/card', use: 'shadcn/ui' },
  { name: '@/components/ui/checkbox', use: 'shadcn/ui' },
  { name: '@/components/ui/dialog', use: 'shadcn/ui' },
  { name: '@/components/ui/input', use: 'shadcn/ui' },
  { name: '@/components/ui/label', use: 'shadcn/ui' },
  { name: '@/components/ui/progress', use: 'shadcn/ui' },
  { name: '@/components/ui/select', use: 'shadcn/ui' },
  { name: '@/components/ui/separator', use: 'shadcn/ui' },
  { name: '@/components/ui/skeleton', use: 'shadcn/ui' },
  { name: '@/components/ui/switch', use: 'shadcn/ui' },
  { name: '@/components/ui/table', use: 'shadcn/ui' },
  { name: '@/components/ui/tabs', use: 'shadcn/ui' },
  { name: '@/components/ui/textarea', use: 'shadcn/ui' }
] as const;

const PREVIEW_SHADCN_PREFIX = '@/components/ui/';

/**
 * The one host an HTML artifact may load scripts, stylesheets and fonts from,
 * as Claude's may. Its preview lets this through and nothing else.
 */
export const HTML_PREVIEW_CDN = 'https://cdnjs.cloudflare.com';

const PREVIEW_LIBRARY_LIST = PREVIEW_PACKAGES.filter(
  pkg => !pkg.name.startsWith(PREVIEW_SHADCN_PREFIX)
)
  .map(pkg => `${pkg.name} (${pkg.use})`)
  .join(', ');

const PREVIEW_SHADCN_LIST = PREVIEW_PACKAGES.filter(pkg =>
  pkg.name.startsWith(PREVIEW_SHADCN_PREFIX)
)
  .map(pkg => pkg.name.slice(PREVIEW_SHADCN_PREFIX.length))
  .join(', ');

export const ARTIFACT_SYSTEM_PROMPT = [
  'Use the create_artifact tool for substantial, self-contained, reusable content: code files, runnable React UIs, full documents, or data tables. Do NOT use it for a short snippet that illustrates an explanation, a brief answer, or a conversational reply — keep those inline in the chat.',
  '',
  'When the user asks for something built from code or data — a chart or graph, a diagram or flowchart, a page, a game, a calculator, a counter — make it with create_artifact, however small, as an artifact Preview can show: React with the packages listed below, an HTML page, SVG or Mermaid. Never paste its code into your reply instead, and use a language Preview cannot run (Python, R, …) only when they ask for it.',
  '',
  'A picture of something — a photo, an illustration, a drawing of a cat, a logo — is an image, not an artifact: when the generate_image tool is offered, make it with that.',
  '',
  'Always set a concise, descriptive `title` (2–6 words) — it labels the artifact in the canvas and the artifact switcher.',
  '',
  'Choose `type`:',
  '- code: source code. Set `language` (e.g. tsx, ts, python, sql).',
  '- markdown / html / text: rendered or plain documents.',
  '- json: structured data; an array of row objects (or arrays) renders as a table.',
  '',
  'Always put the COMPLETE content in `content`. Never truncate or use placeholders like "// rest unchanged".',
  '',
  'To change an artifact that is already in this chat — a fix, a tweak, an addition — call update_artifact and replace only the part that changes: `oldStr` must be copied exactly from the version being changed and appear in it exactly once, and `newStr` replaces it. Every change makes a new version of the artifact, with a new id, which the call returns; the id you name is the version the change starts from. Call it once per separate change. Use create_artifact again only for something new, or when most of an artifact is being rewritten.',
  '',
  'An artifact changes only when you call update_artifact or create_artifact. Never say you have fixed, changed or updated one without making that call in the same reply.',
  '',
  'The user sees an artifact beside the chat as soon as it is made or changed. Never repeat its content in your reply as well — no copy of its code, diagram source or text, in a code block or otherwise. Say in a sentence or two what it is, or what changed.',
  '',
  'When you talk to the user, never mention the tools, ids or the word "artifact" — the user sees none of them. Call it by its title, or by what it is: the page, the chart, the component, the document.',
  '',
  'Live Preview is available for html, markdown, SVG (type code, language svg), and React/TS code. To make React/TS code previewable, follow this contract exactly:',
  '- Use type "code" with `language` one of react/tsx/jsx/typescript/javascript.',
  '- The entry/root file MUST `export default` the root React component — that default export is what Preview renders.',
  '- Every code artifact must set an exact relative `fileName`; name the entry file index.tsx.',
  '- Any file containing JSX must use a .tsx or .jsx fileName.',
  '- Keep it to ONE self-contained file: put every component/helper in this single artifact and do not import sibling files (other artifacts are not in scope).',
  `- Allowed package imports, written exactly so: react, react-dom, react-dom/client, ${PREVIEW_LIBRARY_LIST}. No Next.js APIs, server code, env vars, remote assets, or any other npm package.`,
  `- shadcn/ui components, from ${PREVIEW_SHADCN_PREFIX}<name>: ${PREVIEW_SHADCN_LIST} — e.g. import { Button } from '${PREVIEW_SHADCN_PREFIX}button'.`,
  '- Styling: Tailwind utility classes work (a Tailwind v4 runtime is bundled into the preview), and inline styles or a <style> tag also work. CSS-file imports do NOT apply at runtime.',
  '- React/TS artifacts are compiled when you create or update them. If the tool returns a compile error, nothing was saved: fix the errors it lists and call the tool again.',
  '',
  `HTML artifacts (type "html") must be a single self-contained document; inline <style>/<script> are fine. A library's script or stylesheet can be loaded only from ${HTML_PREVIEW_CDN} (e.g. ${HTML_PREVIEW_CDN}/ajax/libs/d3/7.9.0/d3.min.js); any other host — another CDN, fetch, external images or fonts — is blocked. Preview runs sandboxed with no access to the host page.`,
  '',
  'Diagrams: Mermaid renders in Preview — type "code", language "mermaid", with only the diagram source as `content` (no ``` fence).'
].join('\n');

/** Every processor a plan can be sold through, as the console offers them. */
export const PAYMENT_PROCESSORS: ReadonlyArray<{
  id: PaymentProcessorId;
  label: string;
  /** What the processor calls the ID a plan is sold by. */
  priceIdLabel: string;
  priceIdPlaceholder: string;
  /** Whether a subscription can be upgraded in place, the plan changing
   *  only once the difference is paid. Lemon Squeezy changes the plan
   *  whether or not that charge goes through, so it cannot. */
  upgrades: boolean;
  /** Whether it says what fee it kept on a payment, which a refund on
   *  `auto` goes by. Lemon Squeezy does not. */
  reportsFee: boolean;
}> = [
  {
    id: 'stripe',
    label: 'Stripe',
    priceIdLabel: 'Price ID',
    priceIdPlaceholder: 'price_...',
    upgrades: true,
    reportsFee: true
  },
  {
    id: 'paddle',
    label: 'Paddle',
    priceIdLabel: 'Price ID',
    priceIdPlaceholder: 'pri_...',
    upgrades: true,
    reportsFee: true
  },
  {
    id: 'lemonsqueezy',
    label: 'Lemon Squeezy',
    priceIdLabel: 'Variant ID',
    priceIdPlaceholder: '123456',
    upgrades: false,
    reportsFee: false
  }
];

/** Every interval a plan can be billed at, shortest first, as the pages
 *  offer them. `days` is about how long one is, to compare prices by. */
export const BILLING_INTERVALS: ReadonlyArray<{
  value: BillingInterval;
  label: string;
  /** "monthly", as in "billed monthly". */
  adverb: string;
  days: number;
}> = [
  { value: 'day', label: 'Daily', adverb: 'daily', days: 1 },
  { value: 'week', label: 'Weekly', adverb: 'weekly', days: 7 },
  { value: 'month', label: 'Monthly', adverb: 'monthly', days: 365.25 / 12 },
  { value: 'year', label: 'Yearly', adverb: 'yearly', days: 365.25 }
];

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  active: 'Active',
  canceled: 'Canceled',
  ended: 'Ended'
};

/** The statuses of a subscription in effect: it gives its user its plan. */
export const LIVE_STATUSES: ReadonlyArray<SubscriptionStatus> = [
  'active',
  'canceled'
];

export const SUBSCRIPTION_REASON_LABELS: Record<SubscriptionReason, string> = {
  canceled_by_customer: 'Canceled by customer',
  canceled_by_admin: 'Canceled by admin',
  refunded: 'Refunded',
  payment_failed: 'Payment failed',
  payment_disputed: 'Payment disputed',
  duplicate: 'Duplicate subscription',
  canceled_in_processor: 'Canceled in payment processor',
  paused_in_processor: 'Paused in payment processor'
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  paid: 'Paid',
  failed: 'Failed',
  refund_pending: 'Refund pending',
  refunded: 'Refunded',
  disputed: 'Disputed'
};

export const PAYMENT_KIND_LABELS: Record<PaymentKind, string> = {
  initial: 'Initial',
  renewal: 'Renewal',
  upgrade: 'Upgrade'
};

export const REFUND_REQUEST_STATUS_LABELS: Record<RefundRequestStatus, string> =
  {
    pending_approval: 'Pending approval',
    approved: 'Approved',
    rejected: 'Rejected'
  };

/** A payment money can still go back from. */
export const REFUNDABLE_STATUSES: ReadonlyArray<PaymentStatus> = ['paid'];

/**
 * What a refund keeps back of a payment (setting `refunds.fee`): `auto`, the
 * fee the processor kept on it — nothing where the processor does not say
 * its fee — or a percentage of what was paid.
 */
const REFUND_FEE_PERCENTS = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 25, 30
] as const;

export const REFUND_FEE_DEFAULT = 'auto';

export const REFUND_FEE_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
}> = [
  { value: 'auto', label: 'Auto' },
  ...REFUND_FEE_PERCENTS.map(p => ({ value: String(p), label: `${p}%` }))
];

/** How many days after a payment a user may request a refund of it
 *  (`refunds.days`): from 1 to 15, 7 when unset. */
const REFUND_DAYS_MAX = 15;

export const REFUND_DAYS_DEFAULT = 7;

export const REFUND_DAYS_CHOICES = Array.from(
  { length: REFUND_DAYS_MAX },
  (_, i) => String(i + 1)
);

/**
 * How many refund requests a user can make on one subscription (setting
 * `refunds.maxRequests`), whatever was decided on them. Unset is no limit.
 * Once used up — the last one rejected — no more can be made.
 */
export const REFUND_REQUESTS_CHOICES = ['1', '2', '3', '4', '5', '6', '7'];

/**
 * How many days past its period end a subscription goes on when its renewal's
 * payment has failed (setting `subscriptions.graceDays`): from 0 to 7, 1
 * when unset. The processor retries the payment meanwhile; still unpaid
 * past these days, the subscription ends — however long the
 * processor would have gone on retrying.
 */
const GRACE_DAYS_MAX = 7;

export const GRACE_DAYS_DEFAULT = 1;

export const GRACE_DAYS_CHOICES = Array.from(
  { length: GRACE_DAYS_MAX + 1 },
  (_, i) => String(i)
);

/**
 * The providers whose image API can leave a background transparent: OpenAI's
 * and Azure's by an option, Bedrock's by a background-removal task of its
 * own. The others take no such option: asked anyway, xAI's paints a
 * checkerboard where the background was, on a JPEG that has no transparency
 * at all.
 */
export const TRANSPARENT_BACKGROUND_PROVIDERS: readonly ProviderType[] = [
  'openai',
  'azure',
  'bedrock'
];

export const MEDIA_TOOL_NAMES = [
  'generate_image',
  'edit_image',
  'remove_background',
  'generate_video',
  'edit_video',
  'text_to_speech'
] as const;

/**
 * Message parts that hold media: a file, or what a media tool made. The
 * Library reads by it and the index on `message` is built on it, so a tool
 * added above changes the index too, and the next migration rebuilds it.
 */
export const MEDIA_PARTS_JSONPATH = `$[*] ? (@.type == "file" || @.type like_regex "^tool-(${MEDIA_TOOL_NAMES.join('|')})$")`;

/** One page size for the whole console, tables and logs alike. */
export const DEFAULT_PAGE_SIZE = 10;

/**
 * The names the providers give their own web search tool. Shared by the
 * server, which registers them, and the usage count, which looks for them in
 * a finished step.
 */
export const PROVIDER_WEB_SEARCH_TOOL_NAMES: string[] = [
  'web_search',
  'google_search'
];

/**
 * The name the SDK gives a search Gemini reports running, with the queries it
 * ran — reported only beside function tools, through Google's own API. Read
 * by the usage count, and by the page to show the search.
 */
export const GEMINI_WEB_SEARCH_TOOL_NAME = 'server:GOOGLE_SEARCH_WEB';

/**
 * 'auto' is a regular option value that admins put in a model's `uiOptions`
 * (e.g. `"aspectRatios": ["auto", "16:9"]`, default `"aspectRatio": "auto"`).
 * It flows through selection like any other value; only at the provider call
 * boundary does it resolve to "omit the parameter" via `resolveAutoOption`.
 */
export const AUTO_OPTION = 'auto';

/** An audio model priced per token: the words and the audio, read and
 *  written. */
const AUDIO_TOKENS: PricingMode = {
  value: 'tokens',
  label: 'Per token',
  rates: ['input', 'output', 'audioInput', 'audioOutput']
};

/**
 * The ways each kind of model is priced, and the rates each reads — all the
 * rates a model of that kind carries. A model is priced one way: the console
 * saves the rates of the way chosen alone, and a price sync that names another
 * way clears them. A chat model has the one way, its rates added together.
 * The first is the way a model with no price yet starts on, but a video's,
 * which is per second.
 */
export const PRICING_MODES: Record<PricingKind, PricingMode[]> = {
  chat: [
    {
      value: 'tokens',
      label: 'Per token',
      rates: [
        'input',
        'output',
        'reasoning',
        'cacheRead',
        'cacheWrite',
        'webSearch',
        'xPost',
        'xProfile'
      ]
    }
  ],
  image: [
    { value: 'image', label: 'Per image', rates: ['image'] },
    {
      value: 'resolution',
      label: 'Per resolution / image',
      rates: [],
      byResolution: true
    },
    {
      value: 'tokens',
      label: 'Per token',
      rates: ['input', 'output', 'imageInput', 'imageOutput']
    }
  ],
  video: [
    { value: 'video', label: 'Per video', rates: ['video'] },
    { value: 'seconds', label: 'Per second', rates: ['videoSeconds'] },
    {
      value: 'resolution',
      label: 'Per resolution / second',
      rates: [],
      byResolution: true
    },
    {
      value: 'tokens',
      label: 'Per token',
      rates: ['input', 'output', 'videoTokens']
    }
  ],
  speech: [
    {
      value: 'characters',
      label: 'Per 1M characters',
      rates: ['audioCharacters']
    },
    AUDIO_TOKENS
  ],
  transcription: [
    { value: 'minute', label: 'Per minute', rates: ['audioMinute'] },
    AUDIO_TOKENS
  ]
};

/**
 * The colour palettes a user may draw the app in, the first the default.
 * Their colours are in styles.css, under `data-palette`.
 */
export const PALETTES = [
  { value: 'sky', label: 'Default' },
  { value: 'graphite', label: 'Graphite' },
  { value: 'paper', label: 'Paper' }
] as const;

export const CONTENT_TYPES = [
  { type: 'chat', label: 'New Chat', icon: MessageSquare, path: '/' },
  { type: 'library', label: 'Library', icon: LibraryBig, path: '/library' },
  { type: 'prompts', label: 'Prompts', icon: SquareSparkles, path: '/prompts' }
] as const;

/**
 * How hard a model may be asked to think. The AI SDK takes these as-is for
 * every provider behind it, so unlike the media fields there is nothing
 * per-provider to say. `'provider-default'` is not here: it is what an
 * unset effort resolves to, never something an admin lists.
 */
export const EFFORTS = [
  'none',
  'minimal',
  'low',
  'medium',
  'high',
  'xhigh',
  'max'
] as const;

/**
 * The console's colours for money, the same in the cards, the tables and
 * the charts: money coming in, money going out, and what is left — green
 * while it is a profit, red once it is a loss. What users spent is plain.
 */
export const AMOUNT_COLORS = {
  revenue: { bar: '#3b82f6', text: 'text-blue-600 dark:text-blue-400' },
  cost: { bar: '#f59e0b', text: 'text-amber-600 dark:text-amber-400' },
  profit: 'text-emerald-600 dark:text-emerald-400',
  loss: 'text-destructive'
} as const;

/** The console's menu, its pages in groups under a heading each. */
export const CONSOLE_NAVIGATION = [
  {
    title: 'Overview',
    items: [
      {
        title: 'Overview',
        url: '/console',
        icon: LayoutGrid
      },
      {
        title: 'Revenue',
        url: '/console/revenue',
        icon: ChartLine
      },
      {
        title: 'Usage',
        url: '/console/usage',
        icon: ChartColumn
      },
      {
        title: 'Logs',
        url: '/console/logs',
        icon: Logs
      }
    ]
  },
  {
    title: 'Services',
    items: [
      {
        title: 'Providers',
        url: '/console/providers',
        icon: Plug
      },
      {
        title: 'Models',
        url: '/console/models',
        icon: Cpu
      },
      {
        title: 'Pricing',
        url: '/console/pricing',
        icon: CircleDollarSign
      },
      {
        title: 'Prompts',
        url: '/console/prompts',
        icon: SquareSparkles
      }
    ]
  },
  {
    title: 'Plans',
    items: [
      {
        title: 'Plans',
        url: '/console/plans',
        icon: Package
      },
      {
        title: 'Tiers',
        url: '/console/tiers',
        icon: Percent
      },
      {
        title: 'Quotas',
        url: '/console/quotas',
        icon: Gauge
      }
    ]
  },
  {
    title: 'Payments',
    items: [
      {
        title: 'Subscriptions',
        url: '/console/subscriptions',
        icon: CalendarCheck
      },
      {
        title: 'Payments',
        url: '/console/payments',
        icon: CreditCard
      },
      {
        title: 'Refund requests',
        url: '/console/refund-requests',
        icon: Tickets
      }
    ]
  },
  {
    title: 'Manage',
    items: [
      {
        title: 'Users',
        url: '/console/users',
        icon: Users
      },
      {
        title: 'Pages',
        url: '/console/pages',
        icon: FileText
      },
      {
        title: 'Settings',
        url: '/console/settings',
        icon: Settings
      }
    ]
  }
];

export const MEDIA_OPTION_LABELS: Record<MediaOptionKey, string> = {
  size: 'Size',
  aspectRatio: 'Aspect ratio',
  resolution: 'Resolution',
  duration: 'Duration',
  voice: 'Voice'
};

/** Why a model will not answer, in words; a working model has none. */
export const MODEL_STATUS_LABELS: Record<ModelStatus, string | null> = {
  available: null,
  disabled: 'Disabled',
  'no-enabled-provider': 'Providers unavailable'
};

/** The media generation settings' entries by name, keyed as the chat
 *  request's `mediaOptions` is. */
export const MEDIA_KIND_LABELS: Record<keyof MediaToolsOptions, string> = {
  image: 'Image',
  imageEdit: 'Image editing',
  video: 'Video',
  videoImage: 'Video from image',
  videoEdit: 'Video editing',
  audio: 'Text → Speech',
  stt: 'Speech → Text'
};

/**
 * How a server function says the session is gone.
 *
 * It refuses with a bare 401, and the browser's side of the call turns a bare
 * refusal into an `Error` carrying the body — so the body is the only thing
 * that crosses, and it is named here for both ends to agree on.
 */
export const UNAUTHORIZED = 'Unauthorized';

/**
 * The documents a message can carry, by extension, with the type each is
 * stored under. Browsers name some of these unreliably — a `.md` often comes
 * with no type at all, and a `.csv` on Windows as an Excel file — so the type
 * is decided from the extension, before the upload.
 */
export const DOCUMENT_MEDIA_TYPES = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
  txt: 'text/plain',
  md: 'text/markdown',
  json: 'application/json'
} as const;

/**
 * What each kind of upload accepts, shared by the browser (which picks the
 * file) and the route that signs the token (which is what actually enforces
 * it — the browser's copy is a courtesy, not a control).
 *
 * Uploads go straight from the browser to blob storage: a Vercel function
 * cannot receive more than 4.5 MB of request body on any plan, which no video
 * and few audio files fit inside.
 */
export const UPLOAD_CONFIG = {
  avatar: {
    folder: 'avatars',
    allowedTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
    maxSize: 5 * 1024 * 1024
  },
  attachment: {
    folder: 'attachments',
    allowedTypes: [
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/webp',
      // Audio attachments feed the chat transcribe_audio (STT) tool.
      'audio/mpeg',
      'audio/mp3',
      'audio/wav',
      'audio/x-wav',
      'audio/mp4',
      'audio/x-m4a',
      'audio/ogg',
      'audio/webm',
      'audio/flac',
      // Video attachments feed the chat edit_video tool.
      'video/mp4',
      'video/quicktime',
      'video/webm',
      // Documents are read for the chat model, and by artifacts.
      ...Object.values(DOCUMENT_MEDIA_TYPES)
    ],
    maxSize: 10 * 1024 * 1024,
    /** Video is the reason client uploads exist here; a clip needs the room. */
    videoMaxSize: 100 * 1024 * 1024
  },
  prompts: {
    folder: 'prompts',
    allowedTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
    maxSize: 5 * 1024 * 1024
  }
} as const;

/**
 * What a reader is told when none of a model's providers answered.
 *
 * Addressed to the person looking at a chat, not to whoever runs the install:
 * which providers were tried and what each said goes to the log. Retrying is
 * worth a try — unlike a model that does not resolve at all, this one failed
 * in flight and may not next time.
 */
export const PROVIDER_FAILURE_MESSAGE =
  'This model is currently unavailable. Please try again or choose a different model.';

/**
 * A run of cells of slightly varied width, so a row does not read as a grid.
 * Shared with `ConsoleTableSkeleton`, which stands in the same way before the
 * table is mounted at all.
 *
 * Ceilings rather than widths, and paired with `w-full`. A bar of a fixed width
 * cannot shrink or wrap the way the text it stands in for does, so a wide table
 * of them sets a minimum width the real rows never ask for — and the page
 * scrolls sideways until the data lands and the cells start wrapping.
 */
export const CELL_WIDTHS = [
  'max-w-32',
  'max-w-24',
  'max-w-40',
  'max-w-20',
  'max-w-28',
  'max-w-16'
];

/** What a tool call still running when its reply was stopped is closed
 *  with — and how a stopped reply is told by its calls. */
export const STOPPED_CALL_ERROR = 'Stopped before it finished.';
