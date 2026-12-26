import {matchingCopy,directTrack} from "../src/features/online/nativeSource";
const song = {title:"One",artist:"Two",duration:50,providerId:"abcdefghijk"};
const file = {title:" one ",artist:"TWO",url:"content://media/1",duration:51};
test("unique device copy",()=>expect(matchingCopy(song,[file])).toBe(file));
test("ambiguous copies",()=>expect(matchingCopy(song,[file,{...file}])).toBe(null));
test("different length",()=>expect(matchingCopy(song,[{...file,duration:62}])).toBe(null));
test("remote cannot match",()=>expect(matchingCopy(song,[{...file,url:"https://example.org/a.mp3"}])).toBe(null));
test("missing artist",()=>expect(matchingCopy({...song,artist:""},[file])).toBe(null));
test("direct source",()=>expect(directTrack(song,"https://example.org/a.flac").source).toBe("direct"));
for (const url of ["https://music.youtube.com/a.mp3","https://a.googlevideo.com/b.mp3","https://example.org/a.mp3?token=test","http://example.org/a.mp3","https://user@host/a.wav","https://example.org/watch"]) {
  test("reject "+url,()=>expect(directTrack(song,url)).toBe(null));
}
