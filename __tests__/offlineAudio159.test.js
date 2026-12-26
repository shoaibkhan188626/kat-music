import {validFileLink, offlineTrack, addOfflineTrack} from "../src/features/downloads/offlineAudio";

test.each(["http://files.example/a.mp3","file:///a.mp3","https://music.youtube.com/watch?v=x",
 "https://youtu.be/video","https://user@files.example/a","https://googlevideo.com/a.mp3"])(
  "reject non-direct source %s", url => expect(validFileLink(url)).toBe(false));
test("file link, metadata and duplicate detection",()=>{
  expect(validFileLink("https://files.example/audio/song.mp3?tag=test")).toBe(true);
  const file={path:"/storage/music/test.mp3",id:"offline-test",size:400};
  const item=offlineTrack(file,{artist:"One", title:"Name",duration:90, url:"remote"});
  expect(item.url).toBe("file:///storage/music/test.mp3");
  expect(item.artist).toBe("One");
  const rows=addOfflineTrack([],item);
  expect(addOfflineTrack(rows,item)).toBe(rows);
  expect(()=>offlineTrack({...file,size:0})).toThrow();
});
