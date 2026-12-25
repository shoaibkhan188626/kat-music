import {
  formatListeningTime,
  buildActivityChart,
  buildDashboardModel,
} from "../src/features/insights/dashboardModel";

import {
  createListeningHistory,
} from "../src/features/insights/listeningHistory";

const now = new Date(2026, 11, 25, 12).getTime();

const history = {
  version: 1,
  days: {
    "2026-12-23": { seconds: 600, plays: 5 },
    "2026-12-24": { seconds: 1200, plays: 10 },
    "2026-12-25": { seconds: 300, plays: 2 },
  },
};

test("formats zero duration", () => {
  expect(formatListeningTime(0)).toBe("0m");
});

test("formats sub-minute activity", () => {
  expect(formatListeningTime(30)).toBe("<1m");
});

test("formats whole minutes", () => {
  expect(formatListeningTime(125)).toBe("2m");
});

test("formats hours and minutes", () => {
  expect(formatListeningTime(3900)).toBe("1h 5m");
});

test("formats exact hours", () => {
  expect(formatListeningTime(7200)).toBe("2h");
});

test("handles invalid durations", () => {
  expect(formatListeningTime(NaN)).toBe("0m");
  expect(formatListeningTime(-1)).toBe("0m");
});

test("builds a seven-day chart", () => {
  const result = buildActivityChart(history, 7, now);

  expect(result.bars).toHaveLength(7);
  expect(result.total).toBe(2100);
  expect(result.peak).toBe(1200);
});

test("builds a thirty-day chart", () => {
  expect(buildActivityChart(
    history, 30, now,
  ).bars).toHaveLength(30);
});

test("normalizes chart bars against the peak", () => {
  const result = buildActivityChart(history, 7, now);

  expect(result.bars.slice(-3).map(bar => bar.ratio))
    .toEqual([0.5, 1, 0.25]);
});

test("supports qualified play charts", () => {
  const result = buildActivityChart(
    history, 7, now, "plays",
  );

  expect(result.total).toBe(17);
  expect(result.peak).toBe(10);
});

test("calculates average across inactive days", () => {
  expect(buildActivityChart(
    history, 7, now,
  ).average).toBe(300);
});

test("handles empty history without invalid ratios", () => {
  const result = buildActivityChart(
    createListeningHistory(),
    7,
    now,
  );

  expect(result.total).toBe(0);
  expect(result.peak).toBe(0);

  expect(result.bars.every(
    bar => bar.ratio === 0,
  )).toBe(true);
});

test("defaults unsupported periods to seven days", () => {
  expect(buildActivityChart(
    history, 99, now,
  ).period).toBe(7);
});

test("defaults unsupported metrics to listening time", () => {
  expect(buildActivityChart(
    history, 7, now, "unknown",
  ).metric).toBe("seconds");
});

test("combines historical summary and chart data", () => {
  const result = buildDashboardModel(
    history, 7, now,
  );

  expect(result.summary.today.seconds).toBe(300);
  expect(result.summary.streak).toBe(3);
  expect(result.chart.total).toBe(2100);
});

test("does not mutate listening history", () => {
  const previous = JSON.stringify(history);

  buildDashboardModel(history, 30, now);

  expect(JSON.stringify(history)).toBe(previous);
});
