import type { LyricLine } from '../types/music';

const LINE_TAG = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const WORD_TAG = /<(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>/g;
const OFFSET_TAG = /\[offset:\s*([+-]?\d+)\]/i;
const LAST_LINE_MS = 5000;

export function parseDurationMs(durationText?: string | null): number {
  if (!durationText) return 0;
  const parts = durationText
    .split(':')
    .map((p) => Number(p))
    .filter((n) => Number.isFinite(n));
  if (!parts.length) return 0;
  return parts.reduce((acc, val) => acc * 60 + val, 0) * 1000;
}

export function parseLrc(lrc: string, durationMs = 0): LyricLine[] {
  if (!lrc.trim()) return [];
  const offsetMatch = lrc.match(OFFSET_TAG);
  const offset = offsetMatch ? Number(offsetMatch[1]) || 0 : 0;
  const raw: Array<[number, string]> = [];

  for (const line of lrc.split(/\r?\n/)) {
    LINE_TAG.lastIndex = 0;
    const matches = [...line.matchAll(LINE_TAG)];
    if (!matches.length || matches[0].index !== 0) continue;
    const last = matches[matches.length - 1];
    const body = line.slice((last.index ?? 0) + last[0].length);

    for (const m of matches) {
      const min = Number(m[1]) || 0;
      const sec = Number(m[2]) || 0;
      const f = m[3] ?? '';
      let frac = 0;
      if (f.length === 1) frac = Number(f) * 100;
      else if (f.length === 2) frac = Number(f) * 10;
      else if (f.length >= 3) frac = Number(f.slice(0, 3));
      const ms = Math.max(0, min * 60_000 + sec * 1_000 + frac - offset);
      raw.push([ms, body]);
    }
  }

  raw.sort((a, b) => a[0] - b[0]);
  const out: LyricLine[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const [startMs, body] = raw[i];
    const endMs =
      i + 1 < raw.length
        ? raw[i + 1][0]
        : durationMs > startMs
          ? Math.min(durationMs, startMs + LAST_LINE_MS * 2)
          : startMs + LAST_LINE_MS;
    const text = body.replace(WORD_TAG, '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    out.push({ startMs, endMs, text });
  }
  return out;
}

export function activeLyricIndex(lines: LyricLine[], positionMs: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].startMs <= positionMs) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}
