import { describe, expect, it } from 'vitest';

import { RECORD_AGE_DEFINITION, RECORD_AGE_WITHHELD_REASONS, RECORD_AGE_WITHHELD_WORDS, recordAgeDays, recordAgeShortSpan, recordAgeSpan, recordAgeWords, recordStartDay } from './record-age-words';

const now = new Date('2026-12-14T12:00:00Z');

describe('the record age words (2026-12-14)', () => {
  it('counts calendar UTC days from the first counted ship, never below 0', () => {
    expect(recordAgeDays(new Date('2026-11-29T08:00:00Z'), now)).toBe(15);
    expect(recordAgeDays(new Date('2026-12-14T11:00:00Z'), now)).toBe(0);
    // Live-site audit, 14 Dec 2026: a first ship on 12 Dec at 12:34 UTC read "1 day" at 08:00 on 14 Dec; it is 2 calendar days.
    expect(recordAgeDays(new Date('2026-12-12T12:34:00Z'), new Date('2026-12-14T08:00:00Z'))).toBe(2);
    expect(recordAgeDays(new Date('2026-12-13T23:59:00Z'), new Date('2026-12-14T00:01:00Z'))).toBe(1);
    expect(recordAgeDays(new Date('2026-12-14T00:00:00Z'), new Date('2026-12-14T23:59:59Z'))).toBe(0);
    // A ship dated ahead of HEY's clock (inside the scorer's tolerance) never reads as a negative record.
    expect(recordAgeDays(new Date('2026-12-15T06:00:00Z'), now)).toBe(0);
  });

  it('writes the start as a UTC day', () => {
    expect(recordStartDay(new Date('2026-11-29T23:59:00Z'))).toBe('29 Nov 2026');
    expect(recordStartDay(new Date('2026-01-01T00:00:00Z'))).toBe('1 Jan 2026');
  });

  it('says the span in plain whole units, never more than HEY holds', () => {
    expect(recordAgeSpan(0)).toBe('under a day');
    expect(recordAgeSpan(1)).toBe('1 day');
    expect(recordAgeSpan(15)).toBe('15 days');
    expect(recordAgeSpan(59)).toBe('59 days');
    expect(recordAgeSpan(60)).toBe('1 month');
    expect(recordAgeSpan(400)).toBe('13 months');
    expect(recordAgeSpan(729)).toBe('23 months');
    expect(recordAgeSpan(730)).toBe('1 year');
    expect(recordAgeSpan(1100)).toBe('3 years');
    expect([0, 27, 400, 1100].map(recordAgeShortSpan)).toEqual(['<1d', '27d', '13mo', '3y']);
  });

  it('composes the line and the compact form, with the weeks only where given', () => {
    const startedAt = new Date('2026-11-29T08:00:00Z');
    expect(recordAgeWords({ startedAt, now })).toEqual({ day: '29 Nov 2026', days: 15, compact: '15 days of record', short: '15d record', line: 'First counted ship 29 Nov 2026 · 15 days of record' });
    expect(recordAgeWords({ startedAt, now, weeks: 2 }).line).toBe('First counted ship 29 Nov 2026 · 15 days of record · counted ships in 2 weeks');
    expect(recordAgeWords({ startedAt, now, weeks: 1 }).line).toBe('First counted ship 29 Nov 2026 · 15 days of record · counted ships in 1 week');
    expect(recordAgeWords({ startedAt, now, weeks: 0 }).line).toBe('First counted ship 29 Nov 2026 · 15 days of record');
  });

  it('is neutral: a short record reads like a long one, with no verdict word', () => {
    const short = recordAgeWords({ startedAt: new Date('2026-12-10T00:00:00Z'), now });
    const long = recordAgeWords({ startedAt: new Date('2023-12-10T00:00:00Z'), now });
    for (const text of [short.line, long.line, RECORD_AGE_DEFINITION, ...Object.values(RECORD_AGE_WITHHELD_WORDS)]) {
      expect(text).not.toMatch(/\b(verified|unverified|new|newly|risky|risk|young|fresh|warning|caution|beware|safe|unsafe|trust)\b/i);
    }
    expect(short.line.replace(/\d+/g, 'N').replace(/(day|month|year)s?/g, 'U')).toBe(long.line.replace(/\d+/g, 'N').replace(/(day|month|year)s?/g, 'U'));
  });

  it('has one reason for a missing record, never 0 days', () => {
    expect(RECORD_AGE_WITHHELD_REASONS).toEqual(['no_counted_ship']);
    expect(RECORD_AGE_WITHHELD_WORDS.no_counted_ship).toBe('No counted ship yet');
  });
});
