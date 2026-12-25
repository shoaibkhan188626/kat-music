/**
 * @format
 */

import {AppRegistry} from 'react-native';
import React from 'react';
import App from './App';
import AppErrorBoundary from './src/components/AppErrorBoundary';
import TrackPlayer from 'react-native-track-player';
import {PlaybackService} from './service';
import {name as appName} from './app.json';

function AureliaRoot() {
  return (
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
}

AppRegistry.registerComponent(appName, () => AureliaRoot);

TrackPlayer.registerPlaybackService(() => PlaybackService);
