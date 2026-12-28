import { type WebSearchMode } from '@/lib/web-search';

import { type ClientModel } from './model';

export interface SystemDefaults {
  chatModelId: string | null;
  imageModelId: string | null;
  imageEditModelId: string | null;
  videoModelId: string | null;
  videoImageModelId: string | null;
  videoEditModelId: string | null;
  ttsModelId: string | null;
  sttModelId: string | null;
}

export interface SystemSettings {
  speechEnabled: boolean;
  /** Whether users can buy a plan. */
  subscriptionsEnabled: boolean;
  chatModels: ClientModel[];
  imageModels: ClientModel[];
  videoModels: ClientModel[];
  ttsModels: ClientModel[];
  sttModels: ClientModel[];
  defaults: SystemDefaults;
  /** How a chat searches, and the search models — of the web, and of X —
   *  when one is set and can answer: enough for the page to know whether to
   *  offer the switch. */
  webSearch: {
    mode: WebSearchMode;
    searchModelId: string | null;
    xSearchModelId: string | null;
  };
}
