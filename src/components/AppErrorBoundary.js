import React from "react";

import {
  Pressable,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";

import {
  runtimeDiagnostics,
} from "../services/runtimeDiagnostics";

export default class AppErrorBoundary
  extends React.Component {

  constructor(props) {
    super(props);

    this.state = {
      failed: false,
      revision: 0,
      attempts: 0,
    };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    runtimeDiagnostics.report(
      "react-render",
      error,
    );
  }

  retry = () => {
    this.setState(previous => {
      if (previous.attempts >= 3) {
        return null;
      }

      return {
        failed: false,
        revision: previous.revision + 1,
        attempts: previous.attempts + 1,
      };
    });
  };

  render() {
    const {
      failed,
      revision,
      attempts,
    } = this.state;

    if (!failed) {
      return (
        <React.Fragment key={revision}>
          {this.props.children}
        </React.Fragment>
      );
    }

    const exhausted = attempts >= 3;

    return (
      <SafeAreaView style={styles.root}>
        <StatusBar
          barStyle="light-content"
          backgroundColor="#090909"
        />

        <View style={styles.content}>
          <View style={styles.mark}>
            <Text style={styles.markText}>A</Text>
          </View>

          <Text style={styles.brand}>
            AURELIA
          </Text>

          <Text
            accessibilityRole="header"
            style={styles.title}
          >
            A momentary interruption.
          </Text>

          <Text style={styles.description}>
            {exhausted
              ? "Close and reopen Aurelia to try again."
              : "Something interrupted the interface. You can reload it without clearing your library or settings."}
          </Text>

          {!exhausted && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reload Aurelia interface"
              onPress={this.retry}
              style={({ pressed }) => [
                styles.button,
                { opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <Text style={styles.buttonText}>
                Reload interface
              </Text>
            </Pressable>
          )}

          <Text style={styles.note}>
            Playback may continue in the background.
          </Text>
        </View>
      </SafeAreaView>
    );
  }
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#090909",
    justifyContent: "center",
    padding: 28,
  },
  content: {
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
    alignItems: "center",
    gap: 16,
  },
  mark: {
    width: 72,
    height: 72,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#D8B978",
    alignItems: "center",
    justifyContent: "center",
  },
  markText: {
    color: "#D8B978",
    fontSize: 36,
    fontWeight: "300",
  },
  brand: {
    color: "#D8B978",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 5,
  },
  title: {
    color: "#F5F2EB",
    fontSize: 27,
    fontWeight: "600",
    textAlign: "center",
  },
  description: {
    color: "#B3AFA7",
    fontSize: 15,
    lineHeight: 23,
    textAlign: "center",
  },
  button: {
    alignSelf: "stretch",
    minHeight: 52,
    borderRadius: 14,
    padding: 14,
    backgroundColor: "#D8B978",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },
  buttonText: {
    color: "#171209",
    fontSize: 15,
    fontWeight: "700",
  },
  note: {
    color: "#96928A",
    fontSize: 12,
    textAlign: "center",
  },
});
