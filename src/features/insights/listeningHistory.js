export const HISTORY_RETENTION_DAYS = 365;

const MAX_DAILY_SECONDS = 86400;
const DAY_MS = 86400000;

export function localDayKey(timestamp = Date.now()) {
  const date = new Date(timestamp);

  if (!Number.isFinite(date.getTime())) {
    return null;
  }

  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function shiftDay(timestamp, offset) {
  const date = new Date(timestamp);

  date.setDate(date.getDate() + offset);

  return localDayKey(date.getTime());
}

function validDayKey(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const timestamp = Date.parse(`${value}T00:00:00Z`);

  return Number.isFinite(timestamp) &&
    new Date(timestamp).toISOString().slice(0, 10) === value;
}

function validNumber(value) {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0;
}

export function createListeningHistory() {
  return {
    version: 1,
    days: {},
  };
}

export function validateListeningHistory(value) {
  if (
    !value ||
    typeof value !== "object" ||
    value.version !== 1 ||
    !value.days ||
    typeof value.days !== "object" ||
    Array.isArray(value.days)
  ) {
    return false;
  }

  return Object.entries(value.days).every(
    ([key, day]) =>
      validDayKey(key) &&
      day &&
      typeof day === "object" &&
      !Array.isArray(day) &&
      validNumber(day.seconds) &&
      day.seconds <= MAX_DAILY_SECONDS &&
      Number.isSafeInteger(day.plays) &&
      day.plays >= 0,
  );
}

export function pruneListeningHistory(
  history,
  now = Date.now(),
  retentionDays = HISTORY_RETENTION_DAYS,
) {
  const cutoff = shiftDay(
    now,
    -(Math.max(1, retentionDays) - 1),
  );

  const today = localDayKey(now);

  if (!cutoff || !today) return history;

  const entries = Object.entries(history.days);

  const retained = entries.filter(
    ([key]) => key >= cutoff && key <= today,
  );

  if (retained.length === entries.length) {
    return history;
  }

  return {
    version: 1,
    days: Object.fromEntries(retained),
  };
}

export function recordListening(
  history,
  {
    elapsedSeconds = 0,
    qualified = false,
    now = Date.now(),
  } = {},
) {
  if (
    !validNumber(elapsedSeconds) ||
    elapsedSeconds > 5 ||
    !Number.isFinite(now)
  ) {
    return history;
  }

  const key = localDayKey(now);

  if (!key || (!elapsedSeconds && !qualified)) {
    return history;
  }

  const current = history.days[key] || {
    seconds: 0,
    plays: 0,
  };

  const next = {
    seconds: Math.min(
      MAX_DAILY_SECONDS,
      Math.round(
        (current.seconds + elapsedSeconds) * 1000,
      ) / 1000,
    ),
    plays: current.plays + (qualified ? 1 : 0),
  };

  return pruneListeningHistory({
    version: 1,
    days: {
      ...history.days,
      [key]: next,
    },
  }, now);
}

export function dailyListeningSeries(
  history,
  numberOfDays = 7,
  now = Date.now(),
) {
  const count = Math.max(
    1,
    Math.min(365, Math.floor(numberOfDays) || 7),
  );

  const result = [];

  for (let offset = count - 1; offset >= 0; offset--) {
    const date = shiftDay(now, -offset);

    const day = history.days[date] || {
      seconds: 0,
      plays: 0,
    };

    result.push({
      date,
      seconds: day.seconds,
      plays: day.plays,
    });
  }

  return result;
}

export function summarizeListeningHistory(
  history,
  now = Date.now(),
) {
  const today = localDayKey(now);

  const entries = Object.entries(history.days)
    .filter(([key]) => key <= today)
    .sort(([a], [b]) => a.localeCompare(b));

  const totals = entries.reduce(
    (result, [, day]) => ({
      seconds: result.seconds + day.seconds,
      plays: result.plays + day.plays,
      activeDays: result.activeDays +
        (day.seconds > 0 || day.plays > 0 ? 1 : 0),
    }),
    {
      seconds: 0,
      plays: 0,
      activeDays: 0,
    },
  );

  const weekly = dailyListeningSeries(history, 7, now);
  const monthly = dailyListeningSeries(history, 30, now);

  const sum = series => series.reduce(
    (result, day) => ({
      seconds: result.seconds + day.seconds,
      plays: result.plays + day.plays,
    }),
    { seconds: 0, plays: 0 },
  );

  const active = key => {
    const day = history.days[key];

    return !!day && (
      day.seconds > 0 || day.plays > 0
    );
  };

  let streak = 0;
  let offset = active(today) ? 0 : 1;

  while (
    offset <= HISTORY_RETENTION_DAYS &&
    active(shiftDay(now, -offset))
  ) {
    streak += 1;
    offset += 1;
  }

  return {
    ...totals,
    today: history.days[today] || {
      seconds: 0,
      plays: 0,
    },
    weekly: sum(weekly),
    monthly: sum(monthly),
    streak,
    daily: weekly,
  };
}
