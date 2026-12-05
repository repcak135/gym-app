// English texts (settings). Same keys as ../pl/settings.ts (the type enforces it).
import type pl from '../pl/settings';
import { pluralEn as p } from '../plural';

const en: typeof pl = {
  nav: {
    ariaLabel: 'Main menu',
    start: 'Home',
    plans: 'Plans',
    exercises: 'Exercises',
    history: 'History',
    stats: 'Stats',
  },

  save: 'Save',
  cancel: 'Cancel',
  delete: 'Delete',
  close: 'Close',
  back: 'Back',

  nameSheet: {
    label: 'Name',
    saveError: 'Could not save',
  },

  swipeRow: {
    deleteAction: 'Delete',
    deleteAria: (label) => `Delete: ${label}`,
  },

  undo: 'Undo',

  crash: {
    title: 'Something went wrong',
    body: 'Your workouts are safe on your phone. Take a screenshot of this screen for the author.',
    backHome: 'Back to Home',
  },

  whatsNew: {
    title: 'What’s new',
    titleWithVersion: (version) => `What’s new in ${version}`,
    versionsAria: 'Versions',
    olderAria: 'Older version',
    older: 'Older',
    newerAria: 'Newer version',
    newer: 'Newer',
    versionLabel: (version) => `Version ${version}`,
    newBadge: 'new',
    closeButton: 'Got it, close',
  },

  install: {
    platformLabel: 'Device',
    platforms: {
      ios: 'iPhone',
      android: 'Android',
      desktop: 'Computer',
    },
    ios: {
      step1Before: 'Open this page in ',
      step1After: '.',
      step2Before: 'Tap ',
      step2Strong: 'Share',
      step2After: ' (at the bottom of the screen).',
      step3Before: 'Scroll down and choose ',
      step3Strong: 'Add to Home Screen',
      step3After: '.',
      step4a: 'Leave ',
      step4b: '“Open as Web App”',
      step4c: ' turned on and tap ',
      step4d: 'Add',
      step4e: '.',
      step5Before: 'Open the app from the ',
      step5After: ' icon on your Home Screen.',
      otherBrowserPrefix: 'Using Chrome or another browser: ',
      chromePrefix: 'In Chrome on iPhone: ',
      noteBefore: 'the ',
      noteAfter: ' Share button is next to the address bar; the rest is the same.',
    },
    android: {
      installButton: 'Install',
      step1Before: 'Open this page in ',
      step1After: '.',
      step2Before: 'Tap the ',
      step2After: ' menu in the top-right corner.',
      step3a: 'Choose ',
      step3b: '“Install app”',
      step3c: ' (or ',
      step3d: '“Add to Home screen”',
      step3e: ') and confirm.',
      step4Before: 'Open the app using the ',
      step4After: ' icon.',
    },
    desktop: {
      step1Before: 'In Chrome or Edge, click the ',
      step1After: ' install icon on the right side of the address bar.',
      step2Before: 'Click ',
      step2Strong: 'Install',
      step2After: '.',
      note: 'This app is built mainly for phones — it’s best installed there.',
    },
    warning:
      'Install first, then start using it. On iPhone, browser-tab data and installed-app data are kept separate. If you already have data here, make a backup (Settings › Backup) and restore it in the installed app.',
    cardTitle: 'Install the app on your phone',
    cardLead: 'Home-screen icon, full screen and works offline — just like a regular app.',
    notNow: 'Not now',
    alreadyInstalled: 'Already installed',
    sheetTitle: 'How to install on your phone',
    alreadyInstalledNote: 'This app is already installed on this device.',
  },

  deleteData: {
    confirmWords: ['DELETE'],
    importedTitle: 'Delete imported history?',
    allTitle: 'Delete all data?',
    importedDescription:
      'Workouts imported from CSV and their sets will be deleted. Workouts logged in the app, plans and everything else stay.',
    allDescription: 'Everything will be deleted except the built-in exercise library. This cannot be undone.',
    listAria: 'What will be deleted',
    plans: (n) => `${n} ${p(n, 'plan', 'plans')}`,
    notes: (n) => `${n} ${p(n, 'note', 'notes')}`,
    measurements: (n) => `${n} ${p(n, 'body measurement', 'body measurements')}`,
    customExercises: (n) => `${n} ${p(n, 'custom exercise', 'custom exercises')}`,
    settingsReset: 'settings will reset to defaults',
    backupLink: 'Make a backup first',
    confirmPrompt: 'Type DELETE to confirm',
    deleting: 'Deleting…',
  },

  restMediaTitle: 'Rest',
  restPresets: {
    bell: 'Soft bell',
    gong: 'Gong',
    twoTones: 'Two short tones',
    beeps: 'Beeps (classic)',
    vibrate: 'Vibrate only',
    silent: 'Silent (banner only)',
  },
  themes: {
    banana: 'Banana',
    orange: 'Orange',
    blue: 'Blue',
    violet: 'Violet',
    pink: 'Pink',
  },

  push: {
    errors: {
      denied: 'Notifications are blocked. Turn them on in your phone Settings → Notifications → Banana Gym and try again.',
      unsupported: 'This phone or browser doesn’t support notifications.',
      error: 'Could not reach the notification server. Check your connection and try again.',
    },
    promptTitle: 'Rest-end notification?',
    promptErrorSuffix: (error) => `${error} You can turn it on later in Settings › End of rest.`,
    promptBody:
      'You’ll get a “Rest over” notification when your phone is locked. Only an anonymous push address, the rest end time and the exercise name are sent to the server.',
    turnOn: 'Turn on',
    notNow: 'Not now',
    settingLabel: 'Notification when screen is locked',
    iosNeedsInstall: 'On iPhone, this only works in the app added to your Home Screen (iOS 16.4 or later).',
    settingInfo:
      'When the app is in the background or your phone is locked, you’ll get a “Rest over” notification when rest ends. To make this work, your phone sends our server only an anonymous push address, the rest end time and a short label (set number and exercise name). Your weights, history and plans stay on your phone. The entry is removed from the server right after the notification is sent.',
    monthLabel: 'Monthly recap — notification',
    monthInfo:
      'On the 1st of the month at 6 pm you get "Your November recap is waiting 🍌". The server only knows an anonymous notification address and the language; the phone does the numbers.',
    restTitle: 'Rest over',
    restFallback: 'Time for your next set',
    restWarmup: (name) => `Warm-up · ${name}`,
    restSet: (nr, name) => `Set ${nr} · ${name}`,
  },

  undoable: {
    planNotFound: 'Plan not found',
    dayNotFound: 'Day not found',
    exerciseNotFound: 'Exercise not found',
    workoutNotFound: 'Workout not found',
    measurementNotFound: 'Measurement not found',
  },

  language: {
    title: 'Język / Language',
    pl: 'Polski',
    en: 'English',
  },

  title: 'Settings',
  kg: (n) => `${n} kg`,
  after: {
    next: 'Move to next exercise',
    list: 'Show exercise list',
    stay: 'Stay on current exercise',
  },
  newExercise: {
    title: 'New exercise in a plan',
    hint: 'Every newly added exercise gets these defaults. Changing them won’t affect exercises already in your plans.',
    rest: 'Rest',
    sets: 'Sets',
    warmupSets: 'Warm-up sets',
    reps: 'Reps',
    repsFrom: 'Reps from',
    repsTo: 'Reps to',
  },
  effort: {
    title: 'How hard do you train?',
    hint: 'If you rate set difficulty, suggestions will compare against this target.',
  },
  motivation: {
    title: 'Motivation',
    hint: 'A week (Monday to Sunday) counts towards your streak on the Home screen when you complete this many workouts.',
    weeklyGoal: 'Weekly workout goal',
  },
  restEnd: {
    title: 'End of rest',
    hint: 'A large “Rest over!” banner always appears when rest ends. Sound also plays on a muted iPhone when the app is open. Vibration only works on Android (on iPhone, “Vibrate only” shows the banner alone).',
    previewAria: (label) => `Preview: ${label}`,
    preview: 'Preview',
    ticks: '3-2-1 countdown (soft ticks)',
    vibration: 'Vibration',
    backgroundAudio: 'Play in background (experimental)',
    breakSilent: 'Play when iPhone is muted',
    breakSilentOnHint:
      'Sound will play even when your phone is muted, but it will pause music from other apps (like Spotify) — you’ll need to resume it manually.',
    breakSilentOffHint:
      'Music from other apps keeps playing (it dips briefly). When your phone is muted with the switch, there will be no sound — you’ll see rest end on screen.',
    androidBgHint:
      'Play in background: rest plays as a silent audio file with the sound at the end, so it still plays when the screen is off. Uses more battery and may pause music from other apps (like Spotify); vibration does not work when the screen is off.',
    androidNoBgHint:
      'Screen off: Android puts the app to sleep, so the sound may only play when you return to it. The app keeps the screen awake during a workout — don’t turn it off with the power button, or turn on “Play in background”.',
    iosPushHint:
      'Locked phone: iPhone puts the app to sleep, so the in-app sound won’t play — you’ll get a “Rest over” notification instead.',
    iosNoPushHint:
      'Locked phone: iPhone puts the app to sleep and the sound will only play when you return to it. The app keeps the screen awake during a workout — don’t lock it with the power button.',
  },
  afterExercise: {
    title: 'After finishing an exercise',
    hint: 'What happens after you complete the last set of an exercise. Your rest timer keeps running.',
  },
  appearance: {
    title: 'Appearance',
    hint: 'Button and highlight colour. Applies to this phone only.',
  },
  advanced: {
    title: 'Advanced',
    hint: 'Difficulty rating: each set gets a “Difficulty” button with an RPE list (how many reps you had left in reserve). This field is optional.',
    showRir: 'Set difficulty rating (RPE/RIR)',
    askDifficulty: 'Ask for difficulty after completing a set',
  },
  data: {
    title: 'Data',
    backup: 'Backup',
    cloud: 'Cloud backup',
    cloudOn: 'on',
    cloudOff: 'off',
    importHistory: 'Import history',
    planFromHistory: 'Rebuild plan from history',
    errorReports: 'Send error reports',
    errorReportsHint:
      'If something goes wrong, the app sends the author the app version, error message, screen name and phone model — never your workouts, weights, notes or names.',
  },
  weight: {
    title: 'Weight',
    step: 'Weight step',
    bar: 'Bar weight',
    plateCalculator: 'Plate calculator',
    platesLabel: 'Available plates',
    removePlateAria: (weight) => `Remove ${weight} plate`,
    noPlates: 'none — bar only',
    newPlateAria: 'New plate (kg)',
    newPlatePlaceholder: 'e.g. 0.5',
    addPlate: 'Add plate',
    plateError: 'Enter a plate weight, e.g. 0.5',
  },
  recommend: {
    row: 'Recommend to a friend',
    title: 'Recommend to a friend',
    intro: 'Send the link or show the QR code. The app is free, with no account and no ads.',
    qrLabel: 'QR code with the Banana Gym link',
    qrHint: 'Your friend scans the code with the phone camera and opens the link.',
    linkLabel: 'App link',
    shareTitle: 'Banana Gym',
    shareText: 'Banana Gym: a free app for tracking gym workouts. Open the link and add it to your home screen:',
    tooLong: 'The link is too long for a QR code.',
    installTitle: 'How to install',
    installHint: 'After opening the link, your friend adds the app to the home screen:',
  },
  about: {
    title: 'About',
    installGuide: 'How to install on your phone',
    version: 'Version',
    whatsNew: 'What’s new',
    licensePrefix: 'GNU AGPL v3.0 licence —',
    sourceCode: 'source code',
    exercisesPrefix: 'Exercises:',
    withPhotos: '(with photos) and descriptions from',
    noPhotos: '(AGPL v3.0, no photos).',
  },
  danger: {
    title: 'Delete data',
    hint: 'This cannot be undone. Make a backup first.',
    importedDeleted: (workouts, sets) => `Deleted imported history: ${workouts}, ${sets}.`,
    deleteImported: 'Delete imported history',
    deleteAll: 'Delete all data',
  },
};

export default en;
