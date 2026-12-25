import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  createAnalyticsRepository,
} from "./analyticsRepository";

export const analyticsStore =
  createAnalyticsRepository(AsyncStorage, {
    onError(error) {
      console.warn(
        "[Aurelia] Analytics subscriber failed",
        error,
      );
    },
  });
