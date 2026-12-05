// Polish texts (settings). Source of truth: copied verbatim from the UI.
import { pluralPl as p } from '../plural';

const pl = {
  nav: {
    ariaLabel: 'Główne menu',
    start: 'Start',
    plans: 'Plany',
    exercises: 'Ćwiczenia',
    history: 'Historia',
    stats: 'Statystyki',
  },

  save: 'Zapisz',
  cancel: 'Anuluj',
  delete: 'Usuń',
  close: 'Zamknij',
  back: 'Wróć',

  nameSheet: {
    label: 'Nazwa',
    saveError: 'Nie udało się zapisać',
  },

  swipeRow: {
    deleteAction: 'Usuń',
    deleteAria: (label: string) => `Usuń: ${label}`,
  },

  undo: 'Cofnij',

  crash: {
    title: 'Coś poszło nie tak',
    body: 'Twoje treningi są bezpieczne w telefonie. Zrób zrzut tego ekranu dla autora.',
    backHome: 'Wróć na Start',
  },

  whatsNew: {
    title: 'Co nowego',
    titleWithVersion: (version: string) => `Co nowego w ${version}`,
    versionsAria: 'Wersje',
    olderAria: 'Starsza wersja',
    older: 'Starsza',
    newerAria: 'Nowsza wersja',
    newer: 'Nowsza',
    versionLabel: (version: string) => `Wersja ${version}`,
    newBadge: 'nowe',
    closeButton: 'Super, zamknij',
  },

  install: {
    platformLabel: 'System telefonu',
    platforms: {
      ios: 'iPhone',
      android: 'Android',
      desktop: 'Komputer',
    },
    ios: {
      step1Before: 'Otwórz tę stronę w ',
      step1After: '.',
      step2Before: 'Dotknij ',
      step2Strong: 'Udostępnij',
      step2After: ' (na dole ekranu).',
      step3Before: 'Przewiń w dół i wybierz ',
      step3Strong: 'Do ekranu początkowego',
      step3After: '.',
      step4a: 'Zostaw włączone ',
      step4b: '„Otwórz jako aplikację www”',
      step4c: ' i dotknij ',
      step4d: 'Dodaj',
      step4e: '.',
      step5Before: 'Uruchamiaj aplikację ikoną ',
      step5After: ' z ekranu początkowego.',
      otherBrowserPrefix: 'Używasz Chrome lub innej przeglądarki: ',
      chromePrefix: 'W Chrome na iPhonie: ',
      noteBefore: 'przycisk ',
      noteAfter: ' Udostępnij jest obok paska adresu, dalej tak samo.',
    },
    android: {
      installButton: 'Zainstaluj',
      step1Before: 'Otwórz tę stronę w ',
      step1After: '.',
      step2Before: 'Dotknij menu ',
      step2After: ' w prawym górnym rogu.',
      step3a: 'Wybierz ',
      step3b: '„Zainstaluj aplikację”',
      step3c: ' (albo ',
      step3d: '„Dodaj do ekranu głównego”',
      step3e: ') i potwierdź.',
      step4Before: 'Uruchamiaj aplikację ikoną ',
      step4After: '.',
    },
    desktop: {
      step1Before: 'W Chrome lub Edge kliknij ikonę ',
      step1After: ' instalacji po prawej stronie paska adresu.',
      step2Before: 'Kliknij ',
      step2Strong: 'Zainstaluj',
      step2After: '.',
      note: 'Aplikacja jest zrobiona głównie na telefon — najlepiej zainstaluj ją tam.',
    },
    warning:
      'Najpierw zainstaluj, potem zacznij używać. Na iPhonie dane w karcie przeglądarki i w zainstalowanej aplikacji są osobne. Jeśli masz tu już jakieś dane, zrób kopię (Ustawienia › Kopia zapasowa) i wczytaj ją w zainstalowanej aplikacji.',
    cardTitle: 'Zainstaluj aplikację na telefonie',
    cardLead: 'Ikona na ekranie, pełny ekran i działanie bez internetu — jak zwykła aplikacja.',
    notNow: 'Nie teraz',
    alreadyInstalled: 'Mam już zainstalowaną',
    sheetTitle: 'Jak zainstalować na telefonie',
    alreadyInstalledNote: 'Ta aplikacja jest już zainstalowana na tym urządzeniu.',
  },

  deleteData: {
    confirmWords: ['USUŃ', 'USUN'],
    importedTitle: 'Usunąć zaimportowaną historię?',
    allTitle: 'Usunąć wszystkie dane?',
    importedDescription:
      'Zostaną usunięte treningi z importu CSV razem z seriami. Treningi zrobione w aplikacji, plany i reszta zostają.',
    allDescription: 'Zostanie usunięte wszystko poza wbudowaną bazą ćwiczeń. Tego nie da się cofnąć.',
    listAria: 'Co zostanie usunięte',
    plans: (n: number) => `${n} ${p(n, 'plan', 'plany', 'planów')}`,
    notes: (n: number) => `${n} ${p(n, 'notatka', 'notatki', 'notatek')}`,
    measurements: (n: number) => `${n} ${p(n, 'pomiar ciała', 'pomiary ciała', 'pomiarów ciała')}`,
    customExercises: (n: number) => `${n} ${p(n, 'własne ćwiczenie', 'własne ćwiczenia', 'własnych ćwiczeń')}`,
    settingsReset: 'ustawienia wrócą do domyślnych',
    backupLink: 'Najpierw zrób kopię zapasową',
    confirmPrompt: 'Wpisz USUŃ, aby potwierdzić',
    deleting: 'Usuwam…',
  },

  restMediaTitle: 'Przerwa',
  restPresets: {
    bell: 'Delikatny dzwonek',
    gong: 'Gong',
    twoTones: 'Dwa krótkie tony',
    beeps: 'Piknięcia (dawne)',
    vibrate: 'Tylko wibracja',
    silent: 'Cisza (tylko napis)',
  },
  themes: {
    banana: 'Bananowy',
    orange: 'Pomarańczowy',
    blue: 'Niebieski',
    violet: 'Fioletowy',
    pink: 'Różowy',
  },

  push: {
    errors: {
      denied: 'Powiadomienia są zablokowane. Włącz je w Ustawieniach telefonu → Powiadomienia → Banana Gym i spróbuj ponownie.',
      unsupported: 'Ten telefon albo przeglądarka nie obsługuje powiadomień.',
      error: 'Nie udało się połączyć z serwerem powiadomień. Sprawdź internet i spróbuj ponownie.',
    },
    promptTitle: 'Powiadomienie o końcu przerwy?',
    promptErrorSuffix: (error: string) => `${error} Możesz to włączyć później w Ustawieniach › Koniec przerwy.`,
    promptBody:
      'Przy zablokowanym telefonie przyjdzie „Koniec przerwy”. Na serwer trafia tylko anonimowy adres powiadomień i godzina końca przerwy z nazwą ćwiczenia.',
    turnOn: 'Włącz',
    notNow: 'Nie teraz',
    settingLabel: 'Powiadomienie przy zablokowanym ekranie',
    iosNeedsInstall: 'Na iPhonie działa tylko w aplikacji dodanej do ekranu początkowego (iOS 16.4 lub nowszy).',
    settingInfo:
      'Gdy aplikacja jest schowana albo telefon zablokowany, na koniec przerwy przyjdzie powiadomienie „Koniec przerwy”. Żeby to działało, telefon wysyła na nasz serwer tylko anonimowy adres powiadomień, godzinę końca przerwy i jej opis (numer serii i nazwę ćwiczenia). Ciężary, historia i plany zostają w telefonie. Wpis znika z serwera zaraz po wysłaniu powiadomienia.',
    monthLabel: 'Podsumowanie miesiąca — powiadomienie',
    monthInfo:
      '1. dnia miesiąca o 18:00 przyjdzie „Twój listopad w skrócie czeka 🍌”. Serwer zna tylko anonimowy adres powiadomień i język; liczby liczy telefon.',
    restTitle: 'Koniec przerwy',
    restFallback: 'Czas na kolejną serię',
    restWarmup: (name: string) => `Rozgrzewka · ${name}`,
    restSet: (nr: number, name: string) => `Seria ${nr} · ${name}`,
  },

  undoable: {
    planNotFound: 'Nie znaleziono planu',
    dayNotFound: 'Nie znaleziono dnia',
    exerciseNotFound: 'Nie znaleziono ćwiczenia',
    workoutNotFound: 'Nie znaleziono treningu',
    measurementNotFound: 'Nie znaleziono pomiaru',
  },

  language: {
    title: 'Język / Language',
    pl: 'Polski',
    en: 'English',
  },

  title: 'Ustawienia',
  kg: (n: number) => `${String(n).replace('.', ',')} kg`,
  after: {
    next: 'Przejdź do następnego ćwiczenia',
    list: 'Pokaż listę ćwiczeń',
    stay: 'Zostań na ćwiczeniu',
  },
  newExercise: {
    title: 'Nowe ćwiczenie w planie',
    hint: 'Te wartości dostaje każde nowo dodane ćwiczenie. Zmiana nie wpływa na ćwiczenia już zapisane w planach.',
    rest: 'Przerwa',
    sets: 'Serie',
    warmupSets: 'Serie rozgrzewkowe',
    reps: 'Powtórzenia',
    repsFrom: 'Powtórzenia od',
    repsTo: 'Powtórzenia do',
  },
  effort: {
    title: 'Jak ciężko trenujesz?',
    hint: 'Jeśli oceniasz trudność serii, podpowiedź porówna ją z tym celem.',
  },
  motivation: {
    title: 'Motywacja',
    hint: 'Tydzień (od poniedziałku do niedzieli) liczy się do serii na ekranie Start, gdy zrobisz tyle treningów.',
    weeklyGoal: 'Cel: treningi w tygodniu',
  },
  restEnd: {
    title: 'Koniec przerwy',
    hint: 'Na koniec przerwy zawsze pojawia się duży napis „Koniec przerwy!”. Dźwięk gra też przy wyciszonym iPhonie, gdy aplikacja jest otwarta. Wibracja działa tylko na Androidzie (na iPhonie przy „Tylko wibracja” zobaczysz sam napis).',
    previewAria: (label: string) => `Posłuchaj: ${label}`,
    preview: 'Posłuchaj',
    ticks: 'Odliczanie 3-2-1 (ciche tyknięcia)',
    vibration: 'Wibracja',
    backgroundAudio: 'Graj w tle (eksperymentalne)',
    breakSilent: 'Graj przy wyciszonym iPhonie',
    breakSilentOnHint:
      'Dźwięk zagra też z wyciszonym telefonem, ale zatrzyma muzykę z innych aplikacji (np. Spotify) — trzeba ją wznowić ręcznie.',
    breakSilentOffHint:
      'Muzyka z innych aplikacji gra dalej (na moment się ścisza). Gdy telefon jest wyciszony przełącznikiem, dźwięku nie będzie — koniec przerwy widać na ekranie.',
    androidBgHint:
      'Graj w tle: przerwa gra jako cichy plik audio z dźwiękiem na końcu, więc zagra też przy wygaszonym ekranie. Zużywa więcej baterii i może zatrzymać muzykę z innych aplikacji (np. Spotify); wibracja przy wygaszonym ekranie nie działa.',
    androidNoBgHint:
      'Wygaszony ekran: Android usypia aplikację, więc dźwięk może zagrać dopiero po powrocie do niej. Na treningu aplikacja sama nie wygasza ekranu — nie wyłączaj go przyciskiem albo włącz „Graj w tle”.',
    iosPushHint:
      'Zablokowany telefon: iPhone usypia aplikację, więc dźwięk aplikacji nie zagra — zamiast niego przyjdzie powiadomienie „Koniec przerwy”.',
    iosNoPushHint:
      'Zablokowany telefon: iPhone usypia aplikację i dźwięk zagra dopiero po powrocie do niej. Na treningu aplikacja sama nie wygasza ekranu — nie blokuj go przyciskiem.',
  },
  afterExercise: {
    title: 'Po ukończeniu ćwiczenia',
    hint: 'Co robi trening po zaliczeniu ostatniej serii ćwiczenia. Przerwa liczy się dalej.',
  },
  appearance: {
    title: 'Wygląd',
    hint: 'Kolor przycisków i wyróżnień. Ustawienie tylko na tym telefonie.',
  },
  advanced: {
    title: 'Zaawansowane',
    hint: 'Ocena trudności: przy każdej serii pojawi się przycisk „Trudność” z listą RPE (ile powtórzeń zostało jeszcze w zapasie). Pole jest opcjonalne.',
    showRir: 'Ocena trudności serii (RPE/RIR)',
    askDifficulty: 'Pytaj o trudność po zaliczeniu serii',
  },
  data: {
    title: 'Dane',
    backup: 'Kopia zapasowa',
    cloud: 'Kopia w chmurze',
    cloudOn: 'włączona',
    cloudOff: 'wyłączona',
    importHistory: 'Importuj historię',
    planFromHistory: 'Odtwórz plan z historii',
    errorReports: 'Wysyłaj raporty błędów',
    errorReportsHint:
      'Gdy coś się zepsuje, aplikacja wysyła autorowi wersję, treść błędu, nazwę ekranu i model telefonu — bez treningów, ciężarów, notatek ani nazw.',
  },
  weight: {
    title: 'Ciężar',
    step: 'Krok ciężaru',
    bar: 'Waga gryfu',
    plateCalculator: 'Kalkulator talerzy',
    platesLabel: 'Dostępne talerze',
    removePlateAria: (weight: string) => `Usuń talerz ${weight}`,
    noPlates: 'brak — sam gryf',
    newPlateAria: 'Nowy talerz (kg)',
    newPlatePlaceholder: 'np. 0,5',
    addPlate: 'Dodaj talerz',
    plateError: 'Wpisz ciężar talerza, np. 0,5',
  },
  recommend: {
    row: 'Poleć znajomemu',
    title: 'Poleć znajomemu',
    intro: 'Wyślij link albo pokaż kod QR. Aplikacja jest darmowa, bez konta i bez reklam.',
    qrLabel: 'Kod QR z linkiem do Banana Gym',
    qrHint: 'Znajomy skanuje kod aparatem telefonu i otwiera link.',
    linkLabel: 'Link do aplikacji',
    shareTitle: 'Banana Gym',
    shareText: 'Banana Gym: darmowa aplikacja do śledzenia treningów na siłowni. Otwórz link i dodaj ją do ekranu początkowego:',
    tooLong: 'Link jest za długi na kod QR.',
    installTitle: 'Jak zainstalować',
    installHint: 'Po otwarciu linku znajomy dodaje aplikację do ekranu początkowego:',
  },
  about: {
    title: 'O aplikacji',
    installGuide: 'Jak zainstalować na telefonie',
    version: 'Wersja',
    whatsNew: 'Co nowego',
    licensePrefix: 'Licencja GNU AGPL v3.0 —',
    sourceCode: 'kod źródłowy',
    exercisesPrefix: 'Ćwiczenia:',
    withPhotos: '(ze zdjęciami) i opisy z katalogu',
    noPhotos: '(AGPL v3.0, bez zdjęć).',
  },
  danger: {
    title: 'Usuń dane',
    hint: 'Tego nie da się cofnąć. Najpierw zrób kopię zapasową.',
    importedDeleted: (workouts: string, sets: string) =>
      `Usunięto zaimportowaną historię: ${workouts}, ${sets}.`,
    deleteImported: 'Usuń zaimportowaną historię',
    deleteAll: 'Usuń wszystkie dane',
  },
};

export default pl;
