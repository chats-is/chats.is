import { useRef, useState } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Plus, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ChatHeader } from '@/components/chat-header';
import { MyPrompts } from '@/components/my-prompts';
import { SearchInput } from '@/components/search-input';
import { TrendingPrompts } from '@/components/trending-prompts';

const VIEW_TABS = [
  { value: 'trending', label: 'Trending' },
  { value: 'my', label: 'My Prompts' }
] as const;

type View = (typeof VIEW_TABS)[number]['value'];

export function PromptsView() {
  const navigate = useNavigate();
  // Reading the loose union of every route's search — rather than this
  // route's own `Route.useSearch` — avoids a circular import between the
  // route file and this component, which the route file already imports.
  const { tab, tag } = useSearch({ strict: false });
  const view = tab ?? 'trending';

  const setView = (next: View) => {
    void navigate({
      to: '.',
      search: (previous: Record<string, unknown>) => {
        const rest = { ...previous };
        delete rest.tab;
        return next === 'trending' ? rest : { ...rest, tab: next };
      },
      replace: false
    });
  };

  // The tag picked from a card, kept in the address as the tab is, and
  // shared by both tabs. Picking the one in effect again lets it go.
  const setTag = (next: string | undefined) => {
    void navigate({
      to: '.',
      search: (previous: Record<string, unknown>) => {
        const rest = { ...previous };
        delete rest.tag;
        return next ? { ...rest, tag: next } : rest;
      },
      replace: false
    });
  };
  const toggleTag = (picked: string) =>
    setTag(picked === tag ? undefined : picked);

  // Each tab keeps its own typed search, so switching tabs and back doesn't
  // clear what you'd typed in the other one.
  const [trendingSearch, setTrendingSearch] = useState('');
  const [mineSearch, setMineSearch] = useState('');
  // Bumped by the Add Prompt button; MyPrompts opens its dialog in response.
  const [createRequestId, setCreateRequestId] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  const search = view === 'trending' ? trendingSearch : mineSearch;
  const setSearch = view === 'trending' ? setTrendingSearch : setMineSearch;

  return (
    <div className="flex size-full flex-col">
      <ChatHeader title="Prompts" />
      {/* Named so the router can be told, in `scrollToTopSelectors`, that this
          gallery opens at the top. Without an id it identifies a scroller by
          its position in the DOM, and the other gallery's sits in exactly the
          same place — the two would read as one element. */}
      <div
        ref={scrollRef}
        data-scroll-restoration-id="prompts"
        className="flex-1 overflow-y-auto"
      >
        <div className="mx-auto w-full max-w-5xl space-y-4 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Tabs
              value={view}
              onValueChange={v => setView(v as View)}
              className="shrink-0"
            >
              <TabsList className="rounded-full border bg-muted/50 p-0.5 group-data-[orientation=horizontal]/tabs:h-9">
                {VIEW_TABS.map(tab => (
                  <TabsTrigger
                    key={tab.value}
                    value={tab.value}
                    className="rounded-full px-3"
                  >
                    {tab.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>

            {/* Keyed by tab, so a term still waiting to be searched is
                dropped with its tab rather than landing in the other one. */}
            <SearchInput
              key={view}
              value={search}
              onChange={setSearch}
              placeholder="Search by name or content"
              className="min-w-40 flex-1"
              inputClassName="rounded-full"
            />

            {tag && (
              <button
                type="button"
                onClick={() => setTag(undefined)}
                aria-label={`Show all prompts, not only those tagged ${tag}`}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-primary bg-primary/10 px-3 text-sm text-primary transition-colors hover:bg-primary/15"
              >
                {tag}
                <X className="size-3.5" />
              </button>
            )}

            {view === 'my' && (
              <Button
                className="gap-2 rounded-full"
                onClick={() => setCreateRequestId(id => id + 1)}
              >
                <Plus className="size-4" />
                Add Prompt
              </Button>
            )}
          </div>

          {/* Keep Trending mounted so its infinite-scroll position and loaded
              pages survive a trip to My Prompts and back. */}
          <div className={view === 'trending' ? undefined : 'hidden'}>
            <TrendingPrompts
              active={view === 'trending'}
              scrollRef={scrollRef}
              search={trendingSearch}
              tag={tag}
              onTag={toggleTag}
            />
          </div>
          {view === 'my' && (
            <MyPrompts
              search={mineSearch}
              tag={tag}
              onTag={toggleTag}
              createRequestId={createRequestId}
              scrollRef={scrollRef}
            />
          )}
        </div>
      </div>
    </div>
  );
}
