"""
Nik Listen API Server
Exposes YouTube Music InnerTube browse/search/radio/stream, JioSaavn 320kbps addon,
LRCLIB synced lyrics, live radio stations, and HTTP-Range stream proxying for browser Web Audio DSP.
"""
from __future__ import annotations

import os
import time
from urllib.parse import urlparse

import requests
from flask import Flask, Response, jsonify, request, stream_with_context
from flask_cors import CORS

from innertube import InnertubeClient, fetch_lrclib_lyrics, find_saavn_320

app = Flask(__name__)
CORS(app, expose_headers=["Content-Range", "Accept-Ranges", "Content-Length", "Content-Type"])

_clients: dict[tuple[str, str], InnertubeClient] = {}
# Cache resolved stream URLs briefly by videoId so repeated range seeks don't re-hit /player
_stream_cache: dict[str, tuple[float, dict]] = {}
STREAM_CACHE_TTL_SEC = 1800


def get_client() -> InnertubeClient:
    lang = (request.args.get("hl") or "en")[:8]
    region = (request.args.get("gl") or "IN")[:4].upper()
    key = (lang, region)
    if key not in _clients:
        _clients[key] = InnertubeClient(language=lang, region=region)
    return _clients[key]


def _resolve_stream(video_id: str) -> dict:
    now = time.time()
    cached = _stream_cache.get(video_id)
    if cached and now - cached[0] < STREAM_CACHE_TTL_SEC:
        return cached[1]
    info = get_client().stream(video_id)
    _stream_cache[video_id] = (now, info)
    return info


@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "app": "nik-listen", "engine": "opentune-innertube"})


@app.get("/api/home")
def home():
    continuation = request.args.get("continuation") or None
    try:
        return jsonify(get_client().home(continuation))
    except Exception as exc:  # noqa: BLE001
        return jsonify({"error": str(exc)}), 502


@app.get("/api/explore")
def explore():
    try:
        return jsonify(get_client().explore())
    except Exception as exc:  # noqa: BLE001
        return jsonify({"error": str(exc)}), 502


@app.get("/api/search")
def search():
    q = (request.args.get("q") or "").strip()
    if not q:
        return jsonify({"error": "Missing query parameter 'q'"}), 400
    try:
        return jsonify(get_client().search(q))
    except Exception as exc:  # noqa: BLE001
        return jsonify({"error": str(exc)}), 502


@app.get("/api/suggestions")
def suggestions():
    q = (request.args.get("q") or "").strip()
    if not q:
        return jsonify({"suggestions": []})
    try:
        return jsonify({"suggestions": get_client().suggestions(q)})
    except Exception as exc:  # noqa: BLE001
        return jsonify({"suggestions": [], "error": str(exc)})


@app.get("/api/collection/<path:browse_id>")
def collection(browse_id: str):
    try:
        return jsonify(get_client().collection(browse_id))
    except Exception as exc:  # noqa: BLE001
        return jsonify({"error": str(exc)}), 502


@app.get("/api/artist/<path:browse_id>")
def artist(browse_id: str):
    try:
        return jsonify(get_client().artist(browse_id))
    except Exception as exc:  # noqa: BLE001
        return jsonify({"error": str(exc)}), 502


@app.get("/api/radio")
def radio():
    video_id = (request.args.get("videoId") or "").strip()
    if not video_id:
        return jsonify({"error": "Missing videoId"}), 400
    try:
        return jsonify({"tracks": get_client().radio(video_id)})
    except Exception as exc:  # noqa: BLE001
        return jsonify({"error": str(exc)}), 502


@app.get("/api/saavn")
def saavn_lookup():
    title = (request.args.get("title") or "").strip()
    artist_name = (request.args.get("artist") or "").strip()
    duration_sec = int(request.args.get("duration") or 0)
    if not title:
        return jsonify({"saavn": None}), 400
    try:
        return jsonify({"saavn": find_saavn_320(title, artist_name, duration_sec)})
    except Exception:
        return jsonify({"saavn": None})


@app.get("/api/stream")
def stream_info():
    video_id = (request.args.get("videoId") or "").strip()
    if not video_id:
        return jsonify({"error": "Missing videoId"}), 400
    title = request.args.get("title") or ""
    artist_name = request.args.get("artist") or ""
    duration_sec = int(request.args.get("duration") or 0)
    use_saavn = request.args.get("saavn", "1") != "0"

    try:
        yt_info = _resolve_stream(video_id)
    except Exception as exc:  # noqa: BLE001
        yt_info = None
        yt_err = str(exc)
    else:
        yt_err = None

    saavn = None
    if use_saavn and title:
        try:
            saavn = find_saavn_320(title, artist_name, duration_sec)
        except Exception:
            saavn = None
        # YouTube refused this server: a looser JioSaavn match beats no music at all.
        if not saavn and not yt_info:
            try:
                saavn = find_saavn_320(title, artist_name, duration_sec, strict=False)
            except Exception:
                saavn = None

    if not yt_info and not saavn:
        if yt_err and "not a bot" in yt_err.lower():
            yt_err = "YouTube is blocking the server right now and this song isn't on JioSaavn. Try again in a moment."
        return jsonify({"error": yt_err or "No playable stream available"}), 502

    proxy_yt = f"/api/stream/proxy?videoId={video_id}"
    return jsonify(
        {
            "videoId": video_id,
            "playUrl": proxy_yt if yt_info else saavn["url"],
            "source": "JioSaavn 320kbps AAC" if (saavn and not yt_info) else "YouTube Music",
            "yt": (
                {
                    "proxyUrl": proxy_yt,
                    "mimeType": yt_info.get("mimeType"),
                    "bitrate": yt_info.get("bitrate"),
                    "loudnessDb": yt_info.get("loudnessDb"),
                    "durationMs": yt_info.get("durationMs"),
                    "client": yt_info.get("client"),
                }
                if yt_info
                else None
            ),
            "saavn": saavn,
        }
    )


@app.get("/api/stream/proxy")
def stream_proxy():
    video_id = (request.args.get("videoId") or "").strip()
    direct_url = (request.args.get("url") or "").strip()
    headers: dict[str, str] = {}

    if direct_url:
        parsed = urlparse(direct_url)
        if parsed.scheme != "https" or not (
            parsed.hostname == "saavncdn.com" or (parsed.hostname or "").endswith(".saavncdn.com")
        ):
            return jsonify({"error": "Disallowed upstream host"}), 403
        target_url = direct_url
        headers["User-Agent"] = "Mozilla/5.0"
    elif video_id:
        try:
            info = _resolve_stream(video_id)
        except Exception as exc:  # noqa: BLE001
            return jsonify({"error": str(exc)}), 502
        target_url = info["url"]
        headers["User-Agent"] = info["userAgent"]
    else:
        return jsonify({"error": "Missing videoId or url"}), 400

    range_header = request.headers.get("Range")
    if range_header:
        headers["Range"] = range_header

    upstream = requests.get(target_url, headers=headers, stream=True, timeout=20)
    if upstream.status_code == 403 and video_id and not direct_url:
        _stream_cache.pop(video_id, None)
        info = _resolve_stream(video_id)
        headers["User-Agent"] = info["userAgent"]
        upstream = requests.get(info["url"], headers=headers, stream=True, timeout=20)

    out_headers: dict[str, str] = {
        "Access-Control-Allow-Origin": "*",
        "Accept-Ranges": upstream.headers.get("Accept-Ranges", "bytes"),
        "Cache-Control": "public, max-age=1800",
    }
    for h in ("Content-Type", "Content-Length", "Content-Range"):
        if h in upstream.headers:
            out_headers[h] = upstream.headers[h]

    return Response(
        stream_with_context(upstream.iter_content(chunk_size=65536)),
        status=upstream.status_code,
        headers=out_headers,
    )


@app.get("/api/lyrics")
def lyrics():
    title = (request.args.get("title") or "").strip()
    artist_name = (request.args.get("artist") or "").strip()
    album = request.args.get("album") or None
    duration = int(request.args.get("duration") or 0)
    if not title:
        return jsonify({"error": "Missing title"}), 400
    try:
        return jsonify(fetch_lrclib_lyrics(title, artist_name, album, duration))
    except Exception as exc:  # noqa: BLE001
        return jsonify({"found": False, "error": str(exc)}), 200


@app.get("/api/radio-stations")
def radio_stations():
    tag = (request.args.get("tag") or "").strip()
    q = (request.args.get("q") or "").strip()
    limit = min(int(request.args.get("limit") or 30), 60)
    params: dict[str, str] = {
        "limit": str(limit),
        "hidebroken": "true",
        "order": "votes",
        "reverse": "true",
    }
    if q:
        params["name"] = q
    elif tag:
        params["tag"] = tag

    for host in ("https://de1.api.radio-browser.info", "https://nl1.api.radio-browser.info", "https://at1.api.radio-browser.info"):
        try:
            r = requests.get(
                f"{host}/json/stations/search",
                params=params,
                headers={"User-Agent": "NikListen/1.0"},
                timeout=8,
            )
            if r.ok:
                stations = [
                    {
                        "id": s.get("stationuuid"),
                        "name": s.get("name"),
                        "country": s.get("country"),
                        "tags": s.get("tags"),
                        "bitrate": s.get("bitrate"),
                        "favicon": s.get("favicon") or None,
                        "url": s.get("url_resolved") or s.get("url"),
                    }
                    for s in r.json()
                    if s.get("url_resolved") or s.get("url")
                ]
                return jsonify({"stations": stations})
        except Exception:
            continue
    return jsonify({"stations": [], "error": "Radio directory unavailable"}), 502


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5105"))
    app.run(host="127.0.0.1", port=port, debug=True, threaded=True)
