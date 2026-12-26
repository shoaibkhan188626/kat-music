export const initialOnline = {track: null, previous: [], upcoming: [], revision: 0};

export function validOnline(t) {
  return t?.source === "ytmusic" && typeof t.providerId === "string" &&
    /^[A-Za-z0-9_-]{11}$/.test(t.providerId) && t.id === "ytmusic:" + t.providerId;
}

export function onlineQueueReducer(state, action) {
  const {track, previous, upcoming, revision} = state;
  const next = { ...state, revision: revision + 1 };
  switch (action.type) {
    case "append":
      return {...state, upcoming: upcoming.concat(action.tracks.filter(validOnline))};
    case "open":
      return validOnline(action.track)
        ? {...next, track: action.track, previous: []} : state;
    case "next":
      if (!upcoming.length) return state;
      return {...next, track: upcoming[0], upcoming: upcoming.slice(1),
        previous: track ? [...previous, track] : previous};
    case "prev":
      if (!track || !previous.length) return state;
      return {...next, track: previous[previous.length - 1], previous: previous.slice(0,-1),
        upcoming: [track, ...upcoming]};
    case "close":
      return {...next, track: null, previous: []};
    default:
      return state;
  }
}
