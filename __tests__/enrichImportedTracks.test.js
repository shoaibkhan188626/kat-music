import {
  collectImportedMetadata,
  mergeImportedMetadata,
} from "../src/features/library/enrichImportedTracks";

const tracks = [
  { id: "a", path: "/a.flac", title: "A" },
  { id: "b", path: "/b.flac", title: "B" },
];

function dependencies() {
  return {
    exists: jest.fn(async () => true),
    readMetadata: jest.fn(async path => ({
      title: `Metadata ${path}`,
      duration: 120,
    })),
    onError: jest.fn(),
  };
}

test("collects metadata for every eligible track", async () => {
  const deps = dependencies();

  const result = await collectImportedMetadata(
    tracks,
    deps,
  );

  expect(result).toHaveLength(2);
});

test("skips previously enriched tracks", async () => {
  const deps = dependencies();

  const result = await collectImportedMetadata([
    { ...tracks[0], metadataVersion: 1 },
    tracks[1],
  ], deps);

  expect(result).toHaveLength(1);
  expect(result[0].id).toBe("b");
});

test("skips missing files", async () => {
  const deps = dependencies();

  deps.exists.mockResolvedValueOnce(false);

  const result = await collectImportedMetadata(
    tracks,
    deps,
  );

  expect(result).toHaveLength(1);
});

test("continues after metadata failure", async () => {
  const deps = dependencies();

  deps.readMetadata.mockRejectedValueOnce(
    new Error("Unreadable"),
  );

  const result = await collectImportedMetadata(
    tracks,
    deps,
  );

  expect(result).toHaveLength(1);
  expect(deps.onError).toHaveBeenCalledTimes(1);
});

test("cancels before reading metadata", async () => {
  const deps = dependencies();

  let cancelled = false;

  deps.exists.mockImplementation(async () => {
    cancelled = true;
    return true;
  });

  const result = await collectImportedMetadata(
    tracks,
    deps,
    () => cancelled,
  );

  expect(result).toEqual([]);
  expect(deps.readMetadata).not.toHaveBeenCalled();
});

test("discards metadata returned after cancellation", async () => {
  const deps = dependencies();

  let cancelled = false;

  deps.readMetadata.mockImplementation(async () => {
    cancelled = true;
    return { title: "Stale" };
  });

  const result = await collectImportedMetadata(
    tracks,
    deps,
    () => cancelled,
  );

  expect(result).toEqual([]);
});

test("merges all collected updates together", async () => {
  const updates = await collectImportedMetadata(
    tracks,
    dependencies(),
  );

  const result = mergeImportedMetadata(
    tracks,
    updates,
  );

  expect(result.every(
    track => track.metadataVersion === 1,
  )).toBe(true);
});

test("does not restore removed tracks", () => {
  expect(mergeImportedMetadata([], [{
    id: "a",
    path: "/a.flac",
    metadata: { title: "Stale" },
  }])).toEqual([]);
});

test("rejects updates for replaced file paths", () => {
  const current = [
    { id: "a", path: "/replacement.flac" },
  ];

  const result = mergeImportedMetadata(
    current,
    [{
      id: "a",
      path: "/a.flac",
      metadata: { title: "Stale" },
    }],
  );

  expect(result).toBe(current);
});

test("preserves newly imported tracks", () => {
  const current = [
    ...tracks,
    { id: "new", path: "/new.flac" },
  ];

  const result = mergeImportedMetadata(
    current,
    [{
      id: "a",
      path: "/a.flac",
      metadata: { title: "Updated" },
    }],
  );

  expect(result).toHaveLength(3);
  expect(result[2]).toBe(current[2]);
});

test("does not overwrite newer enriched metadata", () => {
  const current = [
    {
      ...tracks[0],
      title: "Newer",
      metadataVersion: 1,
    },
  ];

  const result = mergeImportedMetadata(
    current,
    [{
      id: "a",
      path: "/a.flac",
      metadata: { title: "Older" },
    }],
  );

  expect(result).toBe(current);
});

test("preserves valid duration when metadata is invalid", () => {
  const current = [{
    ...tracks[0],
    duration: 180,
  }];

  const result = mergeImportedMetadata(
    current,
    [{
      id: "a",
      path: "/a.flac",
      metadata: { duration: -1 },
    }],
  );

  expect(result[0].duration).toBe(180);
});
