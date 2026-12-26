import Storage from "@react-native-async-storage/async-storage";
import {loadSaved, toggleSaved, validSongs} from "../src/features/online/savedSongs";
jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(), setItem: jest.fn(),
}), {virtual: true});

const a = {providerId: "aaaaaaaaaaa", title: "A", artist: "One"};
const b = {providerId: "bbbbbbbbbbb", title: "B", artist: "Two"};
let value;
beforeEach(() => {
  value = null;
  Storage.getItem.mockImplementation(async () => value);
  Storage.setItem.mockImplementation(async (_, data) => { value = data; });
});

test("only unique valid video IDs may enter the player", () => {
  expect(validSongs([a, null, a, {providerId: "bad/../link"}, b])).toEqual([a, b]);
});
test("parallel saves preserve both user actions and never create local audio", async () => {
  await Promise.all([toggleSaved(a), toggleSaved(b)]);
  const rows = await loadSaved();
  expect(rows.map(r => r.title)).toEqual(["B", "A"]);
  expect(rows.every(r => !r.playable && !r.url)).toBe(true);
});
test("removing a bookmark survives a reload", async () => {
  await toggleSaved(a);
  await toggleSaved(a);
  expect(await loadSaved()).toEqual([]);
});
test("failed writes do not block later saves", async () => {
  Storage.setItem.mockRejectedValueOnce(new Error("full"));
  await expect(toggleSaved(a)).rejects.toThrow("full");
  expect(await toggleSaved(b)).toHaveLength(1);
});
test("invalid IDs never get saved", async () => {
  await expect(toggleSaved({providerId: 'x"'})).rejects.toThrow();
  expect(value).toBeNull();
});
