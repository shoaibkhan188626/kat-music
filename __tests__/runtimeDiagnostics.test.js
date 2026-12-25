import {
  normalizeRuntimeError,
  createRuntimeDiagnostics,
} from "../src/services/runtimeDiagnostics";

test("normalizes ordinary errors", () => {
  expect(normalizeRuntimeError(
    new TypeError("Invalid value"),
  )).toEqual({
    name: "TypeError",
    message: "Invalid value",
  });
});

test("normalizes string errors", () => {
  expect(normalizeRuntimeError("Failure"))
    .toEqual({
      name: "Error",
      message: "Failure",
    });
});

test("handles missing errors", () => {
  expect(normalizeRuntimeError(null).message)
    .toBe("Unknown runtime error");
});

test("bounds error message length", () => {
  expect(normalizeRuntimeError(
    "x".repeat(1000),
  ).message).toHaveLength(500);
});

test("bounds error name length", () => {
  expect(normalizeRuntimeError({
    name: "x".repeat(200),
    message: "Failure",
  }).name).toHaveLength(80);
});

test("handles throwing error properties", () => {
  const error = {
    get message() {
      throw new Error("Broken getter");
    },
  };

  expect(normalizeRuntimeError(error).message)
    .toBe("Unknown runtime error");
});

test("does not retain error stacks", () => {
  expect(normalizeRuntimeError(
    new Error("Failure"),
  )).not.toHaveProperty("stack");
});

test("records scope and timestamp", () => {
  const diagnostics = createRuntimeDiagnostics({
    now: () => 1234,
  });

  expect(diagnostics.report(
    "playback",
    new Error("Failure"),
  )).toEqual({
    id: 1,
    timestamp: 1234,
    scope: "playback",
    name: "Error",
    message: "Failure",
  });
});

test("bounds diagnostic history", () => {
  const diagnostics = createRuntimeDiagnostics({
    capacity: 2,
  });

  diagnostics.report("test", "First");
  diagnostics.report("test", "Second");
  diagnostics.report("test", "Third");

  expect(diagnostics.snapshot().map(
    entry => entry.message,
  )).toEqual(["Second", "Third"]);
});

test("uses a safe minimum capacity", () => {
  const diagnostics = createRuntimeDiagnostics({
    capacity: 0,
  });

  diagnostics.report("test", "First");
  diagnostics.report("test", "Second");

  expect(diagnostics.snapshot()).toHaveLength(1);
});

test("caps maximum diagnostic capacity", () => {
  const diagnostics = createRuntimeDiagnostics({
    capacity: 1000,
  });

  for (let i = 0; i < 250; i++) {
    diagnostics.report("test", String(i));
  }

  expect(diagnostics.snapshot()).toHaveLength(200);
});

test("defaults invalid capacities", () => {
  const diagnostics = createRuntimeDiagnostics({
    capacity: NaN,
  });

  for (let i = 0; i < 60; i++) {
    diagnostics.report("test", String(i));
  }

  expect(diagnostics.snapshot()).toHaveLength(50);
});

test("returns defensive snapshot copies", () => {
  const diagnostics = createRuntimeDiagnostics();

  diagnostics.report("test", "Original");

  const snapshot = diagnostics.snapshot();

  snapshot[0].message = "Modified";
  snapshot.push({});

  expect(diagnostics.snapshot()).toHaveLength(1);
  expect(diagnostics.snapshot()[0].message)
    .toBe("Original");
});

test("returns defensive report copies", () => {
  const diagnostics = createRuntimeDiagnostics();

  const entry = diagnostics.report(
    "test", "Original",
  );

  entry.message = "Modified";

  expect(diagnostics.snapshot()[0].message)
    .toBe("Original");
});

test("isolates logger failures", () => {
  const diagnostics = createRuntimeDiagnostics({
    logger() {
      throw new Error("Logger unavailable");
    },
  });

  expect(() => diagnostics.report(
    "test", "Failure",
  )).not.toThrow();

  expect(diagnostics.snapshot()).toHaveLength(1);
});

test("isolates logger mutations", () => {
  const diagnostics = createRuntimeDiagnostics({
    logger(entry) {
      entry.message = "Modified";
    },
  });

  diagnostics.report("test", "Original");

  expect(diagnostics.snapshot()[0].message)
    .toBe("Original");
});

test("clears diagnostics without resetting identity", () => {
  const diagnostics = createRuntimeDiagnostics();

  diagnostics.report("test", "First");
  diagnostics.clear();

  expect(diagnostics.snapshot()).toEqual([]);

  expect(diagnostics.report(
    "test", "Second",
  ).id).toBe(2);
});

test("bounds diagnostic scope", () => {
  const diagnostics = createRuntimeDiagnostics();

  expect(diagnostics.report(
    "x".repeat(200), "Failure",
  ).scope).toHaveLength(80);
});
