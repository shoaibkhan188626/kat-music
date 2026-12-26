import {toPlayerTrack, withEntryIds, resolveEntryIndex} from "../src/features/playback/queueUtils";
import {recordPlay, groupHistory, validateHistory} from "../src/features/history/playHistory";

describe("logical queue entries", () => {
  it("duplicate songs get unique entryIds", () => {
    const a = toPlayerTrack({id: 1, title: "X"});
    const b = toPlayerTrack({id: 1, title: "X"});
    expect(a.entryId).not.toBe(b.entryId);
  });
  it("withEntryIds preserves and repairs", () => {
    const q = withEntryIds([{id: 1, entryId: "e1"}, {id: 1}, {id: 1, entryId: "e1"}]);
    expect(new Set(q.map((x) => x.entryId)).size).toBe(3);
    expect(q[0].entryId).toBe("e1");
  });
  it("resolveEntryIndex is duplicate-safe", () => {
    const q = withEntryIds([{id: 1}, {id: 2}, {id: 1}]);
    expect(resolveEntryIndex(q, q[2])).toBe(2);
    expect(resolveEntryIndex(q, {id: 1})).toBe(-1);
    expect(resolveEntryIndex(q, {id: 1, index: 0})).toBe(0);
    expect(resolveEntryIndex(q, {id: 9})).toBe(-1);
  });
});

describe("play history", () => {
  const now = new Date("2026-12-26T18:00:00").getTime();
  it("records online plays with source", () => {
    const h = recordPlay([], {id: "ytmusic:abc", title: "T", artist: "A"}, now);
    expect(h[0].source).toBe("ytmusic");
    expect(h[0].trackId).toBe("ytmusic:abc");
  });
  it("collapses consecutive replay", () => {
    let h = recordPlay([], {id: 1, title: "X"}, now - 1000);
    h = recordPlay(h, {id: 1, title: "X"}, now);
    expect(h).toHaveLength(1);
    expect(h[0].playedAt).toBe(now);
  });
  it("groups today/yesterday/earlier", () => {
    const h = [
      {entryId: "1", trackId: "1", playedAt: now},
      {entryId: "2", trackId: "2", playedAt: now - 86400000},
      {entryId: "3", trackId: "3", playedAt: now - 5 * 86400000},
    ];
    expect(groupHistory(h, now).map((g) => g.title)).toEqual(["Today", "Yesterday", "Earlier"]);
  });
  it("validate drops junk", () => {
    expect(validateHistory([{trackId: 5, playedAt: 1}, null, {}])).toHaveLength(1);
    expect(validateHistory("nope")).toEqual([]);
  });
});
