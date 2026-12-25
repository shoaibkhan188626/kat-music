import {
  createRetryBudget,
} from "../src/services/retryBudget";

test("permits the first restoration attempt", () => {
  const budget = createRetryBudget();

  expect(budget.begin("session-1")).toBe(true);
});

test("limits attempts to three", () => {
  const budget = createRetryBudget();

  expect(budget.begin("a")).toBe(true);
  expect(budget.begin("a")).toBe(true);
  expect(budget.begin("a")).toBe(true);
  expect(budget.begin("a")).toBe(false);
});

test("uses exponential retry delays", () => {
  const budget = createRetryBudget(3, 500);

  budget.begin("a");
  expect(budget.nextDelay("a")).toBe(500);

  budget.begin("a");
  expect(budget.nextDelay("a")).toBe(1000);
});

test("returns no delay after exhaustion", () => {
  const budget = createRetryBudget(1);

  budget.begin("a");

  expect(budget.nextDelay("a")).toBeNull();
});

test("new session receives a fresh budget", () => {
  const budget = createRetryBudget(1);

  budget.begin("session-1");

  expect(budget.begin("session-2")).toBe(true);
});

test("changed profile receives a fresh budget", () => {
  const budget = createRetryBudget(1);

  budget.begin("session-1:bass");

  expect(budget.begin("session-1:flat")).toBe(true);
});

test("manual reset permits another attempt", () => {
  const budget = createRetryBudget(1);

  budget.begin("a");

  expect(budget.canAttempt("a")).toBe(false);

  budget.reset();

  expect(budget.begin("a")).toBe(true);
});

test("checking availability does not consume attempts", () => {
  const budget = createRetryBudget(1);

  expect(budget.canAttempt("a")).toBe(true);
  expect(budget.canAttempt("a")).toBe(true);
  expect(budget.begin("a")).toBe(true);
  expect(budget.canAttempt("a")).toBe(false);
});
