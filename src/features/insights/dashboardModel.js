import {
  dailyListeningSeries,
  summarizeListeningHistory,
} from "./listeningHistory";

export function formatListeningTime(seconds) {
  const value = Number(seconds);

  if (!Number.isFinite(value) || value <= 0) {
    return "0m";
  }

  if (value < 60) return "<1m";

  const minutes = Math.floor(value / 60);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  if (!hours) return `${minutes}m`;

  return remainder
    ? `${hours}h ${remainder}m`
    : `${hours}h`;
}

export function buildActivityChart(
  history,
  period = 7,
  now = Date.now(),
  metric = "seconds",
) {
  const days = period === 30 ? 30 : 7;
  const key = metric === "plays" ? "plays" : "seconds";

  const series = dailyListeningSeries(
    history,
    days,
    now,
  );

  const peak = Math.max(
    0,
    ...series.map(day => day[key]),
  );

  const total = series.reduce(
    (sum, day) => sum + day[key],
    0,
  );

  return {
    period: days,
    metric: key,
    peak,
    total,
    average: total / days,
    bars: series.map(day => ({
      ...day,
      value: day[key],
      ratio: peak > 0 ? day[key] / peak : 0,
      label: day.date.slice(8),
    })),
  };
}

export function buildDashboardModel(
  history,
  period = 7,
  now = Date.now(),
  metric = "seconds",
) {
  return {
    summary: summarizeListeningHistory(history, now),
    chart: buildActivityChart(
      history,
      period,
      now,
      metric,
    ),
  };
}
