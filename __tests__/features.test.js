import {radioContinuation} from "../src/features/playback/smartQueue";
import {encodeQueueCode, decodeQueueCode} from "../src/features/playback/listenTogether";
import {activeLine} from "../src/features/lyrics/karaoke";
import {sleepFadeVolume} from "../src/features/playback/sleepFade";
import {wrappedStats} from "../src/features/insights/wrapped";
import {dedupeUnified} from "../src/features/library/dedupe";

describe("approved feature modules", () => {
  it("radio continuation excludes queue and seed", () => {
    const lib = [{id:1,artist:"A"},{id:2,artist:"A"},{id:3,artist:"B"},{id:4,artist:"A"}];
    const r = radioContinuation({seed: lib[0], library: lib, queueIds: [4]});
    expect(r.map(x=>x.id)).toEqual([2]);
  });
  it("listen together code round-trips", () => {
    const code = encodeQueueCode([{id:"ytmusic:x",title:"Tum Hi Ho",artist:"Arijit"}]);
    expect(decodeQueueCode(code)[0].id).toBe("ytmusic:x");
    expect(decodeQueueCode("junk")).toBeNull();
  });
  it("karaoke active line + progress", () => {
    const lines=[{timeMs:0,text:"a"},{timeMs:2000,text:"b"}];
    expect(activeLine(lines,1000)).toEqual({index:0,progress:0.5});
    expect(activeLine(lines,-5).index).toBe(-1);
  });
  it("sleep fade ramps", () => {
    expect(sleepFadeVolume({remainingMs:60000})).toBe(1);
    expect(sleepFadeVolume({remainingMs:15000})).toBe(0.5);
    expect(sleepFadeVolume({remainingMs:0})).toBe(0);
  });
  it("wrapped counts online vs local", () => {
    const w=wrappedStats({history:[{source:"ytmusic",artist:"A",duration:200},{source:"local",artist:"A",duration:100}]});
    expect(w).toMatchObject({totalPlays:2,online:1,local:1});
    expect(w.topArtists[0]).toEqual({artist:"A",plays:2});
  });
  it("dedupe keeps local copy", () => {
    const out=dedupeUnified([{id:1,title:"Tum Hi Ho",artist:"Arijit Singh",duration:262}],
      [{id:"ytmusic:x",title:"Tum Hi Ho (Official)",artist:"Arijit Singh",duration:261},
       {id:"ytmusic:y",title:"Other",artist:"Arijit Singh",duration:200}]);
    expect(out.map(x=>x.id)).toEqual([1,"ytmusic:y"]);
  });
});
