import { describe, expect, it } from 'vitest';
import { activeLyricIndex, parseDurationMs, parseLrc } from './lyrics';

describe('LRC & duration helpers', () => {
  it('parses synced LRC timestamps and strips enhanced word tags', () => {
    const lrc = '[00:05.00]<00:05.10>Hello <00:05.50>world\n[00:10.50]Second line';
    const lines = parseLrc(lrc, 30_000);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toEqual({ startMs: 5000, endMs: 10500, text: 'Hello world' });
    expect(lines[1]).toEqual({ startMs: 10500, endMs: 20500, text: 'Second line' });
    expect(activeLyricIndex(lines, 7000)).toBe(0);
    expect(activeLyricIndex(lines, 11000)).toBe(1);
    expect(activeLyricIndex(lines, 2000)).toBe(-1);
  });

  it('parses mm:ss durations into milliseconds', () => {
    expect(parseDurationMs('3:20')).toBe(200_000);
    expect(parseDurationMs('1:02:03')).toBe(3_723_000);
    expect(parseDurationMs(null)).toBe(0);
  });
});
