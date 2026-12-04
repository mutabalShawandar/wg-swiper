// findBy*/waitFor default to 1 s, which is flaky when the whole suite runs in parallel.
require('@testing-library/react-native').configure({ asyncUtilTimeout: 5000 });
