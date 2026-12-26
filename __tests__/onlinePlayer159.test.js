import React from "react";
import {act, create} from "react-test-renderer";
import OfficialOnlinePlayer from "../src/components/OfficialOnlinePlayer";
import OnlineSearchSection from "../src/components/OnlineSearchSection";
import {searchYtMusicPage} from "../src/features/online/ytMusic";

jest.mock("../src/components/DownloadQualitySheet", () => ({
  __esModule:true, default:"QualitySheet", DownloadIcon:"DownloadIcon",
}));
let mockState;
jest.mock("react-native", () => ({
  AppState: {addEventListener: (_, fn) => { mockState = fn; return {remove() {}}; }},
  ActivityIndicator: "Spinner", Image: "Image", Linking: {}, Modal: "Modal",
  Pressable: "Pressable", StyleSheet: {create: s => s}, Text: "Text", View: "View",
  UIManager: {getViewManagerConfig: () => ({})}, requireNativeComponent: () => "Player",
  useWindowDimensions: () => ({width: 390, height: 844}),
}), {virtual: true});
jest.mock("../src/features/online/ytMusic", () => ({searchYtMusicPage: jest.fn(),peekSearchCache:()=>null}));
jest.mock("../src/features/online/savedSongs", () => ({loadSaved: async () => []}));
jest.mock("../src/utils/formatters", () => ({fmt: String}), {virtual: true});
jest.mock("../src/theme/tokens", () => ({BAUHAUS_RED:"#f00"}), {virtual: true});

const track = {id:"ytmusic:aaaaaaaaaaa", providerId:"aaaaaaaaaaa", title:"A",artist:"B"};
const props = {track,queue:[],beforeOpen:jest.fn(async()=>{}),onPlayed:jest.fn(),onClose:jest.fn()};
let root;
beforeEach(()=>{jest.useFakeTimers();jest.clearAllMocks();});
afterEach(()=>{act(()=>root.unmount());jest.useRealTimers();});
test("play history requires a matching event, once per session",async()=>{
  await act(async()=>{root=create(<OfficialOnlinePlayer {...props}/>);});
  const notify=root.root.findByType("Player").props.onAureliaState;
  notify({nativeEvent:{videoId:"bbbbbbbbbbb",state:"playing"}});
  expect(props.onPlayed).not.toHaveBeenCalled();
  for (let i=0;i<2;i++) notify({nativeEvent:{videoId:track.providerId,state:"playing"}});
  expect(props.onPlayed).toHaveBeenCalledTimes(1);
  act(()=>mockState("background"));
  expect(props.onClose).toHaveBeenCalledTimes(1);
});
test("failed local pause prevents overlapping audio",async()=>{
  props.beforeOpen.mockRejectedValueOnce(new Error("busy"));
  await act(async()=>{root=create(<OfficialOnlinePlayer {...props}/>);});
  expect(root.root.findAllByType("Player")).toHaveLength(0);
});
test("late first page cannot overwrite the next query",async()=>{
  let finish;
  searchYtMusicPage.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}))
    .mockResolvedValueOnce({tracks:[track],elapsedMs:20});
  const search=q=><OnlineSearchSection query={q} theme={{}}/>;
  act(()=>{root=create(search("before"));});
  await act(async()=>{jest.advanceTimersByTime(200);});
  act(()=>root.update(search("after")));
  await act(async()=>{jest.advanceTimersByTime(200);});
  await act(async()=>{finish({tracks:[],elapsedMs:30});});
  expect(root.root.findAllByType("Pressable")).toHaveLength(1);
});

test("offline options unmount the visible player and only offer a handoff",async()=>{
  await act(async()=>{root=create(<OfficialOnlinePlayer {...props}/>);});
  act(()=>root.root.findByProps({accessibilityLabel:"Offline listening options"}).props.onPress());
  const sheet=root.root.findByType("QualitySheet");
  expect(typeof sheet.props.openMusic).toBe("function");
  expect(sheet.props.offers).toBeUndefined();
  expect(root.root.findAllByType("Player")).toHaveLength(0);
});
