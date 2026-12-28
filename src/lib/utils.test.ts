import { describe, expect, it } from 'vitest';

import {
  formatLocalDate,
  formatLocalTime,
  formatNumber,
  formatString,
  formatUsd,
  groupModelsByProviderType,
  parseNumber,
  reportWindowStart
} from './utils';

describe('parseNumber', () => {
  it('returns null for nullish/empty', () => {
    expect(parseNumber(null)).toBeNull();
    expect(parseNumber(undefined)).toBeNull();
    expect(parseNumber('')).toBeNull();
  });

  it('parses numeric strings (drizzle numeric columns)', () => {
    expect(parseNumber('0.0000001')).toBe(0.0000001);
    expect(parseNumber('12.5')).toBe(12.5);
    expect(parseNumber('0')).toBe(0);
  });

  it('passes through numbers', () => {
    expect(parseNumber(42)).toBe(42);
    expect(parseNumber(0)).toBe(0);
  });

  it('returns null for non-finite / non-numeric', () => {
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber(Infinity)).toBeNull();
    expect(parseNumber(NaN)).toBeNull();
  });
});

describe('formatNumber', () => {
  it('adds locale thousands separators', () => {
    expect(formatNumber(1234)).toBe('1,234');
    expect(formatNumber(1000000)).toBe('1,000,000');
    expect(formatNumber(0)).toBe('0');
  });
});

describe('formatUsd', () => {
  it('preserves full precision and trims trailing zeros', () => {
    // Regression: cost/price must never silently truncate (numeric(20,10)).
    expect(formatUsd(0.08604231)).toBe('$0.08604231');
    expect(formatUsd(12.5)).toBe('$12.5');
    expect(formatUsd(0)).toBe('$0');
  });

  it('accepts numeric strings', () => {
    expect(formatUsd('0.0000001')).toBe('$0.0000001');
    expect(formatUsd('3')).toBe('$3');
  });

  it('falls back to $0 for invalid input', () => {
    expect(formatUsd(null)).toBe('$0');
    expect(formatUsd(undefined)).toBe('$0');
    expect(formatUsd('abc')).toBe('$0');
  });
});

describe('reportWindowStart', () => {
  it('days=1 → today local 00:00', () => {
    const start = reportWindowStart(1);
    const now = new Date();
    expect(start.getFullYear()).toBe(now.getFullYear());
    expect(start.getMonth()).toBe(now.getMonth());
    expect(start.getDate()).toBe(now.getDate());
    expect(start.getHours()).toBe(0);
    expect(start.getMinutes()).toBe(0);
    expect(start.getSeconds()).toBe(0);
  });

  it('days=7 → six local days ago at 00:00, spanning exactly 7 calendar days', () => {
    const start = reportWindowStart(7);
    const today0 = reportWindowStart(1);
    const diffDays = Math.round(
      (today0.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)
    );
    expect(diffDays).toBe(6);
    expect(start.getHours()).toBe(0);
  });
});

describe('formatString', () => {
  it('fills the placeholders it has values for', () => {
    expect(formatString('{a} and {b}', { a: '1', b: '2' })).toBe('1 and 2');
  });

  it('leaves a name it has no value for as it stands', () => {
    // Better a visible `{nope}` than a silent hole where one was meant.
    expect(formatString('{a} {nope}', { a: '1' })).toBe('1 {nope}');
  });

  it('does not substitute into what it just substituted', () => {
    // Replacing one name at a time let an earlier value that happened to
    // contain a placeholder be replaced again by a later one — and some of
    // these values now come from the browser.
    expect(
      formatString('{language} at {date}', {
        language: '{date}',
        date: 'noon'
      })
    ).toBe('{date} at noon');
  });

  it('writes an absent value as nothing', () => {
    expect(formatString('[{a}]', { a: undefined })).toBe('[]');
  });
});

describe('formatLocalDate', () => {
  it('tells the day in the zone it was given, and the zone, but not the time', () => {
    expect(formatLocalDate('Asia/Tokyo')).toMatch(
      /^\w+day, \w+ \d{1,2}, \d{4} \(GMT\+9\)$/
    );
  });

  it('tells it in UTC with no zone, or with one that does not exist', () => {
    expect(formatLocalDate()).toMatch(/ \(UTC\)$/);
    expect(formatLocalDate('Mars/Olympus_Mons')).toMatch(/ \(UTC\)$/);
  });
});

describe('formatLocalTime', () => {
  it('tells the time in the zone it was given', () => {
    const tokyo = formatLocalTime('Asia/Tokyo');
    const la = formatLocalTime('America/Los_Angeles');
    expect(tokyo).not.toBe(la);
    // Not an ISO timestamp — a sentence someone can read.
    expect(tokyo).not.toMatch(/T\d\d:/);
  });

  it('falls back to ISO with no zone, or with one that does not exist', () => {
    expect(formatLocalTime()).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(formatLocalTime('Mars/Olympus_Mons')).toMatch(/^\d{4}-\d\d-\d\dT/);
  });
});

describe('groupModelsByProviderType', () => {
  it('groups by primary provider type in arrival order with canonical label and icon', () => {
    const models = [
      { id: 'gpt-5', providerTypes: ['openai', 'azure'] as const },
      { id: 'claude-4', providerTypes: ['anthropic'] as const },
      { id: 'gpt-4o', providerTypes: ['openai'] as const },
      { id: 'gemini-3', providerTypes: ['google'] as const },
      { id: 'unknown', providerTypes: [] as const }
    ].map(m => ({ ...m, providerTypes: [...m.providerTypes] }));

    expect(groupModelsByProviderType(models)).toEqual([
      {
        key: 'openai',
        label: 'OpenAI',
        icon: 'OpenAI',
        models: [models[0], models[2]]
      },
      {
        key: 'anthropic',
        label: 'Anthropic',
        icon: 'Anthropic',
        models: [models[1]]
      },
      {
        key: 'google',
        label: 'Google AI',
        icon: 'Google',
        models: [models[3]]
      },
      {
        key: 'other',
        label: 'Other',
        icon: null,
        models: [models[4]]
      }
    ]);
  });
});
