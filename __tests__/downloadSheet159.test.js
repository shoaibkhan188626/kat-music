import React from "react";
import {act, create} from "react-test-renderer";
import Sheet from "../src/components/DownloadQualitySheet";

jest.mock("react-native", () => ({
  Modal:"Modal",View:"View",Switch:"Switch",Text:"Text",ScrollView:"ScrollView",Pressable:"Pressable",
  StyleSheet:{create:s=>s},PanResponder:{create:()=>({panHandlers:{}})},useWindowDimensions:()=>({height:840}),
}), {virtual:true});
jest.mock("react-native-svg",()=>({__esModule:true,default:"Svg",Path:"Path"}), {virtual:true});
jest.mock("../src/components/ArtworkComponents",()=>({ArtworkImage:"Art"}), {virtual:true});
jest.mock("../src/theme/colors",()=>({alphaColor:()=>"#111"}), {virtual:true});

const track={title:"Example",duration:252};
const mount = props => create(<Sheet track={track} close={jest.fn()} accent="#f00" {...props}/>).root;
const radios = root => root.findAllByProps({accessibilityRole:"radio"});
const submit = root => act(async()=>{await root.findAllByType("Pressable").at(-1).props.onPress();});

test("direct download selects one of only the supplied original variants",async()=>{
  const onDownload=jest.fn(),onPreference=jest.fn();
  const offers={original:{link:"a"},aac128:{link:"b"},flac:{lossless:true,link:"c"}};
  const root=mount({offers,preferred:"aac128",onDownload,onPreference});
  expect(radios(root)).toHaveLength(3);
  expect(radios(root)[0].props.accessibilityState.checked).toBe(true);
  act(()=>radios(root)[1].props.onPress());
  await submit(root);
  expect(onDownload).toHaveBeenCalledWith(track,"flac",offers.flac);
  expect(onPreference).toHaveBeenCalledWith("flac");
});
test("direct single file cannot be upconverted",()=>{
  expect(radios(mount({offers:{original:{}},onDownload:jest.fn()}))).toHaveLength(1);
});
test("a YouTube link cannot trigger a local download",async()=>{
  const openMusic=jest.fn(),onDownload=jest.fn();
  const root=mount({openMusic,onDownload});
  expect(radios(root)).toHaveLength(0);
  await submit(root);
  expect(openMusic).toHaveBeenCalledTimes(1);
  expect(onDownload).not.toHaveBeenCalled();
});
test("local exports leave download preferences alone",async()=>{
  const onDownload=jest.fn(),onPreference=jest.fn();
  const root=mount({localCopy:true,offers:{original:{bytes:1500}},onDownload,onPreference});
  await submit(root);
  expect(onDownload).toHaveBeenCalledTimes(1);
  expect(onPreference).not.toHaveBeenCalled();
});
