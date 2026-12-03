import 'fake-indexeddb/auto';
// Tests check the Polish UI (jsdom's navigator says en-US, which would pick English).
// Server tests run in node, without localStorage.
globalThis.localStorage?.setItem('gym.lang', 'pl');
