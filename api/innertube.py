"""
Nik Listen InnerTube + JioSaavn 320kbps + LRCLIB Engine
Mirrors OpenTune's OpenTuneCore/Innertube.swift, InnertubeParser.swift,
Lyrics.swift, and addons/jiosaavn.ts for browser/serverless usage.
"""
from __future__ import annotations

import base64
import html
import re
import time
import unicodedata
from typing import Any
from urllib.parse import quote, urlparse

import pyDes
import requests

WEB_REMIX_VERSION = "1.20260707.12.00"
WEB_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36"
)
MUSIC_BASE = "https://music.youtube.com/youtubei/v1"
YOUTUBE_BASE = "https://www.youtube.com/youtubei/v1"

PLAYER_CLIENTS = [
    {
        "name": "VISIONOS",
        "version": "0.1",
        "id": "101",
        "userAgent": (
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15"
        ),
        "osName": "iOS",
        "osVersion": "18.0",
        "deviceMake": "Apple",
        "deviceModel": "RealityDevice14,1",
    },
    {
        "name": "IOS",
        "version": "21.26.4",
        "id": "5",
        "userAgent": "com.google.ios.youtube/21.26.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
        "osName": "iPhone",
        "osVersion": "18.3.2.22D82",
        "deviceMake": "Apple",
        "deviceModel": "iPhone16,2",
    },
    {
        "name": "IOS",
        "version": "21.29.1",
        "id": "5",
        "userAgent": "com.google.ios.youtube/21.29.1 (iPhone16,2; U; CPU iOS 18_5 like Mac OS X;)",
        "osName": "iPhone",
        "osVersion": "18.5.22F70",
        "deviceMake": "Apple",
        "deviceModel": "iPhone16,2",
    },
    {
        "name": "ANDROID_VR",
        "version": "1.65.10",
        "id": "28",
        "userAgent": (
            "com.google.android.apps.youtube.vr.oculus/1.65.10 "
            "(Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip"
        ),
        "osName": "Android",
        "osVersion": "12L",
        "deviceMake": "Oculus",
        "deviceModel": "Quest 3",
        "androidSdkVersion": 32,
    },
]

TYPE_WORDS = {"song", "video", "album", "single", "ep", "artist", "playlist", "podcast", "episode"}
RELEASE_WORDS = {"album", "single", "ep"}
HEADER_RENDERERS = ("musicResponsiveHeaderRenderer", "musicDetailHeaderRenderer")
HEADER_CREDIT_LINES = ("straplineTextOne", "subtitle")

DURATION_RE = re.compile(r"^\d+:\d{2}(?::\d{2})?$")
YEAR_RE = re.compile(r"^\d{4}$")
TALLY_RE = re.compile(
    r"^[\d.,]+\s*[KMB]?\s+(plays|views|likes|songs|tracks|subscribers|hours?|minutes?|seconds?)\b.*$",
    re.IGNORECASE,
)
VIDEO_WORD_RE = re.compile(r"\bvideos?\b", re.IGNORECASE)

SAAVN_DES = pyDes.des(b"38346591", pyDes.ECB, b"\0\0\0\0\0\0\0\0", pad=None, padmode=pyDes.PAD_PKCS5)
VERSION_TAG_RE = re.compile(
    r"\b(remix|mix|lo-?fi|slowed|reverb|unplugged|live|acoustic|instrumental|karaoke|cover|reprise|sped up|8d)\b",
    re.IGNORECASE,
)

# Clean noise for LRCLIB lookups (mirrors TrackNameCleaner in Lyrics.swift)
CLEAN_NOISE_RE = re.compile(
    r"\s*[(\[](?:[^)\]]*\b(?:official|lyrics?|lyric video|audio|video|visuali[sz]er|mv|m/v|hd|hq|4k|remaster(?:ed)?|explicit|clean|color coded|deluxe|bonus|mono|stereo|radio edit|(?:single|album) version)\b[^)\]]*)[)\]]",
    re.IGNORECASE,
)
CLEAN_SUFFIX_RE = re.compile(
    r"\s+[-–—]\s+(?:(?:\d{4}\s+)?remaster(?:ed)?(?:\s+(?:version|\d{4}))?|radio edit|(?:single|album|mono|stereo) version|mono|stereo|bonus track|deluxe(?:\s+edition)?)\s*$",
    re.IGNORECASE,
)
CLEAN_FEAT_RE = re.compile(r"\s*[(\[]?\s*\b(?:feat\.?|ft\.?|featuring)\s.*$", re.IGNORECASE)
CLEAN_CHAN_RE = re.compile(r"\s*(?:VEVO|- Topic|Official|Music)$", re.IGNORECASE)


def _runs_text(obj: Any) -> str:
    if not isinstance(obj, dict):
        return ""
    runs = obj.get("runs")
    if isinstance(runs, list):
        return "".join(str(r.get("text", "")) for r in runs if isinstance(r, dict))
    simple = obj.get("simpleText")
    return str(simple) if isinstance(simple, str) else ""


def _first_run_text(obj: Any) -> str | None:
    if not isinstance(obj, dict):
        return None
    runs = obj.get("runs")
    if isinstance(runs, list) and runs and isinstance(runs[0], dict):
        t = runs[0].get("text")
        if isinstance(t, str) and t:
            return t
    simple = obj.get("simpleText")
    return str(simple) if isinstance(simple, str) and simple else None


def _best_thumbnail(thumbnails: Any, size: int = 1080) -> str | None:
    if not isinstance(thumbnails, list) or not thumbnails:
        return None
    best = max(
        (t for t in thumbnails if isinstance(t, dict) and isinstance(t.get("url"), str)),
        key=lambda t: (int(t.get("width", 0)) * int(t.get("height", 0))),
        default=None,
    )
    if not best:
        return None
    url = str(best["url"])
    if url.startswith("//"):
        url = "https:" + url
    if ("googleusercontent.com" in url or "ggpht.com" in url) and "=" in url:
        base = url.rsplit("=", 1)[0]
        return f"{base}=w{size}-h{size}-l95-rj"
    if "i.ytimg.com" in url or "img.youtube.com" in url:
        for low in ("/default.jpg", "/mqdefault.jpg", "/hqdefault.jpg"):
            if low in url:
                return url.replace(low, "/hq720.jpg")
    return url


def _is_not_square(thumbnails: Any) -> bool:
    if not isinstance(thumbnails, list) or not thumbnails:
        return False
    best = max(
        (t for t in thumbnails if isinstance(t, dict)),
        key=lambda t: int(t.get("width", 0)),
        default=None,
    )
    if not best:
        return False
    w = int(best.get("width", 0))
    h = int(best.get("height", 0))
    return w > 0 and h > 0 and w > h * 1.25


def _has_explicit_badge(node: Any) -> bool:
    return bool(_collect(node, "musicInlineBadgeRenderer"))


def _collect(node: Any, key: str) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    stack = [node]
    while stack:
        cur = stack.pop()
        if isinstance(cur, dict):
            val = cur.get(key)
            if isinstance(val, dict):
                out.append(val)
            # push children in reverse so pop preserves document order
            children = list(cur.values())
            for child in reversed(children):
                if isinstance(child, (dict, list)):
                    stack.append(child)
        elif isinstance(cur, list):
            for child in reversed(cur):
                if isinstance(child, (dict, list)):
                    stack.append(child)
    return out


def _credits_of(runs: list[Any]) -> dict[str, str | None]:
    credits: dict[str, str | None] = {"artistId": None, "artistName": None, "albumId": None, "albumName": None}
    for run in runs:
        if not isinstance(run, dict):
            continue
        browse = (run.get("navigationEndpoint") or {}).get("browseEndpoint") or {}
        bid = browse.get("browseId")
        if not isinstance(bid, str):
            continue
        page_type = (
            ((browse.get("browseEndpointContextSupportedConfigs") or {}).get("browseEndpointContextMusicConfig") or {}).get("pageType")
            or ""
        )
        if "ARTIST" in page_type and not credits["artistId"]:
            credits["artistId"] = bid
            credits["artistName"] = run.get("text")
        elif "ALBUM" in page_type and not credits["albumId"]:
            credits["albumId"] = bid
            credits["albumName"] = run.get("text")
    return credits


def _row_video_id(r: dict[str, Any]) -> str | None:
    vid = (r.get("playlistItemData") or {}).get("videoId")
    if isinstance(vid, str) and vid:
        return vid
    vid = (
        ((((r.get("overlay") or {}).get("musicItemThumbnailOverlayRenderer") or {}).get("content") or {}).get("musicPlayButtonRenderer") or {})
        .get("playNavigationEndpoint", {})
        .get("watchEndpoint", {})
        .get("videoId")
    )
    return vid if isinstance(vid, str) and vid else None


def _page_credit(root: dict[str, Any]) -> dict[str, str | None]:
    header = None
    for name in HEADER_RENDERERS:
        found = _collect(root, name)
        if found:
            header = found[0]
            break
    if not header:
        return {"artistId": None, "artistName": None, "albumId": None, "albumName": None}
    lines = [(header.get(k) or {}).get("runs") or [] for k in HEADER_CREDIT_LINES]
    parts: list[str] = []
    for line in lines:
        joined = "".join(str(r.get("text", "")) for r in line if isinstance(r, dict))
        parts.extend(p.strip() for p in joined.split("•") if p.strip())
    if not any(p.lower() in RELEASE_WORDS for p in parts):
        return {"artistId": None, "artistName": None, "albumId": None, "albumName": None}
    credits = _credits_of([r for line in lines for r in line])
    if credits["artistName"]:
        return credits
    for p in parts:
        if (
            p.lower() not in TYPE_WORDS
            and not TALLY_RE.match(p)
            and not YEAR_RE.match(p)
            and not DURATION_RE.match(p)
        ):
            credits["artistName"] = p
            break
    return credits


def _artist_from_subtitle(subtitle: str) -> str:
    parts = [p.strip() for p in subtitle.split("•") if p.strip()]
    for p in parts:
        if p.lower() not in TYPE_WORDS and not TALLY_RE.match(p) and not DURATION_RE.match(p):
            return p
    return subtitle or "Unknown artist"


def _responsive_list_item(renderer: dict[str, Any] | None, fallback: dict[str, str | None] | None = None) -> dict[str, Any] | None:
    if not isinstance(renderer, dict):
        return None
    video_id = _row_video_id(renderer)
    if not video_id:
        return None
    columns = renderer.get("flexColumns") or []
    title = _runs_text(((columns[0] if len(columns) > 0 else {}) or {}).get("musicResponsiveListItemFlexColumnRenderer", {}).get("text"))
    if not title:
        return None
    subtitle = _runs_text(((columns[1] if len(columns) > 1 else {}) or {}).get("musicResponsiveListItemFlexColumnRenderer", {}).get("text"))
    parts = [p.strip() for p in subtitle.split("•") if p.strip()]
    runtime = parts[-1] if parts and DURATION_RE.match(parts[-1]) else None
    if not runtime:
        for col in renderer.get("fixedColumns") or []:
            t = _runs_text((col or {}).get("musicResponsiveListItemFixedColumnRenderer", {}).get("text"))
            if DURATION_RE.match(t):
                runtime = t
                break
    row_type = next((p.lower() for p in parts if p.lower() in TYPE_WORDS), None)
    artist = next(
        (p for p in parts if not DURATION_RE.match(p) and p.lower() not in TYPE_WORDS and not TALLY_RE.match(p)),
        None,
    )
    all_runs = []
    for col in columns:
        runs = (col or {}).get("musicResponsiveListItemFlexColumnRenderer", {}).get("text", {}).get("runs")
        if isinstance(runs, list):
            all_runs.extend(runs)
    credits = _credits_of(all_runs)
    thumbs = ((renderer.get("thumbnail") or {}).get("musicThumbnailRenderer") or {}).get("thumbnail", {}).get("thumbnails") or []
    fb = fallback or {}
    return {
        "videoId": video_id,
        "title": title,
        "artist": credits.get("artistName") or artist or fb.get("artistName") or "Unknown artist",
        "thumbnailUrl": _best_thumbnail(thumbs),
        "durationText": runtime,
        "artistId": credits.get("artistId") or fb.get("artistId"),
        "albumId": credits.get("albumId") or fb.get("albumId"),
        "albumName": credits.get("albumName") or fb.get("albumName"),
        "isVideo": row_type == "video" or _is_not_square(thumbs),
        "isExplicit": _has_explicit_badge(renderer),
    }


def _page_type_of(page_type: str) -> str:
    if "ALBUM" in page_type:
        return "album"
    if "ARTIST" in page_type:
        return "artist"
    if "PLAYLIST" in page_type:
        return "playlist"
    return "other"


def _browse_item(renderer: dict[str, Any]) -> dict[str, Any] | None:
    browse = (renderer.get("navigationEndpoint") or {}).get("browseEndpoint") or {}
    browse_id = browse.get("browseId")
    if not isinstance(browse_id, str) or not browse_id:
        return None
    page_type = (
        ((browse.get("browseEndpointContextSupportedConfigs") or {}).get("browseEndpointContextMusicConfig") or {}).get("pageType")
        or ""
    )
    columns = renderer.get("flexColumns") or []
    title = _runs_text(((columns[0] if len(columns) > 0 else {}) or {}).get("musicResponsiveListItemFlexColumnRenderer", {}).get("text"))
    if not title:
        return None
    subtitle = _runs_text(((columns[1] if len(columns) > 1 else {}) or {}).get("musicResponsiveListItemFlexColumnRenderer", {}).get("text"))
    if VIDEO_WORD_RE.search(title) or VIDEO_WORD_RE.search(subtitle):
        return None
    thumbs = ((renderer.get("thumbnail") or {}).get("musicThumbnailRenderer") or {}).get("thumbnail", {}).get("thumbnails") or []
    return {
        "browseId": browse_id,
        "title": title,
        "subtitle": subtitle,
        "thumbnailUrl": _best_thumbnail(thumbs),
        "type": _page_type_of(page_type),
        "explicit": _has_explicit_badge(renderer),
    }


def _two_row_item(renderer: dict[str, Any] | None) -> dict[str, Any] | None:
    if not isinstance(renderer, dict):
        return None
    title = _runs_text(renderer.get("title"))
    if not title:
        return None
    endpoint = renderer.get("navigationEndpoint") or {}
    browse_id = (endpoint.get("browseEndpoint") or {}).get("browseId")
    video_id = (endpoint.get("watchEndpoint") or {}).get("videoId")
    if not video_id and isinstance(browse_id, str) and browse_id.startswith("MPED"):
        video_id = browse_id[4:]
    resolved = None if (isinstance(browse_id, str) and browse_id.startswith("MPED")) else browse_id
    thumbs = ((renderer.get("thumbnailRenderer") or {}).get("musicThumbnailRenderer") or {}).get("thumbnail", {}).get("thumbnails") or []
    subtitle = _runs_text(renderer.get("subtitle"))
    if not resolved and video_id and _is_not_square(thumbs):
        return None
    if isinstance(resolved, str) and not any(resolved.startswith(p) for p in ("VL", "PL", "MPRE", "UC")):
        if VIDEO_WORD_RE.search(title) or VIDEO_WORD_RE.search(subtitle):
            return None
    if not resolved and not video_id:
        return None
    item: dict[str, Any] = {
        "title": title,
        "subtitle": subtitle,
        "thumbnailUrl": _best_thumbnail(thumbs),
        "videoId": video_id,
        "browseId": resolved,
        "explicit": bool(renderer.get("subtitleBadges")) and _has_explicit_badge(renderer.get("subtitleBadges")),
    }
    if video_id:
        item["artist"] = _artist_from_subtitle(subtitle)
    return item


def _parse_shelves_from_contents(sections: list[Any]) -> list[dict[str, Any]]:
    shelves: list[dict[str, Any]] = []
    for section in sections:
        if not isinstance(section, dict):
            continue
        if "musicCarouselShelfRenderer" in section:
            carousel = section["musicCarouselShelfRenderer"]
            header = (carousel.get("header") or {}).get("musicCarouselShelfBasicHeaderRenderer") or {}
            title = _runs_text(header.get("title")) or "For you"
            if VIDEO_WORD_RE.search(title):
                continue
            items = []
            for entry in carousel.get("contents") or []:
                if not isinstance(entry, dict):
                    continue
                if "musicTwoRowItemRenderer" in entry:
                    it = _two_row_item(entry["musicTwoRowItemRenderer"])
                    if it:
                        items.append(it)
                elif "musicResponsiveListItemRenderer" in entry:
                    r = entry["musicResponsiveListItemRenderer"]
                    song = _responsive_list_item(r)
                    if song and not song["isVideo"]:
                        items.append(
                            {
                                "title": song["title"],
                                "subtitle": song["artist"],
                                "thumbnailUrl": song["thumbnailUrl"],
                                "videoId": song["videoId"],
                                "browseId": None,
                                "explicit": song["isExplicit"],
                                "song": song,
                            }
                        )
                    else:
                        b = _browse_item(r)
                        if b and b["type"] == "artist":
                            items.append(
                                {
                                    "title": b["title"],
                                    "subtitle": b["subtitle"],
                                    "thumbnailUrl": b["thumbnailUrl"],
                                    "videoId": None,
                                    "browseId": b["browseId"],
                                    "explicit": False,
                                }
                            )
            if items:
                shelves.append(
                    {
                        "title": title,
                        "strapline": _runs_text(header.get("strapline")),
                        "items": items,
                    }
                )
        elif "musicShelfRenderer" in section:
            shelf = section["musicShelfRenderer"]
            title = _runs_text(shelf.get("title")) or "For you"
            if VIDEO_WORD_RE.search(title):
                continue
            items = []
            for entry in shelf.get("contents") or []:
                song = _responsive_list_item((entry or {}).get("musicResponsiveListItemRenderer"))
                if song and not song["isVideo"]:
                    items.append(
                        {
                            "title": song["title"],
                            "subtitle": song["artist"],
                            "thumbnailUrl": song["thumbnailUrl"],
                            "videoId": song["videoId"],
                            "browseId": None,
                            "explicit": song["isExplicit"],
                            "song": song,
                        }
                    )
            if items:
                shelves.append({"title": title, "strapline": "", "items": items})
    return shelves


class InnertubeClient:
    def __init__(self, language: str = "en", region: str = "IN") -> None:
        self.session = requests.Session()
        self.visitor_data: str | None = None
        self.language = language
        self.region = region

    def _post_music(self, endpoint: str, extras: dict[str, Any], params: dict[str, str] | None = None) -> dict[str, Any]:
        client: dict[str, Any] = {
            "clientName": "WEB_REMIX",
            "clientVersion": WEB_REMIX_VERSION,
            "hl": self.language,
            "gl": self.region,
        }
        if self.visitor_data:
            client["visitorData"] = self.visitor_data
        body = {**extras, "context": {"client": client, "user": {"lockedSafetyMode": False}}}
        headers = {
            "Origin": "https://music.youtube.com",
            "Referer": "https://music.youtube.com/",
            "X-Origin": "https://music.youtube.com",
            "User-Agent": WEB_USER_AGENT,
            "X-YouTube-Client-Name": "67",
            "X-YouTube-Client-Version": WEB_REMIX_VERSION,
            "Accept-Language": f"{self.language}-{self.region},{self.language};q=0.9",
        }
        if self.visitor_data:
            headers["X-Goog-Visitor-Id"] = self.visitor_data
        query = {"prettyPrint": "false"}
        if params:
            query.update(params)
        resp = self.session.post(f"{MUSIC_BASE}/{endpoint}", params=query, json=body, headers=headers, timeout=15)
        resp.raise_for_status()
        data = resp.json()
        if not self.visitor_data:
            vd = (data.get("responseContext") or {}).get("visitorData")
            if isinstance(vd, str) and vd:
                self.visitor_data = vd
        return data

    def _post_player(self, video_id: str, client_cfg: dict[str, Any]) -> dict[str, Any]:
        c: dict[str, Any] = {
            "clientName": client_cfg["name"],
            "clientVersion": client_cfg["version"],
            "hl": self.language,
            "gl": self.region,
        }
        for key in ("osName", "osVersion", "deviceMake", "deviceModel", "androidSdkVersion"):
            if key in client_cfg:
                c[key] = client_cfg[key]
        if self.visitor_data:
            c["visitorData"] = self.visitor_data
        body = {
            "context": {"client": c},
            "videoId": video_id,
            "contentCheckOk": True,
            "racyCheckOk": True,
        }
        headers = {
            "User-Agent": client_cfg["userAgent"],
            "X-YouTube-Client-Name": client_cfg["id"],
            "X-YouTube-Client-Version": client_cfg["version"],
        }
        if self.visitor_data:
            headers["X-Goog-Visitor-Id"] = self.visitor_data
        resp = self.session.post(
            f"{YOUTUBE_BASE}/player", params={"prettyPrint": "false"}, json=body, headers=headers, timeout=10
        )
        resp.raise_for_status()
        return resp.json()

    def home(self, continuation: str | None = None) -> dict[str, Any]:
        if continuation:
            raw = self._post_music(
                "browse",
                {"continuation": continuation},
                params={"ctoken": continuation, "continuation": continuation, "type": "next"},
            )
            carousels = _collect(raw, "musicCarouselShelfRenderer")
            shelves = _parse_shelves_from_contents([{"musicCarouselShelfRenderer": c} for c in carousels])
            sec_cont = (raw.get("continuationContents") or {}).get("sectionListContinuation") or {}
        else:
            tollywood_shelves: list[dict[str, Any]] = []
            try:
                t_hits = self.search("Tollywood Telugu latest hit songs")
                t_tracks = t_hits.get("tracks") or []
                if t_tracks:
                    tollywood_shelves.append(
                        {
                            "title": "Tollywood Top Hits",
                            "items": [
                                {
                                    "title": s["title"],
                                    "subtitle": s["artist"],
                                    "thumbnailUrl": s["thumbnailUrl"],
                                    "videoId": s["videoId"],
                                    "browseId": None,
                                    "explicit": s.get("isExplicit", False),
                                    "song": s,
                                }
                                for s in t_tracks[:12]
                            ],
                        }
                    )
                t_pl = self.search("Tollywood Telugu hit playlists")
                t_playlists = [
                    b
                    for b in (t_pl.get("browse") or [])
                    if b.get("type") in ("playlist", "album") and b.get("browseId")
                ]
                if t_playlists:
                    tollywood_shelves.append(
                        {
                            "title": "Tollywood Playlists",
                            "items": [
                                {
                                    "title": b["title"],
                                    "subtitle": b.get("subtitle") or "Tollywood Playlist",
                                    "thumbnailUrl": b.get("thumbnailUrl"),
                                    "videoId": None,
                                    "browseId": b["browseId"],
                                    "explicit": False,
                                    "song": None,
                                }
                                for b in t_playlists[:12]
                            ],
                        }
                    )
                t_mass = self.search("Telugu mass melody trending songs")
                m_tracks = t_mass.get("tracks") or []
                if m_tracks:
                    tollywood_shelves.append(
                        {
                            "title": "Telugu Mass & Melody",
                            "items": [
                                {
                                    "title": s["title"],
                                    "subtitle": s["artist"],
                                    "thumbnailUrl": s["thumbnailUrl"],
                                    "videoId": s["videoId"],
                                    "browseId": None,
                                    "explicit": s.get("isExplicit", False),
                                    "song": s,
                                }
                                for s in m_tracks[:12]
                            ],
                        }
                    )
            except Exception:  # noqa: BLE001
                pass

            raw = self._post_music("browse", {"browseId": "FEmusic_home"})
            tab = ((raw.get("contents") or {}).get("singleColumnBrowseResultsRenderer") or {}).get("tabs") or [{}]
            sec_cont = (tab[0].get("tabRenderer") or {}).get("content", {}).get("sectionListRenderer") or {}
            shelves = tollywood_shelves + _parse_shelves_from_contents(sec_cont.get("contents") or [])
        next_token = None
        conts = sec_cont.get("continuations") or []
        if conts and isinstance(conts[0], dict):
            next_token = (conts[0].get("nextContinuationData") or {}).get("continuation")
        return {"shelves": shelves, "continuation": next_token}

    def explore(self) -> dict[str, Any]:
        raw = self._post_music("browse", {"browseId": "FEmusic_explore"})
        tab = ((raw.get("contents") or {}).get("singleColumnBrowseResultsRenderer") or {}).get("tabs") or [{}]
        sec = (tab[0].get("tabRenderer") or {}).get("content", {}).get("sectionListRenderer") or {}
        shelves = _parse_shelves_from_contents(sec.get("contents") or [])
        moods = []
        for nav in _collect(raw, "musicNavigationButtonRenderer"):
            title = _runs_text(nav.get("buttonText"))
            browse = (nav.get("clickCommand") or {}).get("browseEndpoint") or {}
            bid = browse.get("browseId")
            params = browse.get("params")
            color = ((nav.get("solid") or {}).get("leftStripeColor"))
            if title and bid:
                moods.append({"title": title, "browseId": bid, "params": params, "color": color})
        return {"shelves": shelves, "moods": moods}

    def search(self, query: str) -> dict[str, Any]:
        raw = self._post_music("search", {"query": query})
        seen_v: set[str] = set()
        seen_b: set[str] = set()
        top_result: dict[str, Any] | None = None
        tracks: list[dict[str, Any]] = []
        browse_items: list[dict[str, Any]] = []

        cards = _collect(raw, "musicCardShelfRenderer")
        for card in cards:
            vid = ((card.get("onTap") or {}).get("watchEndpoint") or {}).get("videoId")
            title = _runs_text(card.get("title"))
            if vid and title:
                runs = (card.get("subtitle") or {}).get("runs") or []
                sub = "".join(str(r.get("text", "")) for r in runs if isinstance(r, dict))
                parts = [p.strip() for p in sub.split("•") if p.strip()]
                credits = _credits_of(runs)
                artist = credits.get("artistName") or next(
                    (p for p in parts if not DURATION_RE.match(p) and p.lower() not in TYPE_WORDS and not TALLY_RE.match(p)),
                    "Unknown artist",
                )
                thumbs = ((card.get("thumbnail") or {}).get("musicThumbnailRenderer") or {}).get("thumbnail", {}).get("thumbnails") or []
                song = {
                    "videoId": vid,
                    "title": title,
                    "artist": artist,
                    "thumbnailUrl": _best_thumbnail(thumbs),
                    "durationText": parts[-1] if parts and DURATION_RE.match(parts[-1]) else None,
                    "artistId": credits.get("artistId"),
                    "albumId": credits.get("albumId"),
                    "albumName": credits.get("albumName"),
                    "isVideo": _is_not_square(thumbs),
                    "isExplicit": _has_explicit_badge(card.get("subtitleBadges")),
                }
                if not song["isVideo"] and vid not in seen_v:
                    seen_v.add(vid)
                    top_result = {"kind": "track", **song}
            else:
                browse = (card.get("onTap") or {}).get("browseEndpoint") or {}
                bid = browse.get("browseId")
                if bid and title and bid not in seen_b:
                    page_type = ((browse.get("browseEndpointContextSupportedConfigs") or {}).get("browseEndpointContextMusicConfig") or {}).get("pageType") or ""
                    thumbs = ((card.get("thumbnail") or {}).get("musicThumbnailRenderer") or {}).get("thumbnail", {}).get("thumbnails") or []
                    seen_b.add(bid)
                    item = {
                        "kind": "browse",
                        "browseId": bid,
                        "title": title,
                        "subtitle": _runs_text(card.get("subtitle")),
                        "thumbnailUrl": _best_thumbnail(thumbs),
                        "type": _page_type_of(page_type),
                    }
                    if not top_result:
                        top_result = item
                    else:
                        browse_items.append(item)

        for row in _collect(raw, "musicResponsiveListItemRenderer"):
            b = _browse_item(row)
            if b:
                if b["browseId"] not in seen_b:
                    seen_b.add(b["browseId"])
                    browse_items.append(b)
            else:
                song = _responsive_list_item(row)
                if song and not song["isVideo"] and song["videoId"] not in seen_v:
                    seen_v.add(song["videoId"])
                    tracks.append(song)

        return {"topResult": top_result, "tracks": tracks, "browse": browse_items}

    def suggestions(self, q: str) -> list[str]:
        raw = self._post_music("music/get_search_suggestions", {"input": q})
        out: list[str] = []
        seen: set[str] = set()
        for r in _collect(raw, "searchSuggestionRenderer"):
            text = (r.get("navigationEndpoint") or {}).get("searchEndpoint", {}).get("query") or _runs_text(r.get("suggestion"))
            if text and text not in seen:
                seen.add(text)
                out.append(text)
        return out

    def collection(self, browse_id: str) -> dict[str, Any]:
        raw = self._post_music("browse", {"browseId": browse_id})
        header = None
        for name in HEADER_RENDERERS:
            found = _collect(raw, name)
            if found:
                header = found[0]
                break
        title = _runs_text((header or {}).get("title"))
        subs: list[str] = []
        for k in HEADER_CREDIT_LINES:
            t = _runs_text((header or {}).get(k))
            if t and t not in subs:
                subs.append(t)
        thumb = None
        if header:
            mr = _collect(header, "musicThumbnailRenderer")
            if mr:
                thumb = _best_thumbnail((mr[0].get("thumbnail") or {}).get("thumbnails"), 600)
        desc_nodes = _collect(raw, "musicDescriptionShelfRenderer")
        description = _runs_text(desc_nodes[0].get("description")) if desc_nodes else _runs_text((header or {}).get("description"))

        credit = _page_credit(raw)
        seen: set[str] = set()
        songs: list[dict[str, Any]] = []
        sec = ((raw.get("contents") or {}).get("twoColumnBrowseResultsRenderer") or {}).get("secondaryContents") or raw
        playlist_shelves = _collect(sec, "musicPlaylistShelfRenderer")
        search_root = playlist_shelves[0] if playlist_shelves else raw
        for row in _collect(search_root, "musicResponsiveListItemRenderer"):
            s = _responsive_list_item(row, fallback=credit)
            if s and s["videoId"] not in seen:
                seen.add(s["videoId"])
                songs.append(s)

        return {
            "browseId": browse_id,
            "title": title,
            "subtitle": " • ".join(subs),
            "thumbnailUrl": thumb,
            "description": description or None,
            "songs": songs,
        }

    def artist(self, browse_id: str) -> dict[str, Any]:
        raw = self._post_music("browse", {"browseId": browse_id})
        header = raw.get("header") or {}
        immersive = header.get("musicImmersiveHeaderRenderer") or header.get("musicVisualHeaderRenderer") or {}
        name = _runs_text(immersive.get("title"))
        thumb_renderer = ((immersive.get("thumbnail") or immersive.get("foregroundThumbnail") or {}).get("musicThumbnailRenderer"))
        if not thumb_renderer:
            found = _collect(header, "musicThumbnailRenderer")
            thumb_renderer = found[0] if found else {}
        thumb = _best_thumbnail((thumb_renderer.get("thumbnail") or {}).get("thumbnails"), 720)
        desc_nodes = _collect(raw, "musicDescriptionShelfRenderer")
        description = _runs_text(desc_nodes[0].get("description")) if desc_nodes else _runs_text(immersive.get("description"))
        b2 = (immersive.get("subscriptionButton2") or {}).get("subscribeButtonRenderer") or {}
        b1 = (immersive.get("subscriptionButton") or {}).get("subscribeButtonRenderer") or {}
        subs_text = (
            _first_run_text(b2.get("subscriberCountWithSubscribeText"))
            or _first_run_text(b1.get("longSubscriberCountText"))
            or _first_run_text(b1.get("shortSubscriberCountText"))
        )
        monthly = _first_run_text(immersive.get("monthlyListenerCount"))

        tab = ((raw.get("contents") or {}).get("singleColumnBrowseResultsRenderer") or {}).get("tabs") or [{}]
        sections = (tab[0].get("tabRenderer") or {}).get("content", {}).get("sectionListRenderer", {}).get("contents") or []
        credit = {"artistId": browse_id, "artistName": name}
        songs: list[dict[str, Any]] = []
        shelves: list[dict[str, Any]] = []
        for sec in sections:
            if not isinstance(sec, dict):
                continue
            if "musicShelfRenderer" in sec:
                for row in sec["musicShelfRenderer"].get("contents") or []:
                    s = _responsive_list_item((row or {}).get("musicResponsiveListItemRenderer"), fallback=credit)
                    if s:
                        songs.append(s)
            elif "musicCarouselShelfRenderer" in sec:
                car = sec["musicCarouselShelfRenderer"]
                h = (car.get("header") or {}).get("musicCarouselShelfBasicHeaderRenderer") or {}
                t = _runs_text(h.get("title"))
                if not t or VIDEO_WORD_RE.search(t):
                    continue
                items = [
                    it
                    for it in (_two_row_item((c or {}).get("musicTwoRowItemRenderer")) for c in car.get("contents") or [])
                    if it and it.get("browseId")
                ]
                if items:
                    shelves.append({"title": t, "items": items})

        return {
            "browseId": browse_id,
            "name": name,
            "thumbnailUrl": thumb,
            "description": description or None,
            "subscriberCountText": subs_text,
            "monthlyListenerCount": monthly,
            "songs": songs,
            "shelves": shelves,
        }

    def radio(self, video_id: str) -> list[dict[str, Any]]:
        raw = self._post_music("next", {"videoId": video_id, "playlistId": f"RDAMVM{video_id}", "isAudioOnly": True})
        seen: set[str] = set()
        out: list[dict[str, Any]] = []
        for r in _collect(raw, "playlistPanelVideoRenderer"):
            vid = r.get("videoId")
            title = _runs_text(r.get("title"))
            if not vid or not title or vid in seen:
                continue
            seen.add(vid)
            runs = (r.get("longBylineText") or {}).get("runs") or []
            byline = [str(x.get("text", "")) for x in runs if isinstance(x, dict)]
            artist = "".join(byline).split("•")[0].strip()
            credits = _credits_of(runs)
            out.append(
                {
                    "videoId": vid,
                    "title": title,
                    "artist": credits.get("artistName") or artist or "Unknown artist",
                    "thumbnailUrl": _best_thumbnail((r.get("thumbnail") or {}).get("thumbnails")),
                    "durationText": _runs_text(r.get("lengthText")) or None,
                    "artistId": credits.get("artistId"),
                    "albumId": credits.get("albumId"),
                    "albumName": credits.get("albumName"),
                    "isVideo": any("views" in b.lower() for b in byline),
                    "isExplicit": _has_explicit_badge(r),
                }
            )
        return out

    def _ensure_visitor(self) -> None:
        # A /player call with no visitor id is far more likely to get YouTube's
        # "Sign in to confirm you're not a bot"; a fresh serverless instance has none yet.
        if self.visitor_data:
            return
        try:
            self._post_music("music/get_search_suggestions", {"input": ""})
        except Exception:  # noqa: BLE001
            pass

    def stream(self, video_id: str) -> dict[str, Any]:
        self._ensure_visitor()
        last_err = "No playable audio stream found"
        for client_cfg in PLAYER_CLIENTS:
            try:
                raw = self._post_player(video_id, client_cfg)
                playability = raw.get("playabilityStatus") or {}
                if playability.get("status") != "OK":
                    last_err = playability.get("reason") or playability.get("status") or last_err
                    continue
                sdata = raw.get("streamingData") or {}
                formats = [
                    f
                    for f in sdata.get("adaptiveFormats") or []
                    if isinstance(f, dict) and isinstance(f.get("url"), str) and str(f.get("mimeType", "")).startswith("audio/")
                ]
                # Prefer audio/mp4 (AAC) or high bitrate opus/webm
                aac = [f for f in formats if str(f.get("mimeType", "")).startswith("audio/mp4")]
                chosen = max(aac or formats, key=lambda f: int(f.get("bitrate", 0)), default=None)
                if chosen:
                    loudness = ((raw.get("playerConfig") or {}).get("audioConfig") or {}).get("loudnessDb")
                    length_s = (raw.get("videoDetails") or {}).get("lengthSeconds")
                    return {
                        "videoId": video_id,
                        "url": chosen["url"],
                        "userAgent": client_cfg["userAgent"],
                        "mimeType": chosen.get("mimeType"),
                        "bitrate": chosen.get("bitrate"),
                        "loudnessDb": loudness,
                        "durationMs": int(length_s) * 1000 if str(length_s).isdigit() else None,
                        "client": client_cfg["name"],
                    }
            except Exception as exc:  # noqa: BLE001
                last_err = str(exc)
        raise RuntimeError(last_err)


# ---- JioSaavn 320kbps addon (mirrors addons/jiosaavn.ts) ----

def _plain(text: str) -> str:
    unesc = html.unescape(text)
    norm = "".join(ch for ch in unicodedata.normalize("NFKD", unesc) if not unicodedata.combining(ch))
    cleaned = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", norm.lower())
    cleaned = re.sub(r"\s[-–]\s.*$", " ", cleaned)
    return re.sub(r"[^\w]+", " ", cleaned).strip()


def _versions(title: str) -> str:
    return ",".join(sorted({m.group(1).replace("-", "") for m in VERSION_TAG_RE.finditer(html.unescape(title).lower())}))


def _decrypt_saavn_url(enc: str) -> str | None:
    try:
        raw = SAAVN_DES.decrypt(base64.b64decode(enc.strip())).decode("utf-8", errors="ignore")
        parsed = urlparse(raw.strip())
        if parsed.scheme not in ("http", "https"):
            return None
        if parsed.hostname != "saavncdn.com" and not (parsed.hostname or "").endswith(".saavncdn.com"):
            return None
        path = re.sub(r"_(48|96|160|320)\.mp4$", "_320.mp4", parsed.path, flags=re.IGNORECASE)
        return f"https://{parsed.netloc}{path}"
    except Exception:
        return None


def _saavn_search(q: str) -> list[dict[str, Any]]:
    resp = requests.get(
        "https://www.jiosaavn.com/api.php",
        params={
            "__call": "search.getResults",
            "_format": "json",
            "_marker": "0",
            "ctx": "android",
            "api_version": "4",
            "n": "10",
            "q": q,
        },
        headers={"User-Agent": "Mozilla/5.0"},
        timeout=6,
    )
    if not resp.ok:
        return []
    return resp.json().get("results") or []


def find_saavn_320(title: str, artist: str, duration_sec: int, strict: bool = True) -> dict[str, Any] | None:
    """strict=False is the second try: length, credits and spacing needn't match ("ButtaBomma" is
    "Butta Bomma"), the title alone is searched too, and 160 kbps will do where there's no 320."""
    if not title:
        return None
    ct, ca = clean_track_meta(title, artist)
    wanted_title = _plain(ct)
    wanted_tight = wanted_title.replace(" ", "")
    wanted_ver = _versions(ct)
    is_video_upload = bool(VIDEO_WORD_RE.search(title))
    max_delta = 30 if is_video_upload else 6
    asked_people = [_plain(p) for p in re.split(r",|&| x | feat\.? | featuring | ft\.? | and ", artist, flags=re.IGNORECASE) if _plain(p)]
    queries = [f"{ct} {ca}".strip()] if strict else [f"{ct} {ca}".strip(), ct]
    seen: set[str] = set()
    for q in queries:
        for r in _saavn_search(q):
            rid = str(r.get("id") or "")
            if rid in seen:
                continue
            seen.add(rid)
            info = r.get("more_info") or {}
            has_320 = str(info.get("320kbps", "")).lower() == "true"
            if strict and not has_320:
                continue
            try:
                dur = float(info.get("duration") or 0)
            except (TypeError, ValueError):
                continue
            if strict and duration_sec > 0 and abs(dur - duration_sec) > max_delta:
                continue
            rtitle = str(r.get("title") or "")
            if _versions(rtitle) != wanted_ver:
                continue
            if strict:
                if _plain(rtitle) != wanted_title:
                    continue
            elif _plain(rtitle).replace(" ", "") != wanted_tight:
                continue
            if strict:
                amap = info.get("artistMap") or {}
                credited = set()
                for field in ("primary_artists", "featured_artists", "artists"):
                    for entry in amap.get(field) or []:
                        name = _plain(str((entry or {}).get("name") or ""))
                        if name:
                            credited.add(name)
                if asked_people and not any(p in credited for p in asked_people):
                    continue
            enc = info.get("encrypted_media_url")
            url = _decrypt_saavn_url(enc) if enc else None
            if url:
                kbps = 320 if has_320 else 160
                if not has_320:
                    url = url.replace("_320.mp4", "_160.mp4")
                return {"url": url, "kbps": kbps, "title": html.unescape(rtitle)}
    return None


# ---- LRCLIB Lyrics (mirrors Lyrics.swift TrackNameCleaner) ----

def clean_track_meta(title: str, artist: str) -> tuple[str, str]:
    t = CLEAN_SUFFIX_RE.sub("", CLEAN_NOISE_RE.sub("", title))
    a = CLEAN_CHAN_RE.sub("", artist.strip()).strip()
    if " - " in t:
        left, right = t.split(" - ", 1)
        lk = re.sub(r"[^a-z0-9]", "", left.lower())
        ak = re.sub(r"[^a-z0-9]", "", a.lower())
        if lk and ak and (lk in ak or ak in lk):
            t = right
    t = CLEAN_FEAT_RE.sub("", t).strip(" -–—\t\n ")
    a = CLEAN_FEAT_RE.sub("", re.split(r"\s*(?:,|&|/|\band\b|x)\s*", a, maxsplit=1, flags=re.IGNORECASE)[0]).strip()
    return t or title.strip(), a or artist.strip()


def fetch_lrclib_lyrics(title: str, artist: str, album: str | None = None, duration_sec: int = 0) -> dict[str, Any]:
    ct, ca = clean_track_meta(title, artist)
    params: dict[str, Any] = {"track_name": ct, "artist_name": ca}
    if album:
        params["album_name"] = album
    if duration_sec > 0:
        params["duration"] = str(duration_sec)
    resp = requests.get(
        "https://lrclib.net/api/get",
        params=params,
        headers={"User-Agent": "NikListen/1.0 (https://github.com/nik-listen)"},
        timeout=8,
    )
    data = resp.json() if resp.ok else None
    if not data or (not data.get("syncedLyrics") and not data.get("plainLyrics")):
        sresp = requests.get(
            "https://lrclib.net/api/search",
            params={"track_name": ct, "artist_name": ca},
            headers={"User-Agent": "NikListen/1.0"},
            timeout=8,
        )
        candidates = sresp.json() if sresp.ok and isinstance(sresp.json(), list) else []
        if duration_sec > 0 and candidates:
            candidates = sorted(
                candidates,
                key=lambda item: abs(float(item.get("duration") or duration_sec) - duration_sec),
            )
        data = next((c for c in candidates if c.get("syncedLyrics") or c.get("plainLyrics")), None)
    if not data:
        return {"found": False, "syncedLyrics": None, "plainLyrics": None, "source": "LRCLIB"}
    return {
        "found": True,
        "syncedLyrics": data.get("syncedLyrics"),
        "plainLyrics": data.get("plainLyrics"),
        "trackName": data.get("trackName"),
        "artistName": data.get("artistName"),
        "source": "LRCLIB",
    }
