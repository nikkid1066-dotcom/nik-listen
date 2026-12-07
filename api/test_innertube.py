import json
import unittest
from pathlib import Path

from innertube import (
    _best_thumbnail,
    _collect,
    _parse_shelves_from_contents,
    _responsive_list_item,
    clean_track_meta,
    InnertubeClient,
)

FIXTURES = Path(__file__).resolve().parent.parent / "ios" / "NikListenCore" / "Tests" / "NikListenCoreTests" / "Fixtures"


def load_fixture(name: str) -> dict:
    return json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))


class InnertubeTests(unittest.TestCase):
    def test_home_fixture_parses_shelves(self):
        raw = load_fixture("home")
        tab = ((raw.get("contents") or {}).get("singleColumnBrowseResultsRenderer") or {}).get("tabs") or [{}]
        sec = (tab[0].get("tabRenderer") or {}).get("content", {}).get("sectionListRenderer") or {}
        shelves = _parse_shelves_from_contents(sec.get("contents") or [])
        self.assertGreaterEqual(len(shelves), 1)
        self.assertGreaterEqual(len(shelves[0]["items"]), 8)

    def test_search_fixture_tracks_and_browse(self):
        raw = load_fixture("search-blinding")
        client = InnertubeClient()
        # Use local fixture via temporary override
        client._post_music = lambda *args, **kwargs: raw  # type: ignore[method-assign]
        res = client.search("blinding lights")
        artists = [b for b in res["browse"] if b["type"] == "artist"]
        self.assertTrue(any(a["title"] == "The Weeknd" for a in artists))
        self.assertFalse(any(t["isVideo"] for t in res["tracks"]))

    def test_album_and_playlist_fixtures(self):
        client = InnertubeClient()
        album_raw = load_fixture("album-olak")
        client._post_music = lambda *args, **kwargs: album_raw  # type: ignore[method-assign]
        album = client.collection("OLAK5uy_test")
        self.assertGreater(len(album["songs"]), 5)
        self.assertTrue(all(s["artist"] != "Unknown artist" for s in album["songs"]))

        playlist_raw = load_fixture("playlist")
        client._post_music = lambda *args, **kwargs: playlist_raw  # type: ignore[method-assign]
        pl = client.collection("VLPLtest")
        self.assertGreater(len(pl["songs"]), 10)

    def test_watch_queue_fixture(self):
        client = InnertubeClient()
        next_raw = load_fixture("next-blinding")
        client._post_music = lambda *args, **kwargs: next_raw  # type: ignore[method-assign]
        q = client.radio("4NRXx6U8ABQ")
        self.assertGreater(len(q), 10)
        self.assertEqual(q[0]["videoId"], "4NRXx6U8ABQ")

    def test_track_name_cleaner(self):
        t, a = clean_track_meta("The Weeknd - Blinding Lights (Official Video)", "TheWeekndVEVO")
        self.assertEqual(t, "Blinding Lights")
        self.assertEqual(a, "TheWeeknd")


if __name__ == "__main__":
    unittest.main()
