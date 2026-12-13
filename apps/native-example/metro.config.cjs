const { getDefaultConfig } = require('expo/metro-config');

/**
 * Expo watches the monorepo, and its autolinking module resolution (on by default in a monorepo)
 * gives this app and silk-native one copy of Gesture Handler, though Yarn installs two: without
 * it, the app's `GestureHandlerRootView` would not count for silk-native's gestures.
 */
module.exports = getDefaultConfig(__dirname);
