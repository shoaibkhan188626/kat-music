import {onlineQueueReducer as step, initialOnline} from "../src/features/online/onlineQueue";
function track(id) { return {source:"ytmusic", id:"ytmusic:"+id, providerId:id}; }
const a = track("aaaaaaaaaaa"), b = track("bbbbbbbbbbb"), c = track("ccccccccccc");
const started = step(initialOnline, {type:"open", track:a});
const queued = step(started, {type:"append", tracks:[b,c]});
test("Previous restores the last track and puts current back first", () => {
  const next = step(queued, {type:"next"});
  expect(next.track).toBe(b);
  expect(step(next, {type:"prev"})).toMatchObject({track:a, upcoming:[b,c]});
  expect(queued.upcoming).toEqual([b,c]);
});
test("Previous at start does not consume upcoming tracks", () => {
  expect(step(queued, {type:"prev"})).toBe(queued);
});
test("close keeps upcoming songs available", () => {
  const closed = step(queued, {type:"close"});
  expect(closed.track).toBeNull();
  expect(step(closed, {type:"next"}).track).toBe(b);
});
test("invalid, unrelated and mismatched entries are ignored", () => {
  const bad = [null, track("a/b"), {...a, id:b.id}, {...a, source:"local"}];
  expect(step(initialOnline, {type:"append",tracks:bad}).upcoming).toEqual([]);
  expect(step(queued, {type:"open",track:bad[1]})).toBe(queued);
});
test("repeated entries have distinct sessions", () => {
  const again = step(started, {type:"append", tracks:[a]});
  expect(step(again, {type:"next"}).revision).toBeGreaterThan(again.revision);
});
