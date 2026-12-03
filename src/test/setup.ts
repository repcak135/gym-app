import 'fake-indexeddb/auto';
// Tests check the Polish UI (jsdom's navigator says en-US, which would pick English).
localStorage.setItem('gym.lang', 'pl');
