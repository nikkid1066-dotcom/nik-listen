interface Env {
  ASSETS: { fetch: (req: Request) => Promise<Response> };
}

interface Song {
  videoId: string;
  title: string;
  artist: string;
  thumbnailUrl: string | null;
  durationText: string | null;
  artistId: string | null;
  albumId: string | null;
  albumName: string | null;
  isVideo: boolean;
  isExplicit: boolean;
}

const YT_MUSIC_BROWSE = "https://music.youtube.com/youtubei/v1";
const YT_PLAYER = "https://www.youtube.com/youtubei/v1/player?prettyPrint=false";

let cachedVisitorData: string | null = null;

function bestThumbnail(thumbs: unknown, size = 1080): string | null {
  if (!Array.isArray(thumbs) || thumbs.length === 0) return null;
  let bestUrl: string | null = null;
  let bestArea = -1;
  for (const t of thumbs) {
    if (t && typeof t === "object" && typeof (t as Record<string, unknown>).url === "string") {
      const rec = t as Record<string, unknown>;
      const area = Number(rec.width || 0) * Number(rec.height || 0);
      if (area >= bestArea) {
        bestArea = area;
        bestUrl = String(rec.url);
      }
    }
  }
  if (!bestUrl) return null;
  if (bestUrl.startsWith("//")) bestUrl = "https:" + bestUrl;
  if ((bestUrl.includes("googleusercontent.com") || bestUrl.includes("ggpht.com")) && bestUrl.includes("=")) {
    return `${bestUrl.split("=")[0]}=w${size}-h${size}-l95-rj`;
  }
  if (bestUrl.includes("i.ytimg.com") || bestUrl.includes("img.youtube.com")) {
    for (const low of ["/default.jpg", "/mqdefault.jpg", "/hqdefault.jpg"]) {
      if (bestUrl.includes(low)) return bestUrl.replace(low, "/hq720.jpg");
    }
  }
  return bestUrl;
}

function runsText(obj: unknown): string {
  if (!obj || typeof obj !== "object") return "";
  const rec = obj as Record<string, unknown>;
  if (typeof rec.simpleText === "string") return rec.simpleText;
  if (Array.isArray(rec.runs)) {
    return rec.runs.map((r) => (r && typeof r === "object" ? String((r as Record<string, unknown>).text || "") : "")).join("");
  }
  return "";
}

function collect(node: unknown, key: string, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const item of node) collect(item, key, out);
    return out;
  }
  const obj = node as Record<string, unknown>;
  if (obj[key] && typeof obj[key] === "object") {
    out.push(obj[key] as Record<string, unknown>);
  }
  for (const val of Object.values(obj)) {
    collect(val, key, out);
  }
  return out;
}

async function postMusic(endpoint: string, body: Record<string, unknown>, params = ""): Promise<Record<string, unknown>> {
  const url = `${YT_MUSIC_BROWSE}/${endpoint}?prettyPrint=false${params ? `&${params}` : ""}`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://music.youtube.com",
      Referer: "https://music.youtube.com/",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
    },
    body: JSON.stringify({
      context: {
        client: { clientName: "WEB_REMIX", clientVersion: "1.20241127.01.00", hl: "en", gl: "IN" }
      },
      ...body
    })
  });
  const data = (await res.json()) as Record<string, unknown>;
  const vd = (data.responseContext as Record<string, unknown> | undefined)?.visitorData;
  if (typeof vd === "string" && vd) cachedVisitorData = vd;
  return data;
}

function dig(obj: unknown, ...keys: string[]): Record<string, unknown> | undefined {
  let cur: unknown = obj;
  for (const k of keys) {
    if (!cur || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[k];
  }
  return cur && typeof cur === "object" ? (cur as Record<string, unknown>) : undefined;
}

function parseResponsiveItem(r: Record<string, unknown>): Song | null {
  const playlistItem = dig(r, "playlistItemData");
  const nav = dig(r, "navigationEndpoint", "watchEndpoint");
  const overlayBtn = dig(r, "overlay", "musicItemThumbnailOverlayRenderer", "content", "musicPlayButtonRenderer", "playNavigationEndpoint", "watchEndpoint");
  const videoId = String(playlistItem?.videoId || nav?.videoId || overlayBtn?.videoId || "");
  if (!videoId) return null;

  const cols = (r.flexColumns as Record<string, unknown>[]) || [];
  const colText = (idx: number) => runsText((cols[idx]?.musicResponsiveListItemFlexColumnRenderer as Record<string, unknown> | undefined)?.text);
  const title = colText(0) || "Unknown";
  const subParts = colText(1).split("•").map((s) => s.trim()).filter(Boolean);
  const artist = subParts.find((s) => !/^\d+:\d+/.test(s) && !/views|plays/i.test(s)) || "Artist";
  const dur = [...subParts].reverse().find((s) => /^\d+:\d+/.test(s)) || null;
  const thumbs = ((r.thumbnail as Record<string, unknown> | undefined)?.musicThumbnailRenderer as Record<string, unknown> | undefined)?.thumbnail as Record<string, unknown> | undefined;

  return {
    videoId,
    title,
    artist,
    thumbnailUrl: bestThumbnail(thumbs?.thumbnails),
    durationText: dur,
    artistId: null,
    albumId: null,
    albumName: null,
    isVideo: false,
    isExplicit: false
  };
}

function parseBrowseItem(r: Record<string, unknown>) {
  const nav = (r.navigationEndpoint as Record<string, unknown> | undefined) || (r.onTap as Record<string, unknown> | undefined) || {};
  const browse = nav.browseEndpoint as Record<string, unknown> | undefined;
  const browseId = typeof browse?.browseId === "string" ? browse.browseId : "";
  if (!browseId) return null;
  const pageType = String((((browse?.browseEndpointContextSupportedConfigs as Record<string, unknown> | undefined)?.browseEndpointContextMusicConfig as Record<string, unknown> | undefined)?.pageType) || "");
  const type = pageType.includes("ARTIST") ? "artist" : pageType.includes("ALBUM") ? "album" : pageType.includes("PLAYLIST") ? "playlist" : "other";
  const title = runsText(r.title) || runsText(((r.flexColumns as Record<string, unknown>[] | undefined)?.[0]?.musicResponsiveListItemFlexColumnRenderer as Record<string, unknown> | undefined)?.text) || "Untitled";
  const subtitle = runsText(r.subtitle) || runsText(((r.flexColumns as Record<string, unknown>[] | undefined)?.[1]?.musicResponsiveListItemFlexColumnRenderer as Record<string, unknown> | undefined)?.text) || "";
  const thumbs = (((r.thumbnail as Record<string, unknown> | undefined) || (r.thumbnailRenderer as Record<string, unknown> | undefined))?.musicThumbnailRenderer as Record<string, unknown> | undefined)?.thumbnail as Record<string, unknown> | undefined;
  return {
    browseId,
    title,
    subtitle,
    thumbnailUrl: bestThumbnail(thumbs?.thumbnails),
    type,
    explicit: false
  };
}

function parseShelves(sections: unknown[]) {
  const shelves: Record<string, unknown>[] = [];
  for (const sec of sections) {
    if (!sec || typeof sec !== "object") continue;
    const carousel = (sec as Record<string, unknown>).musicCarouselShelfRenderer as Record<string, unknown> | undefined;
    if (!carousel) continue;
    const title = runsText(((carousel.header as Record<string, unknown> | undefined)?.musicCarouselShelfBasicHeaderRenderer as Record<string, unknown> | undefined)?.title) || "For you";
    const items: Record<string, unknown>[] = [];
    for (const entry of (carousel.contents as Record<string, unknown>[]) || []) {
      if (entry.musicTwoRowItemRenderer) {
        const two = entry.musicTwoRowItemRenderer as Record<string, unknown>;
        const nav = (two.navigationEndpoint as Record<string, unknown> | undefined) || {};
        const watch = nav.watchEndpoint as Record<string, unknown> | undefined;
        const browse = nav.browseEndpoint as Record<string, unknown> | undefined;
        const thumbs = (two.thumbnailRenderer as Record<string, unknown> | undefined)?.musicThumbnailRenderer as Record<string, unknown> | undefined;
        const thumbUrl = bestThumbnail((thumbs?.thumbnail as Record<string, unknown> | undefined)?.thumbnails);
        const itTitle = runsText(two.title);
        const itSub = runsText(two.subtitle);
        if (watch?.videoId) {
          const s: Song = {
            videoId: String(watch.videoId),
            title: itTitle,
            artist: itSub,
            thumbnailUrl: thumbUrl,
            durationText: null,
            artistId: null,
            albumId: null,
            albumName: null,
            isVideo: false,
            isExplicit: false
          };
          items.push({ title: itTitle, subtitle: itSub, thumbnailUrl: thumbUrl, videoId: s.videoId, browseId: null, explicit: false, song: s });
        } else if (browse?.browseId) {
          items.push({ title: itTitle, subtitle: itSub, thumbnailUrl: thumbUrl, videoId: null, browseId: String(browse.browseId), explicit: false, song: null });
        }
      } else if (entry.musicResponsiveListItemRenderer) {
        const s = parseResponsiveItem(entry.musicResponsiveListItemRenderer as Record<string, unknown>);
        if (s) {
          items.push({ title: s.title, subtitle: s.artist, thumbnailUrl: s.thumbnailUrl, videoId: s.videoId, browseId: null, explicit: false, song: s });
        }
      }
    }
    if (items.length > 0) shelves.push({ title, items });
  }
  return shelves;
}

async function handleSearch(query: string) {
  const raw = await postMusic("search", { query });
  const tracks: Song[] = [];
  const browse: Record<string, unknown>[] = [];
  const seenV = new Set<string>();
  const seenB = new Set<string>();

  for (const r of collect(raw, "musicResponsiveListItemRenderer")) {
    const s = parseResponsiveItem(r);
    if (s && !seenV.has(s.videoId)) {
      seenV.add(s.videoId);
      tracks.push(s);
    } else {
      const b = parseBrowseItem(r);
      if (b && !seenB.has(b.browseId)) {
        seenB.add(b.browseId);
        browse.push(b);
      }
    }
  }
  const topResult = tracks[0] ? { kind: "track", ...tracks[0] } : browse[0] ? { kind: "browse", ...browse[0] } : null;
  return { topResult, tracks, browse };
}

async function handleHome(continuation: string | null) {
  if (continuation) {
    const raw = await postMusic("browse", { continuation }, `ctoken=${encodeURIComponent(continuation)}&continuation=${encodeURIComponent(continuation)}&type=next`);
    const carousels = collect(raw, "musicCarouselShelfRenderer").map((c) => ({ musicCarouselShelfRenderer: c }));
    return { shelves: parseShelves(carousels), continuation: null };
  }

  const tollywoodShelves: Record<string, unknown>[] = [];
  try {
    const [hits, pls, mass] = await Promise.all([
      handleSearch("Tollywood Telugu latest hit songs"),
      handleSearch("Tollywood Telugu hit playlists"),
      handleSearch("Telugu mass melody trending songs")
    ]);
    if (hits.tracks.length > 0) {
      tollywoodShelves.push({
        title: "Tollywood Top Hits",
        items: hits.tracks.slice(0, 12).map((s) => ({ title: s.title, subtitle: s.artist, thumbnailUrl: s.thumbnailUrl, videoId: s.videoId, browseId: null, explicit: false, song: s }))
      });
    }
    const plItems = pls.browse.filter((b) => b.type === "playlist" || b.type === "album");
    if (plItems.length > 0) {
      tollywoodShelves.push({
        title: "Tollywood Playlists",
        items: plItems.slice(0, 12).map((b) => ({ title: b.title, subtitle: b.subtitle || "Tollywood Playlist", thumbnailUrl: b.thumbnailUrl, videoId: null, browseId: b.browseId, explicit: false, song: null }))
      });
    }
    if (mass.tracks.length > 0) {
      tollywoodShelves.push({
        title: "Telugu Mass & Melody",
        items: mass.tracks.slice(0, 12).map((s) => ({ title: s.title, subtitle: s.artist, thumbnailUrl: s.thumbnailUrl, videoId: s.videoId, browseId: null, explicit: false, song: s }))
      });
    }
  } catch {
    // ignore
  }

  const raw = await postMusic("browse", { browseId: "FEmusic_home" });
  const tabs = (((raw.contents as Record<string, unknown> | undefined)?.singleColumnBrowseResultsRenderer as Record<string, unknown> | undefined)?.tabs as Record<string, unknown>[]) || [{}];
  const sec = ((tabs[0]?.tabRenderer as Record<string, unknown> | undefined)?.content as Record<string, unknown> | undefined)?.sectionListRenderer as Record<string, unknown> | undefined;
  const shelves = [...tollywoodShelves, ...parseShelves((sec?.contents as unknown[]) || [])];
  const conts = (sec?.continuations as Record<string, unknown>[]) || [];
  const nextToken = (conts[0]?.nextContinuationData as Record<string, unknown> | undefined)?.continuation || null;
  return { shelves, continuation: nextToken };
}

// Pure-JS DES-ECB for JioSaavn 320kbps
const DES_IP = [58,50,42,34,26,18,10,2,60,52,44,36,28,20,12,4,62,54,46,38,30,22,14,6,64,56,48,40,32,24,16,8,57,49,41,33,25,17,9,1,59,51,43,35,27,19,11,3,61,53,45,37,29,21,13,5,63,55,47,39,31,23,15,7];
const DES_FP = [40,8,48,16,56,24,64,32,39,7,47,15,55,23,63,31,38,6,46,14,54,22,62,30,37,5,45,13,53,21,61,29,36,4,44,12,52,20,60,28,35,3,43,11,51,19,59,27,34,2,42,10,50,18,58,26,33,1,41,9,49,17,57,25];
const DES_E = [32,1,2,3,4,5,4,5,6,7,8,9,8,9,10,11,12,13,12,13,14,15,16,17,16,17,18,19,20,21,20,21,22,23,24,25,24,25,26,27,28,29,28,29,30,31,32,1];
const DES_P = [16,7,20,21,29,12,28,17,1,15,23,26,5,18,31,10,2,8,24,14,32,27,3,9,19,13,30,6,22,11,4,25];
const DES_PC1 = [57,49,41,33,25,17,9,1,58,50,42,34,26,18,10,2,59,51,43,35,27,19,11,3,60,52,44,36,63,55,47,39,31,23,15,7,62,54,46,38,30,22,14,6,61,53,45,37,29,21,13,5,28,20,12,4];
const DES_PC2 = [14,17,11,24,1,5,3,28,15,6,21,10,23,19,12,4,26,8,16,7,27,20,13,2,41,52,31,37,47,55,30,40,51,45,33,48,44,49,39,56,34,53,46,42,50,36,29,32];
const DES_SHIFTS = [1,1,2,2,2,2,2,2,1,2,2,2,2,2,2,1];
const DES_S = [
  [14,4,13,1,2,15,11,8,3,10,6,12,5,9,0,7,0,15,7,4,14,2,13,1,10,6,12,11,9,5,3,8,4,1,14,8,13,6,2,11,15,12,9,7,3,10,5,0,15,12,8,2,4,9,1,7,5,11,3,14,10,0,6,13],
  [15,1,8,14,6,11,3,4,9,7,2,13,12,0,5,10,3,13,4,7,15,2,8,14,12,0,1,10,6,9,11,5,0,14,7,11,10,4,13,1,5,8,12,6,9,3,2,15,13,8,10,1,3,15,4,2,11,6,7,12,0,5,14,9],
  [10,0,9,14,6,3,15,5,1,13,12,7,11,4,2,8,13,7,0,9,3,4,6,10,2,8,5,14,12,11,15,1,13,6,4,9,8,15,3,0,11,1,2,12,5,10,14,7,1,10,13,0,6,9,8,7,4,15,14,3,11,5,2,12],
  [7,13,14,3,0,6,9,10,1,2,8,5,11,12,4,15,13,8,11,5,6,15,0,3,4,7,2,12,1,10,14,9,10,6,9,0,12,11,7,13,15,1,3,14,5,2,8,4,3,15,0,6,10,1,13,8,9,4,5,11,12,7,2,14],
  [2,12,4,1,7,10,11,6,8,5,3,15,13,0,14,9,14,11,2,12,4,7,13,1,5,0,15,10,3,9,8,6,4,2,1,11,10,13,7,8,15,9,12,5,6,3,0,14,11,8,12,7,1,14,2,13,6,15,0,9,10,4,5,3],
  [12,1,10,15,9,2,6,8,0,13,3,4,14,7,5,11,10,15,4,2,7,12,9,5,6,1,13,14,0,11,3,8,9,14,15,5,2,8,12,3,7,0,4,10,1,13,11,6,4,3,2,12,9,5,15,10,11,14,1,7,6,0,8,13],
  [4,11,2,14,15,0,8,13,3,12,9,7,5,10,6,1,13,0,11,7,4,9,1,10,14,3,5,12,2,15,8,6,1,4,11,13,12,3,7,14,10,15,6,8,0,5,9,2,6,11,13,8,1,4,10,7,9,5,0,15,14,2,3,12],
  [13,2,8,4,6,15,11,1,10,9,3,14,5,0,12,7,1,15,13,8,10,3,7,4,12,5,6,11,0,14,9,2,7,11,4,1,9,12,14,2,0,6,10,13,15,3,5,8,2,1,14,7,4,10,8,13,15,12,9,0,3,5,6,11]
];

function decryptSaavn(b64: string): string | null {
  try {
    const bin = atob(b64);
    const raw = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
    if (!raw.length || raw.length % 8 !== 0) return null;
    const toBits = (b: Uint8Array) => { const r: number[] = []; for (const x of b) for (let i = 7; i >= 0; i--) r.push((x >> i) & 1); return r; };
    const toBytes = (bits: number[]) => { const o = new Uint8Array(bits.length / 8); for (let i = 0; i < o.length; i++) { let v = 0; for (let j = 0; j < 8; j++) v = (v << 1) | bits[i * 8 + j]; o[i] = v; } return o; };
    const perm = (bits: number[], t: number[]) => t.map((p) => bits[p - 1]);
    const pc1 = perm(toBits(new TextEncoder().encode("38346591")), DES_PC1);
    let c = pc1.slice(0, 28), d = pc1.slice(28);
    const keys: number[][] = [];
    for (let r = 0; r < 16; r++) {
      const s = DES_SHIFTS[r];
      c = c.slice(s).concat(c.slice(0, s));
      d = d.slice(s).concat(d.slice(0, s));
      keys.push(perm(c.concat(d), DES_PC2));
    }
    const out = new Uint8Array(raw.length);
    for (let off = 0; off < raw.length; off += 8) {
      const ip = perm(toBits(raw.subarray(off, off + 8)), DES_IP);
      let l = ip.slice(0, 32), r = ip.slice(32);
      for (let round = 15; round >= 0; round--) {
        const exp = perm(r, DES_E);
        const x = exp.map((b, i) => b ^ keys[round][i]);
        const sOut: number[] = [];
        for (let box = 0; box < 8; box++) {
          const ch = x.slice(box * 6, box * 6 + 6);
          const row = (ch[0] << 1) | ch[5];
          const col = (ch[1] << 3) | (ch[2] << 2) | (ch[3] << 1) | ch[4];
          const val = DES_S[box][row * 16 + col];
          for (let bit = 3; bit >= 0; bit--) sOut.push((val >> bit) & 1);
        }
        const f = perm(sOut, DES_P);
        const nr = l.map((b, i) => b ^ f[i]);
        l = r; r = nr;
      }
      out.set(toBytes(perm(r.concat(l), DES_FP)), off);
    }
    const pad = out[out.length - 1];
    const unpadded = pad >= 1 && pad <= 8 ? out.subarray(0, out.length - pad) : out;
    return new TextDecoder().decode(unpadded).replace("_96.mp4", "_320.mp4");
  } catch {
    return null;
  }
}

async function resolveSaavn320(title: string, artist: string): Promise<string | null> {
  try {
    const q = `${title} ${artist}`.trim();
    const sr = await fetch(`https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&cc=in&includeMetaTags=1&n=2&q=${encodeURIComponent(q)}`, {
      headers: { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" }
    });
    const sd = (await sr.json()) as { results?: { id?: string }[] };
    const id = sd?.results?.[0]?.id;
    if (!id) return null;
    const dr = await fetch(`https://www.jiosaavn.com/api.php?__call=song.getDetails&_format=json&_marker=0&cc=in&pids=${encodeURIComponent(id)}`, {
      headers: { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" }
    });
    const dd = (await dr.json()) as Record<string, unknown>;
    const song = ((dd.songs as Record<string, unknown>[] | undefined)?.[0] || dd[id]) as Record<string, unknown> | undefined;
    if (typeof song?.encrypted_media_url === "string") {
      return decryptSaavn(song.encrypted_media_url);
    }
  } catch {
    // ignore
  }
  return null;
}

function jsonResponse(data: unknown, status = 200, cacheSec = 0): Response {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*"
  };
  if (cacheSec > 0 && status === 200) {
    headers["Cache-Control"] = `public, max-age=${cacheSec}`;
  }
  return new Response(JSON.stringify(data), { status, headers });
}

export default {
  async fetch(request: Request, env: Env, ctx: { waitUntil: (p: Promise<unknown>) => void }): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/api/health") {
      return jsonResponse({ status: "ok", app: "nik-listen", runtime: "cloudflare-worker" });
    }

    if (path === "/api/home" || path === "/api/explore" || path === "/api/search") {
      const cache = (caches as unknown as { default: Cache }).default;
      const cached = await cache.match(request);
      if (cached) return cached;

      let resp: Response;
      if (path === "/api/home") {
        resp = jsonResponse(await handleHome(url.searchParams.get("continuation")), 200, 300);
      } else if (path === "/api/explore") {
        const raw = await postMusic("browse", { browseId: "FEmusic_explore" });
        const tabs = (((raw.contents as Record<string, unknown> | undefined)?.singleColumnBrowseResultsRenderer as Record<string, unknown> | undefined)?.tabs as Record<string, unknown>[]) || [{}];
        const sec = ((tabs[0]?.tabRenderer as Record<string, unknown> | undefined)?.content as Record<string, unknown> | undefined)?.sectionListRenderer as Record<string, unknown> | undefined;
        resp = jsonResponse({ shelves: parseShelves((sec?.contents as unknown[]) || []), moods: [] }, 200, 300);
      } else {
        const q = url.searchParams.get("q")?.trim() || "";
        if (!q) return jsonResponse({ error: "Missing query" }, 400);
        resp = jsonResponse(await handleSearch(q), 200, 180);
      }
      ctx.waitUntil(cache.put(request, resp.clone()));
      return resp;
    }

    if (path === "/api/suggestions") {
      const q = url.searchParams.get("q")?.trim() || "";
      if (!q) return jsonResponse({ suggestions: [] });
      const raw = await postMusic("music/get_search_suggestions", { input: q });
      const list = collect(raw, "searchSuggestionRenderer").map((r) => runsText(r.suggestion)).filter(Boolean);
      return jsonResponse({ suggestions: list.slice(0, 10) });
    }

    if (path.startsWith("/api/collection/")) {
      const browseId = decodeURIComponent(path.replace("/api/collection/", ""));
      const raw = await postMusic("browse", { browseId });
      const songs = collect(raw, "musicResponsiveListItemRenderer").map(parseResponsiveItem).filter(Boolean);
      const hdr = (collect(raw, "musicResponsiveHeaderRenderer")[0] || collect(raw, "musicDetailHeaderRenderer")[0] || {}) as Record<string, unknown>;
      return jsonResponse({
        browseId,
        title: runsText(hdr.title) || "Collection",
        subtitle: runsText(hdr.subtitle) || "",
        thumbnailUrl: bestThumbnail(((hdr.thumbnail as Record<string, unknown> | undefined)?.musicThumbnailRenderer as Record<string, unknown> | undefined)?.thumbnail as unknown),
        songs
      });
    }

    if (path.startsWith("/api/artist/")) {
      const browseId = decodeURIComponent(path.replace("/api/artist/", ""));
      const raw = await postMusic("browse", { browseId });
      const songs = collect(raw, "musicResponsiveListItemRenderer").map(parseResponsiveItem).filter(Boolean);
      const hdr = (collect(raw, "musicImmersiveHeaderRenderer")[0] || {}) as Record<string, unknown>;
      return jsonResponse({
        browseId,
        name: runsText(hdr.title) || "Artist",
        thumbnailUrl: bestThumbnail(((hdr.thumbnail as Record<string, unknown> | undefined)?.musicThumbnailRenderer as Record<string, unknown> | undefined)?.thumbnail as unknown),
        songs,
        shelves: []
      });
    }

    if (path === "/api/radio") {
      const videoId = url.searchParams.get("videoId") || "";
      const raw = await postMusic("next", { videoId, isAudioOnly: true });
      const tracks = collect(raw, "playlistPanelVideoRenderer").map((p) => ({
        videoId: String(p.videoId || ""),
        title: runsText(p.title),
        artist: runsText(p.longBylineText) || "Artist",
        thumbnailUrl: bestThumbnail((p.thumbnail as Record<string, unknown> | undefined)?.thumbnails),
        durationText: runsText(p.lengthText) || null,
        artistId: null,
        albumId: null,
        albumName: null,
        isVideo: false,
        isExplicit: false
      })).filter((t) => t.videoId);
      return jsonResponse({ tracks });
    }

    if (path === "/api/stream") {
      const title = url.searchParams.get("title") || "";
      const artist = url.searchParams.get("artist") || "";
      const saavnUrl = await resolveSaavn320(title, artist);
      if (saavnUrl) {
        const proxyUrl = `/api/proxy?url=${encodeURIComponent(saavnUrl)}`;
        return jsonResponse({
          playUrl: proxyUrl,
          streamUrl: saavnUrl,
          source: "jiosaavn",
          bitrateKbps: 320,
          mimeType: "audio/mp4"
        });
      }
      return jsonResponse({ error: "Stream unavailable" }, 404);
    }

    if (path === "/api/proxy") {
      const target = url.searchParams.get("url") || "";
      if (!target.startsWith("http")) return new Response("Bad URL", { status: 400 });
      const fwdHeaders: Record<string, string> = { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" };
      const range = request.headers.get("Range");
      if (range) fwdHeaders["Range"] = range;
      const upstream = await fetch(target, { headers: fwdHeaders });
      const respHeaders = new Headers(upstream.headers);
      respHeaders.set("Access-Control-Allow-Origin", "*");
      respHeaders.set("Access-Control-Expose-Headers", "Content-Range, Accept-Ranges, Content-Length, Content-Type");
      return new Response(upstream.body, { status: upstream.status, headers: respHeaders });
    }

    if (path === "/api/lyrics") {
      const rawTitle = url.searchParams.get("title") || "";
      const rawArtist = url.searchParams.get("artist") || "";
      const duration = url.searchParams.get("duration") || "210";
      const cleanTitle = rawTitle
        .replace(/\(feat\.[^)]*\)/gi, "")
        .replace(/\(from[^)]*\)/gi, "")
        .replace(/\[[^\]]*\]/g, "")
        .replace(/\s*-\s*(lyrical|official|audio|video).*$/i, "")
        .trim();
      const cleanArtist = rawArtist.split(",")[0].trim();

      try {
        const headers = { "User-Agent": "NikListen/1.0" };
        let match: Record<string, unknown> | null = null;

        const r1 = await fetch(
          `https://lrclib.net/api/get?track_name=${encodeURIComponent(cleanTitle || rawTitle)}&artist_name=${encodeURIComponent(cleanArtist || rawArtist)}&duration=${encodeURIComponent(duration)}`,
          { headers }
        );
        if (r1.ok) {
          match = (await r1.json()) as Record<string, unknown>;
        }

        if (!match?.syncedLyrics) {
          const r2 = await fetch(
            `https://lrclib.net/api/search?track_name=${encodeURIComponent(cleanTitle || rawTitle)}&artist_name=${encodeURIComponent(cleanArtist)}`,
            { headers }
          );
          if (r2.ok) {
            const list = (await r2.json()) as Record<string, unknown>[];
            const best = list.find((x) => x.syncedLyrics) || list[0];
            if (best) match = best;
          }
        }

        if (!match?.syncedLyrics) {
          const r3 = await fetch(
            `https://lrclib.net/api/search?q=${encodeURIComponent(`${cleanTitle} ${cleanArtist}`.trim())}`,
            { headers }
          );
          if (r3.ok) {
            const list = (await r3.json()) as Record<string, unknown>[];
            const best = list.find((x) => x.syncedLyrics) || list[0];
            if (best) match = best;
          }
        }

        return jsonResponse({
          found: Boolean(match?.syncedLyrics || match?.plainLyrics),
          syncedLyrics: match?.syncedLyrics || null,
          plainLyrics: match?.plainLyrics || null,
          source: "LRCLIB"
        });
      } catch {
        return jsonResponse({ found: false, syncedLyrics: null, plainLyrics: null });
      }
    }

    if (path === "/api/radio-stations") {
      const q = url.searchParams.get("q") || "";
      const tag = url.searchParams.get("tag") || "";
      const limit = url.searchParams.get("limit") || "36";
      const p = new URLSearchParams({ limit, hidebroken: "true", order: "votes", reverse: "true" });
      if (q) p.set("name", q);
      else if (tag) p.set("tag", tag);
      for (const host of ["https://de1.api.radio-browser.info", "https://nl1.api.radio-browser.info"]) {
        try {
          const r = await fetch(`${host}/json/stations/search?${p.toString()}`, { headers: { "User-Agent": "NikListen/1.0" } });
          if (r.ok) {
            const list = (await r.json()) as Record<string, unknown>[];
            return jsonResponse({
              stations: list.filter((s) => s.url_resolved || s.url).map((s) => ({
                id: s.stationuuid,
                name: s.name,
                country: s.country,
                tags: s.tags,
                bitrate: s.bitrate,
                favicon: s.favicon || null,
                url: s.url_resolved || s.url
              }))
            });
          }
        } catch {
          continue;
        }
      }
      return jsonResponse({ stations: [] });
    }

    return env.ASSETS.fetch(request);
  }
};
