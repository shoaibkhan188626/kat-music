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
  ActivityIndicator: "Spinner", Image: "Image", Linking: {openURL:jest.fn(async()=>{})}, TextInput:"Input", ScrollView:"Scroll", Modal: "Modal",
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
test("viewing results keeps playback untouched and mounts no embed",async()=>{
  await act(async()=>{root=create(<OfficialOnlinePlayer {...props}/>);});
  expect(root.root.findAllByType("Player")).toHaveLength(0);
  expect(props.beforeOpen).not.toHaveBeenCalled();
  expect(props.onPlayed).not.toHaveBeenCalled();
});
test("failed pause blocks the external handoff",async()=>{
  props.beforeOpen.mockRejectedValueOnce(new Error("busy"));
  await act(async()=>{root=create(<OfficialOnlinePlayer {...props}/>);});
  await act(async()=>{await root.root.findByProps({accessibilityLabel:"Open in YouTube Music"}).props.onPress();});
  expect(props.beforeOpen).toHaveBeenCalled();
  expect(require("react-native").Linking.openURL).not.toHaveBeenCalled();
});
test("matching copy uses native playback once",async()=>{
  const local = {title:"A",artist:"B",url:"file:///music/test.mp3",id:"1"};
  const onNative = jest.fn();
  await act(async()=>{root=create(<OfficialOnlinePlayer {...props} library={[local]} onNative={onNative}/>);});
  const press = root.root.findByProps({accessibilityLabel:"Play matching device file"}).props.onPress;
  act(()=>{press(); press();});
  expect(onNative).toHaveBeenCalledTimes(1);
  expect(onNative).toHaveBeenCalledWith(local);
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

test("YouTube offline options only offer a handoff",async()=>{
  await act(async()=>{root=create(<OfficialOnlinePlayer {...props}/>);});
  act(()=>root.root.findByProps({accessibilityLabel:"Offline listening options"}).props.onPress());
  const sheet=root.root.findByType("QualitySheet");
  expect(typeof sheet.props.openMusic).toBe("function");
  expect(sheet.props.offers).toBeUndefined();
  expect(root.root.findAllByType("Player")).toHaveLength(0);
});
