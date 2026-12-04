/* global jest */
// Reanimated/worklets run their JS implementations in Jest (via the resolver configured in
// package.json); gesture-handler ships its own native mocks.

// gesture-handler 3.3 asks worklets for the UI runtime on import, which the JS (web) build of
// worklets that Jest uses rejects. There is no UI runtime in Jest, so hand back a dummy.
jest.mock('react-native-worklets', () => ({
  ...jest.requireActual('react-native-worklets'),
  getUIRuntimeHolder: () => ({}),
}));

require('react-native-reanimated').setUpTests();
require('react-native-gesture-handler/jestSetup');

// Icon fonts load through native expo-font/expo-asset; render a plain view instead.
jest.mock('@expo/vector-icons', () => {
  const { View } = require('react-native');
  const Icon = (props) => require('react').createElement(View, { testID: props.testID });
  return { Ionicons: Icon };
});

// The real client throws without env vars; tests use a controllable mock instead.
jest.mock('@/lib/supabase', () => require('./supabaseMock').supabaseModule);

// expo-linking reads the URI scheme from the native manifest, which Jest doesn't have.
jest.mock('expo-linking', () => ({
  ...jest.requireActual('expo-linking'),
  createURL: (path) => `wgswiper://${path}`,
}));

// findBy*/waitFor default to 1 s, which is flaky when the whole suite runs in parallel on CI.
require('@testing-library/react-native').configure({ asyncUtilTimeout: 5000 });
