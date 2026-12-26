// AUR-P3-001: InnerTube guest search parser + adapter.
import {
  buildSearchBody,
  clearSearchCache,
  parseContinuation,
  peekSearchCache,
  searchYtMusicPage,
  parseDurationText,
  parseSearchResponse,
  parseSubtitle,
  searchYtMusic,
  YtMusicError,
} from "../src/features/online/ytMusic";
import {
  isOnlineTrack,
  toUnifiedTrack,
} from "../src/features/online/trackModel";

function row({ title, subtitle, plays, videoId, thumb }) {
  return {
    musicResponsiveListItemRenderer: {
      flexColumns: [title, subtitle, plays].map((text) => ({
        musicResponsiveListItemFlexColumnRenderer: {
          text: { runs: [{ text }] },
        },
      })),
      playlistItemData: videoId ? { videoId } : undefined,
      thumbnail: {
        musicThumbnailRenderer: {
          thumbnail: { thumbnails: thumb ? [{ url: thumb }] : [] },
        },
      },
    },
  };
}

// Shape mirrors the live WEB_REMIX response captured 2026-12-26.
const FIXTURE = {
  contents: {
    sectionListRenderer: {
      contents: [
        row({
          title: "Tum Hi Ho",
          subtitle: "Arijit Singh • Aashiqui 2 • 4:22",
          plays: "1.3B plays",
          videoId: "fsiPzT50ZiM",
          thumb: "https://yt3.googleusercontent.com/abc=w120-h120-l90-rj",
        }),
        row({
          title: "Tum Hi Ho (duplicate)",
          subtitle: "Arijit Singh • 4:22",
          plays: "1.3B plays",
          videoId: "fsiPzT50ZiM",
        }),
        row({
          title: "No video id row",
          subtitle: "Someone • 3:00",
          plays: "",
          videoId: null,
        }),
        row({
          title: "Long Mix",
          subtitle: "DJ Test • 1:02:03",
          plays: "5M plays",
          videoId: "longmix1234",
        }),
      ],
    },
  },
};

describe("parseSearchResponse", () => {
  it("maps rows to unified online tracks, deduped, id-less skipped", () => {
    const tracks = parseSearchResponse(FIXTURE);
    expect(tracks).toHaveLength(2);
    expect(tracks[0]).toMatchObject({
      id: "ytmusic:fsiPzT50ZiM",
      providerId: "fsiPzT50ZiM",
      source: "ytmusic",
      title: "Tum Hi Ho",
      artist: "Arijit Singh",
      album: "Aashiqui 2",
      duration: 262,
      playsText: "1.3B plays",
      playable: true,
      playbackRoute: "official-handoff",
    });
    expect(tracks[0].artwork).toContain("=w544-h544");
    expect(tracks[1].duration).toBe(3723);
    expect(isOnlineTrack(tracks[0])).toBe(true);
  });

  it("returns [] for empty/garbage payloads", () => {
    expect(parseSearchResponse(null)).toEqual([]);
    expect(parseSearchResponse({})).toEqual([]);
    expect(parseSearchResponse({ contents: "nope" })).toEqual([]);
  });
});

describe("parseSubtitle / parseDurationText", () => {
  it("handles missing album and bad durations", () => {
    expect(parseSubtitle("Artist • 3:05")).toEqual({
      artist: "Artist",
      album: "",
      durationSec: 185,
    });
    expect(parseSubtitle("")).toEqual({ artist: "", album: "", durationSec: 0 });
    expect(parseDurationText("abc")).toBe(0);
    expect(parseDurationText("0:07")).toBe(7);
  });
});

describe("searchYtMusic", () => {
  it("posts a WEB_REMIX guest body and parses the reply", async () => {
    let seen;
    const fetchImpl = async (url, opts) => {
      seen = { url, opts };
      return { ok: true, status: 200, json: async () => FIXTURE };
    };
    const tracks = await searchYtMusic("tum hi ho", { fetchImpl });
    expect(tracks).toHaveLength(2);
    expect(seen.url).toContain("music.youtube.com/youtubei/v1/search");
    const body = JSON.parse(seen.opts.body);
    expect(body.context.client.clientName).toBe("WEB_REMIX");
    expect(body.query).toBe("tum hi ho");
    expect(buildSearchBody("x").params).toBeTruthy();
  });

  it("empty query short-circuits without network", async () => {
    const fetchImpl = jest.fn();
    await expect(searchYtMusic("  ", { fetchImpl })).resolves.toEqual([]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("403 becomes a blocked error, network failure a network error", async () => {
    await expect(
      searchYtMusic("x", {
        fetchImpl: async () => ({ ok: false, status: 403 }),
      }),
    ).rejects.toMatchObject({ kind: "blocked" });
    await expect(
      searchYtMusic("x", {
        fetchImpl: async () => {
          throw new Error("offline");
        },
      }),
    ).rejects.toBeInstanceOf(YtMusicError);
  });
});

describe("trackModel", () => {
  it("tags local tracks without mutating them", () => {
    const local = { id: "file1", title: "Local" };
    const unified = toUnifiedTrack(local);
    expect(unified.source).toBe("local");
    expect(unified.playable).toBe(true);
    expect(local.source).toBeUndefined();
    expect(isOnlineTrack(unified)).toBe(false);
  });
});

describe("fast search cache + pagination", () => {
  beforeEach(() => clearSearchCache());
  it("second identical search is cached, no second fetch", async () => {
    let calls = 0;
    const fetchImpl = async () => { calls++; return { ok: true, status: 200, json: async () => FIXTURE }; };
    const first = await searchYtMusicPage("Tum  Hi Ho", { fetchImpl });
    expect(first.cached).toBe(false);
    expect(peekSearchCache("tum hi ho").tracks).toHaveLength(2);
    const second = await searchYtMusicPage("tum hi ho", { fetchImpl: async () => { throw new Error("should not fetch"); } });
    expect(second.cached).toBe(true);
    expect(calls).toBe(1);
  });
  it("extracts continuation token and sends it on next page", async () => {
    const withCont = { ...FIXTURE, continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: "tok123" } } } };
    expect(parseContinuation(withCont)).toBe("tok123");
    let body;
    const page = await searchYtMusicPage("x", {
      continuation: "tok123",
      fetchImpl: async (url, opts) => { body = JSON.parse(opts.body); return { ok: true, status: 200, json: async () => FIXTURE }; },
    });
    expect(body.continuation).toBe("tok123");
    expect(page.tracks).toHaveLength(2);
  });
});
