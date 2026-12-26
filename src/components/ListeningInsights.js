import React, {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  Modal,
  View,
  Text,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
} from "react-native";

import {
  buildDashboardModel,
  formatListeningTime,
} from "../features/insights/dashboardModel";

import {
  rankListeningTracks,
  rankListeningArtists,
} from "../features/insights/listeningAnalytics";

import {
  fmtDur,
  fmtSize,
} from "../utils/formatters";

const number = value =>
  Math.max(0, Number(value) || 0).toLocaleString();

function Section({ children, theme }) {
  return (
    <Text style={[
      styles.section,
      { color: theme.primary },
    ]}>
      {children}
    </Text>
  );
}

function Panel({ children, theme, style }) {
  return (
    <View style={[
      styles.panel,
      {
        backgroundColor: theme.card,
        borderColor: theme.line,
      },
      style,
    ]}>
      {children}
    </View>
  );
}

function Metric({ label, value, theme }) {
  return (
    <View style={[
      styles.metric,
      { backgroundColor: theme.card2 },
    ]}>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[
          styles.metricValue,
          { color: theme.text },
        ]}
      >
        {value}
      </Text>

      <Text style={[
        styles.caption,
        { color: theme.dim },
      ]}>
        {label}
      </Text>
    </View>
  );
}

function Choice({
  label,
  selected,
  onPress,
  theme,
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.choice,
        {
          backgroundColor: selected
            ? theme.primary
            : theme.card2,
        },
      ]}
    >
      <Text style={{
        color: selected
          ? theme.onPrimary
          : theme.dim,
        fontWeight: "700",
        fontSize: 12,
      }}>
        {label}
      </Text>
    </Pressable>
  );
}

function ActivityChart({ chart, theme }) {
  return (
    <View>
      <View style={styles.chart}>
        {chart.bars.map((bar, index) => {
          const showLabel =
            chart.period === 7 ||
            index === 0 ||
            index === chart.bars.length - 1 ||
            index % 5 === 0;

          return (
            <View
              key={bar.date}
              accessible
              accessibilityLabel={
                `${bar.date}, ` +
                (chart.metric === "plays"
                  ? `${bar.plays} qualified plays`
                  : formatListeningTime(bar.seconds))
              }
              style={styles.barColumn}
            >
              <View style={styles.barTrack}>
                <View style={{
                  width: "100%",
                  height: bar.value > 0
                    ? Math.max(3, bar.ratio * 116)
                    : 2,
                  borderRadius: 4,
                  backgroundColor: bar.value > 0
                    ? theme.primary
                    : theme.line,
                  opacity: index === chart.bars.length - 1
                    ? 1
                    : 0.72,
                }} />
              </View>

              {chart.period === 7 && (
                <Text style={{
                  color: theme.dim,
                  fontSize: 10,
                  marginTop: 8,
                }}>
                  {showLabel ? bar.label : ""}
                </Text>
              )}
            </View>
          );
        })}
      </View>

      {chart.period === 30 && (
        <View style={styles.between}>
          <Text style={{
            color: theme.dim,
            fontSize: 11,
          }}>
            {chart.bars[0]?.date}
          </Text>

          <Text style={{
            color: theme.dim,
            fontSize: 11,
          }}>
            Today
          </Text>
        </View>
      )}

      <View style={[
        styles.between,
        { marginTop: 18 },
      ]}>
        <Text style={{
          color: theme.dim,
          fontSize: 12,
        }}>
          Daily average
        </Text>

        <Text style={{
          color: theme.text,
          fontWeight: "700",
        }}>
          {chart.metric === "plays"
            ? chart.average.toFixed(1)
            : formatListeningTime(chart.average)}
        </Text>
      </View>
    </View>
  );
}

function RankingRow({
  rank,
  title,
  subtitle,
  plays,
  peak,
  theme,
  onPress,
}) {
  const content = (
    <>
      <Text style={[
        styles.rank,
        { color: theme.primary },
      ]}>
        {String(rank).padStart(2, "0")}
      </Text>

      <View style={{ flex: 1 }}>
        <Text
          numberOfLines={1}
          style={{
            color: theme.text,
            fontWeight: "700",
            fontSize: 14,
          }}
        >
          {title}
        </Text>

        {!!subtitle && (
          <Text
            numberOfLines={1}
            style={{
              color: theme.dim,
              fontSize: 12,
              marginTop: 3,
            }}
          >
            {subtitle}
          </Text>
        )}

        <View style={[
          styles.rankTrack,
          { backgroundColor: theme.card2 },
        ]}>
          <View style={{
            width: `${Math.min(
              100,
              peak > 0 ? plays / peak * 100 : 0,
            )}%`,
            height: 3,
            backgroundColor: theme.primary,
            borderRadius: 2,
          }} />
        </View>
      </View>

      <Text style={{
        color: theme.text,
        fontWeight: "700",
        fontVariant: ["tabular-nums"],
      }}>
        {number(plays)}
      </Text>
    </>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          `Play ${title}, ${plays} qualified plays`
        }
        onPress={onPress}
        style={styles.rankingRow}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View style={styles.rankingRow}>
      {content}
    </View>
  );
}

export default function ListeningInsights({
  visible,
  theme,
  historyRef,
  tracks,
  counts,
  lastPlayedAt,
  stats,
  storageReady,
  onClose,
  onPlay,
  wrapped,
}) {
  const [period, setPeriod] = useState(7);
  const [metric, setMetric] = useState("seconds");
  const [snapshot, setSnapshot] = useState(() => ({
    history: historyRef.current,
    now: Date.now(),
  }));

  useEffect(() => {
    if (!visible) return;

    const refresh = () => {
      setSnapshot({
        history: historyRef.current,
        now: Date.now(),
      });
    };

    refresh();

    const timer = setInterval(refresh, 5000);

    return () => clearInterval(timer);
  }, [visible, historyRef]);

  const model = useMemo(
    () => buildDashboardModel(
      snapshot.history,
      period,
      snapshot.now,
      metric,
    ),
    [snapshot, period, metric],
  );

  const topTracks = useMemo(
    () => rankListeningTracks(
      tracks,
      counts,
      lastPlayedAt,
      10,
    ),
    [tracks, counts, lastPlayedAt],
  );

  const topArtists = useMemo(
    () => rankListeningArtists(
      tracks,
      counts,
      10,
    ),
    [tracks, counts],
  );

  const { summary, chart } = model;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent={false}
    >
      <View style={[
        styles.screen,
        { backgroundColor: theme.bg },
      ]}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close listening insights"
            onPress={onClose}
            style={[
              styles.close,
              { backgroundColor: theme.card2 },
            ]}
          >
            <Text style={{
              color: theme.text,
              fontSize: 23,
            }}>
              {"\u2190"}
            </Text>
          </Pressable>

          <View style={{ flex: 1 }}>
            <Text style={[
              styles.eyebrow,
              { color: theme.primary },
            ]}>
              AURELIA / INSIGHTS
            </Text>

            <Text style={[
              styles.heading,
              { color: theme.text },
            ]}>
              Your listening
            </Text>
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
        >
          {!storageReady && (
            <Panel theme={theme}>
              <Text style={{ color: theme.dim }}>
                Listening history is unavailable or still loading.
              </Text>
            </Panel>
          )}

          <Panel theme={theme}>
            <Text style={[
              styles.eyebrow,
              { color: theme.primary },
            ]}>
              TODAY
            </Text>

            <Text
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[
                styles.heroValue,
                { color: theme.text },
              ]}
            >
              {formatListeningTime(summary.today.seconds)}
            </Text>

            <Text style={{
              color: theme.dim,
              fontSize: 14,
            }}>
              Recorded listening time
            </Text>

            <View style={styles.metricRow}>
              <Metric
                label="Qualified plays"
                value={number(summary.today.plays)}
                theme={theme}
              />

              <Metric
                label="Day streak"
                value={number(summary.streak)}
                theme={theme}
              />
            </View>
          </Panel>

          {!!wrapped && (
            <>
              <Section theme={theme}>WRAPPED</Section>
              <Panel theme={theme}>
                <View style={styles.metricRow}>
                  <Metric label="Total plays" value={number(wrapped.totalPlays)} theme={theme} />
                  <Metric label="Online plays" value={number(wrapped.online)} theme={theme} />
                  <Metric label="Local plays" value={number(wrapped.local)} theme={theme} />
                </View>
                {!!wrapped.topArtists.length && (
                  <Text style={{ color: theme.text, marginTop: 14, lineHeight: 22 }}>
                    Top artist: {wrapped.topArtists[0].artist} ({wrapped.topArtists[0].plays} plays)
                    {wrapped.topArtists.slice(1).map((a) => `\n${a.artist} · ${a.plays}`).join("")}
                  </Text>
                )}
                {!!wrapped.topTracks.length && (
                  <Text style={{ color: theme.dim, marginTop: 10, lineHeight: 22 }}>
                    {wrapped.topTracks.map((x, i) => `${i + 1}. ${x.title} · ${x.plays}`).join("\n")}
                  </Text>
                )}
              </Panel>
            </>
          )}

          <Section theme={theme}>LISTENING ACTIVITY</Section>

          <Panel theme={theme}>
            <View style={styles.between}>
              <Choice
                label="7 days"
                selected={period === 7}
                onPress={() => setPeriod(7)}
                theme={theme}
              />

              <Choice
                label="30 days"
                selected={period === 30}
                onPress={() => setPeriod(30)}
                theme={theme}
              />
            </View>

            <Text style={[
              styles.chartTotal,
              { color: theme.text },
            ]}>
              {metric === "plays"
                ? number(chart.total)
                : formatListeningTime(chart.total)}
            </Text>

            <View style={[
              styles.between,
              { marginBottom: 20 },
            ]}>
              <Choice
                label="Listening time"
                selected={metric === "seconds"}
                onPress={() => setMetric("seconds")}
                theme={theme}
              />

              <Choice
                label="Plays"
                selected={metric === "plays"}
                onPress={() => setMetric("plays")}
                theme={theme}
              />
            </View>

            <ActivityChart
              chart={chart}
              theme={theme}
            />

            {chart.total === 0 && (
              <Text style={[
                styles.caption,
                {
                  color: theme.dim,
                  marginTop: 12,
                },
              ]}>
                No recorded activity for this period yet.
              </Text>
            )}
          </Panel>

          <Section theme={theme}>LISTENING OVERVIEW</Section>

          <Panel theme={theme}>
            <View style={styles.metricRow}>
              <Metric
                label="Last 7 days"
                value={formatListeningTime(
                  summary.weekly.seconds,
                )}
                theme={theme}
              />

              <Metric
                label="Last 30 days"
                value={formatListeningTime(
                  summary.monthly.seconds,
                )}
                theme={theme}
              />
            </View>

            <View style={styles.metricRow}>
              <Metric
                label="Recorded time"
                value={formatListeningTime(summary.seconds)}
                theme={theme}
              />

              <Metric
                label="Active days"
                value={number(summary.activeDays)}
                theme={theme}
              />
            </View>

            <Text style={[
              styles.caption,
              { color: theme.dim, marginTop: 12 },
            ]}>
              Daily history retains up to 365 days.
            </Text>
          </Panel>

          <Section theme={theme}>MOST PLAYED TRACKS</Section>

          <Panel theme={theme}>
            {topTracks.length === 0 && (
              <Text style={{ color: theme.dim }}>
                Your most played songs will appear here.
              </Text>
            )}

            {topTracks.map((item, index) => (
              <RankingRow
                key={String(item.track.id)}
                rank={index + 1}
                title={item.track.title || "Untitled"}
                subtitle={item.track.artist}
                plays={item.plays}
                peak={topTracks[0].plays}
                theme={theme}
                onPress={() => onPlay(
                  topTracks.map(entry => entry.track),
                  item.track,
                )}
              />
            ))}
          </Panel>

          <Section theme={theme}>TOP ARTISTS</Section>

          <Panel theme={theme}>
            {topArtists.length === 0 && (
              <Text style={{ color: theme.dim }}>
                Your favourite artists will emerge as you listen.
              </Text>
            )}

            {topArtists.map((item, index) => (
              <RankingRow
                key={item.name.toLowerCase()}
                rank={index + 1}
                title={item.name}
                subtitle={`${item.tracks} played tracks`}
                plays={item.plays}
                peak={topArtists[0].plays}
                theme={theme}
              />
            ))}
          </Panel>

          <Section theme={theme}>YOUR COLLECTION</Section>

          <Panel theme={theme}>
            {[
              [
                ["Songs", stats.songs],
                ["Albums", stats.albums],
              ],
              [
                ["Artists", stats.artists],
                ["Favourites", stats.favs],
              ],
              [
                ["Playlists", stats.playlists],
                ["Lossless", stats.lossless],
              ],
              [
                ["Total plays", stats.totalPlays],
                ["Possible duplicates", stats.dupes],
              ],
            ].map((row, index) => (
              <View key={index} style={styles.metricRow}>
                {row.map(([label, value]) => (
                  <Metric
                    key={label}
                    label={label}
                    value={number(value)}
                    theme={theme}
                  />
                ))}
              </View>
            ))}

            <View style={[
              styles.between,
              { marginTop: 20 },
            ]}>
              <Text style={{ color: theme.dim }}>
                Library duration
              </Text>

              <Text style={{ color: theme.text }}>
                {fmtDur(stats.duration)}
              </Text>
            </View>

            <View style={[
              styles.between,
              { marginTop: 12 },
            ]}>
              <Text style={{ color: theme.dim }}>
                Storage footprint
              </Text>

              <Text style={{ color: theme.text }}>
                {fmtSize(stats.size)}
              </Text>
            </View>
          </Panel>

          <Text style={[
            styles.caption,
            {
              color: theme.dim,
              textAlign: "center",
              marginTop: 24,
              lineHeight: 20,
            },
          ]}>
            Listening time is measured from observed playback.
            Background activity may be incomplete.
            Historical rankings use existing qualified play counts.
            All insights remain on this device.
          </Text>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 16,
  },
  close: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  heading: {
    fontSize: 25,
    fontWeight: "700",
    letterSpacing: -0.8,
    marginTop: 4,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 2.4,
  },
  content: {
    paddingHorizontal: 18,
    paddingBottom: 48,
  },
  panel: {
    padding: 18,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 12,
  },
  heroValue: {
    fontSize: 54,
    fontWeight: "300",
    letterSpacing: -2,
    marginTop: 12,
    fontVariant: ["tabular-nums"],
  },
  section: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 2,
    marginTop: 22,
    marginBottom: 12,
    marginLeft: 4,
  },
  metricRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },
  metric: {
    flex: 1,
    minWidth: 0,
    minHeight: 84,
    borderRadius: 16,
    padding: 13,
    justifyContent: "center",
  },
  metricValue: {
    fontSize: 23,
    fontWeight: "600",
    letterSpacing: -0.6,
    fontVariant: ["tabular-nums"],
  },
  caption: {
    fontSize: 12,
    marginTop: 5,
  },
  between: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  choice: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 8,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  chartTotal: {
    fontSize: 36,
    fontWeight: "400",
    letterSpacing: -1,
    marginVertical: 20,
    fontVariant: ["tabular-nums"],
  },
  chart: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 3,
  },
  barColumn: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
  },
  barTrack: {
    height: 120,
    width: "100%",
    justifyContent: "flex-end",
  },
  rankingRow: {
    minHeight: 70,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  rank: {
    fontSize: 12,
    fontWeight: "700",
    width: 24,
    fontVariant: ["tabular-nums"],
  },
  rankTrack: {
    height: 3,
    borderRadius: 2,
    marginTop: 9,
    overflow: "hidden",
  },
});
