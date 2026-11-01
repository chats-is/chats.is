import { Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { Input } from '@/components/ui/input';
import { cn } from 'cn';

/** How long the search box waits after the last keystroke before searching. */
const SEARCH_DEBOUNCE_MS = 400;

/**
 * A search box that searches once typing pauses.
 *
 * Holds what is typed itself and hands it on only once typing pauses, so a
 * page does not search on every keystroke. Enter searches at once. While an
 * input method is composing (pinyin, kana…) nothing is searched — not the
 * half-typed letters, nor the Enter that picks a candidate. A value
 * changed from outside — the address, say — replaces what is in the box.
 *
 * `className` styles the wrapper, `inputClassName` the input itself.
 */
export function SearchInput({
  placeholder,
  value,
  onChange,
  className,
  inputClassName
}: {
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  inputClassName?: string;
}) {
  const [draft, setDraft] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSent = useRef(value);
  const composing = useRef(false);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // Take a value set from outside; ignore the echo of our own.
  useEffect(() => {
    if (value !== lastSent.current) {
      lastSent.current = value;
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      setDraft(value);
    }
  }, [value]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const send = (next: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (next === lastSent.current) return;
    lastSent.current = next;
    onChangeRef.current(next);
  };

  const schedule = (next: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => send(next), SEARCH_DEBOUNCE_MS);
  };

  return (
    <div className={cn('relative', className)}>
      <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        placeholder={placeholder}
        value={draft}
        onChange={event => {
          const next = event.target.value;
          setDraft(next);
          // Mid-composition (pinyin and the like) the text is not yet what
          // the user means; wait for the composition to end.
          if (composing.current) {
            if (timer.current) clearTimeout(timer.current);
            timer.current = null;
            return;
          }
          schedule(next);
        }}
        onCompositionStart={() => {
          composing.current = true;
          if (timer.current) clearTimeout(timer.current);
          timer.current = null;
        }}
        onCompositionEnd={event => {
          composing.current = false;
          const next = event.currentTarget.value;
          setDraft(next);
          schedule(next);
        }}
        onKeyDown={event => {
          // Enter that confirms an IME candidate is not a search.
          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
          if (event.key === 'Enter') send(event.currentTarget.value);
        }}
        className={cn('pl-9', inputClassName)}
      />
    </div>
  );
}
