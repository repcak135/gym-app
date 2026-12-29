// "Co nowego" — what changed in each version, in plain Polish for the people using the app.
// Newest first. Every user-visible release bumps the version in package.json and adds an entry here,
// plus the same items in English in changelog-en.json (shown in the English version).
import { getLang } from '../i18n/lang';
import changelogEn from './changelog-en.json';

export interface ChangelogEntry {
  /** Same as package.json, e.g. "0.9.0". */
  version: string;
  /** Release day, YYYY-MM-DD. */
  date: string;
  items: string[];
}

/** The entry's items in the app language (English falls back to Polish when missing). */
export function entryItems(entry: ChangelogEntry, lang = getLang()): string[] {
  return (lang === 'en' && (changelogEn as Record<string, string[]>)[entry.version]) || entry.items;
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '0.9.49',
    date: '2026-12-30',
    items: [
      'Pucharek w historii ćwiczenia nie trafia już do lżejszej serii, gdy cięższą udało się zrobić z tą samą liczbą powtórzeń. Poprawia się to też w starych treningach.',
    ],
  },
  {
    version: '0.9.48',
    date: '2026-12-29',
    items: [
      'Nowy telefon nie nadpisze kopii w chmurze ani nie obniży wyników w rankingu. Gdy konto ma kopię, po zalogowaniu aplikacja pyta, czy ją przywrócić. Można też wybrać wcześniejszą kopię.',
      'Uszkodzony albo niepełny plik kopii jest odrzucany, zanim cokolwiek zmieni w Twoich danych.',
      'Koniec przerwy działa pewniej, gdy wracasz do aplikacji z innego ekranu. Seria poprawiana w Historii ma właściwe pola: czas, dystans albo powtórzenia.',
      'Deska, bieganie i podobne: serie rozgrzewkowe z planu działają, a wolny trening zapisany jako plan zachowuje czas i dystans. Import przyjmuje też serie z samym dystansem.',
      'Wygodniej: dłuższe nazwy ćwiczeń w dwóch liniach, czytelniejsze daty na wykresie i liczba zaliczonych serii przy kończeniu treningu.',
    ],
  },
  {
    version: '0.9.47',
    date: '2026-12-21',
    items: [
      'Szybkie stukanie w „+” i „−” liczy każde stuknięcie: ciężar, powtórzenia i czas w treningu oraz liczba serii w planie.',
      'Zapomniany trening, zakończony dopiero po godzinie lub następnego dnia, ma czas do ostatniej serii i nie psuje statystyk.',
      '„Zalicz serię” przy włączonym stoperze zapisuje czas ze stopera. Cofnięcie serii zatrzymuje też przerwę.',
      'W Historii można poprawić czas i dystans serii, np. deski albo biegania.',
      'Trening zapisany jako dzień planu zachowuje superserie i cele czasowe. Dziesięć ćwiczeń z dopiskiem „wer. 2” ma normalne nazwy.',
    ],
  },
  {
    version: '0.9.46',
    date: '2026-12-19',
    items: [
      'Plan z szablonu albo od znajomego, dodany zaraz po pierwszym uruchomieniu aplikacji, nie zapisuje się już pusty.',
      'Po dodaniu kilku ćwiczeń naraz w treningu widać pierwsze z nich, a nie ostatnie.',
    ],
  },
  {
    version: '0.9.45',
    date: '2026-12-19',
    items: [
      'Koniec z tonami dziwnych wariacji w wyszukiwarce: najpierw widać klasyczne ćwiczenia (ponad 200 najpopularniejszych), od najbardziej znanych.',
      'Reszta czeka pod przyciskiem „Zaawansowane”. Ćwiczenia, których już używasz, i własne są zawsze na głównej liście.',
      'Filtr Mięśnie pokazuje najpierw ćwiczenia, w których wybrana partia pracuje najmocniej.',
    ],
  },
  {
    version: '0.9.44',
    date: '2026-12-08',
    items: [
      'Zmiany z treningu zapisane do planu: ćwiczenie dodane na początku albo w środku treningu trafia w to samo miejsce planu, a nie na koniec.',
    ],
  },
  {
    version: '0.9.43',
    date: '2026-12-08',
    items: [
      'Powiadomienie o końcu przerwy nie przyjdzie już po powrocie do aplikacji, nawet przy słabym zasięgu.',
      'Przywracanie kopii zapasowej nie nadpisze wbudowanego ćwiczenia, nawet z uszkodzonego pliku.',
    ],
  },
  {
    version: '0.9.42',
    date: '2026-12-08',
    items: [
      'Kopia w chmurze wysyła się też po poprawieniu starej serii, planu albo notatki, nie tylko po nowym treningu.',
      'Notatka przy ćwiczeniu nie przeskoczy już do innego ćwiczenia po szybkim przełączeniu.',
      'Aplikacja zostawiona otwarta na noc liczy cel tygodnia, kartę miesiąca i Statystyki od nowego dnia.',
      '„Usuń wszystkie dane” usuwa też własne nazwy ćwiczeń i zmienione sposoby pomiaru.',
      'Kolejne zabezpieczenia przed podwójnym dotknięciem: dodawanie ćwiczeń, zapis wagi, nowe ćwiczenie, usuwanie z planu.',
    ],
  },
  {
    version: '0.9.41',
    date: '2026-12-08',
    items: [
      'Koniec przerwy tuż po zakończeniu albo usunięciu treningu nie zgłasza już błędu.',
      'Szybkie dodawanie i usuwanie innych nazw ćwiczenia albo talerzy w Ustawieniach zapisuje każdą zmianę.',
      'Ponowne „Zapisz” przy nowym ćwiczeniu po błędzie nie tworzy jego kopii.',
      'Kopia w chmurze: gdy serwer jest pełny, Twoje starsze kopie zostają nienaruszone.',
    ],
  },
  {
    version: '0.9.40',
    date: '2026-12-08',
    items: [
      'Poprawki po dokładnym przeglądzie kodu. Szybkie podwójne dotknięcie „Rozpocznij trening” otwiera już tylko jeden trening, a podwójne dotknięcie „zaliczone” liczy serię raz.',
      'Wykres w Statystykach nie wyłącza się już po zmianie zakresu dat, gdy był zaznaczony punkt.',
      'Kod QR przy udostępnianiu nie pokazuje przez chwilę poprzedniego linku.',
      'Import z innej aplikacji pomija niemożliwe daty (np. 31 lutego), zamiast przenosić je na marzec.',
      'Ranking i powiadomienie o podsumowaniu miesiąca wysyłają zmiany po kolei, więc starsze dane nie nadpiszą nowszych.',
    ],
  },
  {
    version: '0.9.39',
    date: '2026-12-08',
    items: [
      'Nowe: Ustawienia › „Zgłoś błąd lub pomysł”. Wystarczy opisać, co nie działa albo czego brakuje, i dodać do 3 zrzutów ekranu oraz 1 nagranie ekranu. Przed wysłaniem widać dokładnie, co trafi do nas.',
    ],
  },
  {
    version: '0.9.38',
    date: '2026-12-08',
    items: [
      'Lista ćwiczeń w treningu: zmiana kolejności uchwytem ⠿ działa teraz płynnie. Przeciągana karta unosi się nad resztą, pozostałe rozsuwają się, a przerywana ramka pokazuje, gdzie wyląduje.',
      'Przy dłuższej liście wystarczy przytrzymać kartę przy górnej lub dolnej krawędzi ekranu, a lista sama się przewinie.',
      'Android: ikonka powiadomienia na pasku u góry to teraz banan, a nie biały kwadrat.',
    ],
  },
  {
    version: '0.9.37',
    date: '2026-12-08',
    items: [
      'Powiadomienie o końcu przerwy zgłasza serwerowi, kiedy naprawdę dotarło do telefonu (tylko czas i model przeglądarki, nic się nie zapisuje) — to pomaga znaleźć przyczynę opóźnień na Androidzie.',
    ],
  },
  {
    version: '0.9.36',
    date: '2026-12-08',
    items: [
      'Android: powiadomienie o końcu przerwy wibruje i zostaje na ekranie, dopóki go nie dotkniesz — łatwiej je zauważyć przy zablokowanym telefonie. Jeśli dalej przychodzi po cichu: Informacje o aplikacji › Powiadomienia › „Alarmujące” i „Pokaż na ekranie blokady”, a w Bateria › „Bez ograniczeń” (też dla Chrome).',
    ],
  },
  {
    version: '0.9.35',
    date: '2026-12-05',
    items: [
      'Podsumowanie miesiąca: „Udostępnij obrazek” najpierw pokazuje podgląd obrazka. Stamtąd „Wyślij” (np. do Messengera) albo „Zapisz obrazek”. Na iPhonie można też przytrzymać obrazek, żeby zapisać go w Zdjęciach.',
      'Przy wysyłaniu iPhone powinien teraz pokazać miniaturę obrazka zamiast samej ikony pliku PNG.',
    ],
  },
  {
    version: '0.9.34',
    date: '2026-12-05',
    items: [
      'Podsumowanie miesiąca: przez pierwszy tydzień miesiąca na Starcie widać „Listopad w skrócie” — treningi (w porównaniu z miesiącem wcześniej), objętość, nowe rekordy, najczęstsze ćwiczenie, czas treningów i zmiana masy ciała. Kartę można zamknąć krzyżykiem.',
      'Dotknięcie karty otwiera szczegóły z przyciskiem „Udostępnij obrazek” — gotowa grafika do wysłania znajomym (bez masy ciała i bez imienia).',
      'Statystyki › Podsumowania miesięcy: wszystkie wcześniejsze miesiące z treningami, także listopad.',
      '1. dnia miesiąca o 18:00 przychodzi powiadomienie „Twój listopad w skrócie czeka 🍌” (gdy powiadomienia o końcu przerwy są włączone). Wyłączysz je w Ustawieniach › Koniec przerwy. Liczby liczy telefon — serwer ich nie zna.',
    ],
  },
  {
    version: '0.9.33',
    date: '2026-12-05',
    items: [
      'Import historii: wyraźna informacja, że plik z innej aplikacji też warto wybrać — jeśli go nie rozpoznamy, można wysłać nam próbkę, a obsługę dodamy.',
    ],
  },
  {
    version: '0.9.32',
    date: '2026-12-05',
    items: [
      'Import historii: czytelna lista obsługiwanych aplikacji (Gym Day, Strong, Hevy, Lyfta) i gdzie w każdej znaleźć eksport.',
      'Import przyjmuje też pliki Excel (.xlsx) z tych aplikacji.',
      'Plik z nieznanej aplikacji: zamiast błędu można wysłać nam próbkę (nagłówek i najwyżej 20 wierszy, bez nicku i konta) — przed wysłaniem widać dokładnie, co pójdzie. Dodamy obsługę w kolejnej wersji.',
    ],
  },
  {
    version: '0.9.31',
    date: '2026-12-05',
    items: [
      'Na ekranie Start, obok ustawień, jest mały przycisk z wagą ciała (np. „82,5 kg”). Dotknij, wpisz dzisiejszą wagę i zapisz — trafi do Statystyki › Ciało.',
    ],
  },
  {
    version: '0.9.30',
    date: '2026-12-05',
    items: [
      'Ranking: pod „Tydzień” widać daty tygodnia (np. 30.11 – 6.12, pon.–niedz.). Trening z poniedziałku 30.11 liczy się do tego tygodnia, ale do listopada — stąd inna liczba w tygodniu i w miesiącu.',
      'Ranking › Miesiąc: strzałki ‹ › pokazują poprzednie miesiące, od listopada 2026 (start rankingu).',
      'Aplikacja przesyła liczbę treningów z zakończonych miesięcy, więc stare miesiące nie znikają z rankingu.',
    ],
  },
  {
    version: '0.9.29',
    date: '2026-12-05',
    items: [
      'Mądrzejsza podpowiedź ciężaru: gdy wyszło wyraźnie poniżej zakresu, proponuje mniejszy ciężar (np. „za ciężko — weź 52,5 kg i zrób 8”), zamiast w kółko „dorzuć 1”.',
      'Podpowiedź patrzy na serie zrobione dziś: gdy seria 1 wyszła ciężko albo poniżej celu, seria 2 nie każe dokładać; gdy poszła lekko — proponuje 1 powtórzenie więcej.',
      'Ćwiczenia z masą ciała: przy 3 lub więcej powtórzeniach ponad zakres podpowiedź proponuje dodatkowe obciążenie (pas lub kamizelka).',
      'Pierwszy raz z ćwiczeniem: podpowiedź, jak dobrać ciężar na start.',
      'Poprawka: po „Zastosuj −10%” komunikat „3 treningi bez postępu” nie wraca od razu na następnym treningu, a przy ćwiczeniach na czas (np. plank) już się nie pokazuje.',
    ],
  },
  {
    version: '0.9.28',
    date: '2026-12-05',
    items: [
      'Poprawka: „Ostatnia kopia w chmurze” liczy dni według kalendarza. Kopia z wczoraj 16:12 oglądana dziś rano pokazuje się jako „wczoraj”, a nie „dzisiaj”.',
      'Ranking odświeża się sam: zaraz po zakończonym treningu, po powrocie do aplikacji i co minutę, gdy ekran rankingu jest otwarty — widać też nowe wyniki znajomych.',
      'Jeśli zablokujesz telefon od razu po „Zakończ trening”, wynik i tak trafia do rankingu od razu, a nie dopiero przy następnym otwarciu.',
    ],
  },
  {
    version: '0.9.27',
    date: '2026-12-04',
    items: [
      'Nowe: import historii ze Strong, Hevy i Lyfta (plik CSV). Ustawienia → Dane → Importuj historię — aplikacja sama rozpoznaje, skąd jest plik. Na ekranie importu jest podpowiedź, gdzie w każdej aplikacji znaleźć eksport.',
      'Rozgrzewki oznaczone w tamtych aplikacjach wchodzą jako rozgrzewki, a ćwiczenia na czas (np. deska) razem z czasem. Ćwiczenia, których nie ma w bazie, można dopasować albo dodać jako własne — tak samo jak przy Gym Day.',
      'Ponowny import tego samego pliku nie dubluje treningów.',
    ],
  },
  {
    version: '0.9.26',
    date: '2026-12-04',
    items: [
      'Nowe: „Poleć znajomemu” — na górze Ustawień i na ekranie startowym. Wyślij link albo pokaż duży kod QR; pod spodem jest instrukcja instalacji na iPhonie i Androidzie.',
      'W trakcie treningu można zmienić długość przerwy: dotknij „przerwa 2:00” pod nazwą ćwiczenia. Zmiana działa w tym treningu, a po zaznaczeniu „Zapisz też w planie” — także w planie.',
      'Na liście wszystkich ćwiczeń w treningu każde ćwiczenie ma przycisk zamiany (dwie strzałki). Ćwiczenia ze zrobionymi seriami nie da się zamienić, żeby serie nie przeszły na inne ćwiczenie — wtedy dodaj nowe.',
    ],
  },
  {
    version: '0.9.25',
    date: '2026-12-03',
    items: [
      'Nowe: angielska wersja aplikacji. Przełącznik „Język / Language” jest na samej górze Ustawień — cała aplikacja zmienia się od razu, razem z nazwami ćwiczeń, opisami i poradami.',
      'Po polsku wszystko wygląda tak samo jak wcześniej. Nowa instalacja na telefonie po angielsku startuje po angielsku, a dotychczasowi użytkownicy zostają przy polskim.',
      'Wybrany język zapisuje się w kopii zapasowej i wraca po jej przywróceniu.',
    ],
  },
  {
    version: '0.9.24',
    date: '2026-11-28',
    items: [
      'Porządki w bazie ćwiczeń: 165 zdublowanych ćwiczeń połączonych w jedno (np. dwa „Spacery farmera”, „Unoszenie hantli bokiem” i „…stojąc”, kopie „widok z boku” i „kontrola formy”). Łatwiej znaleźć właściwe.',
      'Historia, plany, rekordy, notatki i ustawienia ze zdublowanych ćwiczeń przeszły na to, które zostało — nic nie znika. Stare nazwy dalej działają w wyszukiwarce i przy imporcie, a starsza kopia zapasowa też się przywróci.',
      'Kilka ćwiczeń o tej samej nazwie, a innym ruchu, dostało dokładniejsze nazwy, np. „Pompki na poręczach (na triceps)” i „(na klatkę)”, „Spięcia brzucha” i „Brzuszki”, wyciskania „w siadzie” i „stojąc”.',
    ],
  },
  {
    version: '0.9.23',
    date: '2026-11-28',
    items: [
      'Nowe: kopia w chmurze (Ustawienia › Dane › Kopia w chmurze) dla osób z kontem w Rankingu. Wysyła się sama po treningu, a na nowym telefonie wystarczy zalogować się i przywrócić.',
      'Kopia jest zaszyfrowana Twoim hasłem. Właściciel aplikacji może ją odzyskać, jeśli zgubisz hasło. Nikt inny nie odczyta jej na serwerze.',
      'Razem z kopią idzie anonimowo lista ćwiczeń (nazwy z katalogu i liczba serii, bez nicku, dat i ciężarów) — pomaga wybrać kolejne ćwiczenia do rankingu. Można to wyłączyć na ekranie kopii w chmurze.',
    ],
  },
  {
    version: '0.9.22',
    date: '2026-11-28',
    items: ['Ranking: przycisk „i” przy tabeli Ławka (DOTS) wyjaśnia, jak liczymy punkty — z przykładem.'],
  },
  {
    version: '0.9.21',
    date: '2026-11-28',
    items: [
      'Ranking: Tydzień | Miesiąc dotyczy już tylko liczby treningów. Ławka (DOTS) to teraz rekord wszech czasów — najlepszy wynik z całej historii, przeliczony na wagę ciała z dnia, w którym go zrobiono.',
    ],
  },
  {
    version: '0.9.20',
    date: '2026-11-27',
    items: [
      'Nowe: Ranking znajomych (Statystyki › Ranking znajomych). Dołączenie jest dobrowolne: nick i hasło, bez maila. Dwie tabele — liczba treningów w tygodniu i miesiącu oraz punkty DOTS z wyciskania na płaskiej ławce ze sztangą (najcięższy zaliczony ciężar, min. 1 powtórzenie, przeliczony na wagę ciała).',
      'Co trafia na serwer: tylko nick, liczba treningów i punkty — i tylko to, co zaznaczysz. Waga ciała, płeć, kilogramy i historia zostają w telefonie. Hasło nie opuszcza telefonu.',
      'Ustawienia › Konto: zmiana tego, co pokazujesz, zmiana hasła, wylogowanie i „Opuść ranking”, które usuwa Twoje konto i wyniki z serwera. Na nowym telefonie zaloguj się tym samym nickiem i hasłem.',
    ],
  },
  {
    version: '0.9.19',
    date: '2026-11-27',
    items: [
      'Raporty błędów: gdy coś się zepsuje, aplikacja wysyła autorowi wersję, treść błędu, nazwę ekranu i model telefonu (np. „iPhone, iOS 26”) — bez treningów, ciężarów, notatek ani nazw. Wyłączysz to w Ustawieniach › Dane › „Wysyłaj raporty błędów”.',
    ],
  },
  {
    version: '0.9.18',
    date: '2026-11-27',
    items: [
      'Przy pierwszym treningu aplikacja raz zapyta: „Powiadomienie o końcu przerwy?”. „Włącz” od razu włącza powiadomienie przy zablokowanym telefonie, „Nie teraz” — więcej nie pyta (przełącznik zostaje w Ustawieniach › Koniec przerwy).',
    ],
  },
  {
    version: '0.9.17',
    date: '2026-11-27',
    items: [
      'Nowe: powiadomienie „Koniec przerwy” przy zablokowanym telefonie. Włącz w Ustawieniach › Koniec przerwy › „Powiadomienie przy zablokowanym ekranie” (domyślnie wyłączone). Na iPhonie działa w aplikacji dodanej do ekranu początkowego.',
      'Co wychodzi z telefonu, gdy to włączysz: anonimowy adres powiadomień, godzina końca przerwy i jej opis (numer serii i nazwa ćwiczenia) — tylko wtedy, gdy schowasz aplikację w trakcie przerwy. Ciężary, historia i plany zostają w telefonie, a wpis znika z serwera zaraz po wysłaniu powiadomienia.',
      'Gdy aplikacja jest na ekranie, powiadomienie nie przychodzi — gra zwykły dźwięk końca przerwy.',
    ],
  },
  {
    version: '0.9.16',
    date: '2026-11-26',
    items: [
      'Statystyki › Serie na mięsień: nowa opcja „Suma” (domyślna) — mięśnie główne i pomocnicze razem. Seria liczy się raz dla każdej grupy, którą pracuje.',
    ],
  },
  {
    version: '0.9.15',
    date: '2026-11-26',
    items: [
      'Po ostatniej serii trening nie przeskakuje do następnego ćwiczenia, jeśli coś jeszcze klikasz (np. ocenę trudności) albo masz otwarte okienko.',
      'Okienka w treningu (trudność, rozgrzewka, talerze, podpowiedź) zawsze są na środku ekranu i da się je zamknąć.',
    ],
  },
  {
    version: '0.9.14',
    date: '2026-11-26',
    items: [
      'Naprawiony błąd: po powrocie do aplikacji ekran treningu potrafił się wyłożyć („Coś poszło nie tak”). Trening, który się zepsuł, otwiera się już normalnie.',
    ],
  },
  {
    version: '0.9.13',
    date: '2026-11-26',
    items: [
      'Zamiast pustego ekranu przy błędzie aplikacja pokazuje, co się stało, i przycisk „Wróć na Start” (albo „Napraw”). Dane zostają nietknięte.',
    ],
  },
  {
    version: '0.9.12',
    date: '2026-11-26',
    items: [
      'Po końcu przerwy pasek na dole zostaje: „Koniec przerwy +0:45” na zielono — widać, ile minęło. Znika przy następnej serii albo po „Zamknij”.',
    ],
  },
  {
    version: '0.9.11',
    date: '2026-11-26',
    items: [
      'Przerwę widać na każdym ekranie — np. w Statystykach czy Historii pasek z czasem jest nad dolnym menu. Dotknij czasu, żeby wrócić do treningu.',
      'Dźwięk i „Koniec przerwy!” działają też wtedy, gdy nie jesteś na ekranie treningu.',
    ],
  },
  {
    version: '0.9.10',
    date: '2026-11-26',
    items: [
      'Trening nic nie zmienia sam: na start każda seria ma dokładnie to samo, co ostatnio.',
      'Podpowiedź progresji jest tylko propozycją — przycisk „Zastosuj” obok niej wpisze ją do serii, jeśli chcesz.',
      'iPhone: aplikacja nie zatrzymuje już muzyki (np. Spotify) — ani po powrocie do niej, ani na koniec przerwy. Dźwięk na moment ją ścisza. Kto woli dźwięk mimo wyciszonego telefonu: Ustawienia › Koniec przerwy › „Graj przy wyciszonym iPhonie” (wtedy muzyka się zatrzyma).',
    ],
  },
  {
    version: '0.9.9',
    date: '2026-11-26',
    items: [
      'Polskie nazwy ćwiczeń są teraz na pierwszym miejscu — w liście, treningu, planach, historii i statystykach. Angielska nazwa jest mniejsza, pod spodem.',
      'Wyszukiwarka dalej zna obie nazwy i slang. Ćwiczenie, którego nazwa dokładnie pasuje do wpisanego tekstu, jest na górze listy.',
    ],
  },
  {
    version: '0.9.8',
    date: '2026-11-25',
    items: [
      'Polskie nazwy dla kolejnych 525 ćwiczeń — m.in. Wypychanie nóg na suwnicy, Face pull, Deska, Martwy ciąg sumo.',
      'Wskazówki trenera (na karcie ćwiczenia) dla ponad 400 kolejnych ćwiczeń: ustawienie, zakres ruchu, najczęstsze błędy.',
      'Superserie: przerwa jest jedna — po całej rundzie. W planie ustawiasz ją przy ostatnim ćwiczeniu superserii.',
      'Przycisk generatora rozgrzewki nazywa się teraz „Dobierz rozgrzewkę”, żeby nie mylił się z polem „Rozgrzewka”.',
      'Teksty w aplikacji są neutralne — bez form tylko męskich.',
    ],
  },
  {
    version: '0.9.7',
    date: '2026-11-25',
    items: [
      'Porządki: większe przyciski w treningu, w planie („Połącz z następnym”) i w Ustawieniach — łatwiej trafić palcem.',
      'Serie na czas i dystans (np. deska) liczą się w kalendarzu aktywności i w seriach na mięsień w tygodniu.',
      '„Co nowego” otwiera się od początku listy, a nie przewinięte na dół.',
      'Ćwiczenia na czas i dystans: pole „Czas” (i „Dystans”) jest teraz nad opcjonalnym ciężarem.',
      'Drobne poprawki wyglądu w superseriach i w formularzu nowego ćwiczenia.',
      'Kopia zapasowa zapamiętuje też motyw kolorów.',
    ],
  },
  {
    version: '0.9.6',
    date: '2026-11-25',
    items: [
      'Wyszukiwarka zna siłowniany slang: „allahy”, „francuz”, „OHP”, „spiętki”, „wiosło”, „narciarz”, „żuraw” i wiele innych. Pod nazwą widać, która nazwa pasuje.',
      'Własne nazwy: na karcie ćwiczenia w „Inne nazwy” dopiszesz, jak mówicie na nie na Twojej siłowni — wyszukiwarka też je znajdzie (są w kopii zapasowej).',
      'Nie ma ćwiczenia? „Utwórz własne ćwiczenie” na górze wyników — także w trakcie treningu. Nazwa wpisze się z wyszukiwania, a nowe ćwiczenie od razu się doda.',
      'W treningu edycja serii otwiera się zaraz pod serią, którą dotkniesz, a nie na dole listy.',
      'Koniec przerwy przy wygaszonym ekranie: po powrocie do aplikacji zagra dźwięk i zobaczysz, ile minęło (np. „Przerwa skończyła się 0:45 temu”). Telefon usypia aplikację po wygaszeniu ekranu, więc najlepiej nie wyłączaj go na treningu.',
      'Android: nowa opcja „Graj w tle (eksperymentalne)” w Ustawieniach › Koniec przerwy — dźwięk zagra też przy wygaszonym ekranie. Zużywa więcej baterii i może zatrzymać muzykę z innych aplikacji.',
    ],
  },
  {
    version: '0.9.5',
    date: '2026-11-25',
    items: [
      'Nowa nazwa: Banana Gym i nowa ikona — banan wyciskający sztangę na ławce.',
      'Motywy kolorów (Ustawienia › Wygląd): domyślnie bananowy żółty, do wyboru też pomarańczowy, niebieski, fioletowy i różowy. Wybór działa tylko na tym telefonie.',
      'iPhone: zainstalowana aplikacja zachowuje starą nazwę i ikonę, dopóki nie usuniesz jej z ekranu i nie dodasz ponownie. Uwaga: usunięcie aplikacji kasuje jej dane! Najpierw zrób kopię (Ustawienia › Kopia zapasowa), potem usuń ikonę, dodaj aplikację ponownie z Safari i wczytaj kopię.',
    ],
  },
  {
    version: '0.9.4',
    date: '2026-11-25',
    items: [
      'W „Co nowego” strzałkami (albo przesunięciem palcem) obejrzysz też, co dodaliśmy w poprzednich wersjach.',
    ],
  },
  {
    version: '0.9.3',
    date: '2026-11-25',
    items: [
      'Barki podzielone na przód, bok i tył: w filtrze „Mięśnie”, przy zamianie ćwiczenia (najpierw ta sama część barku), w seriach na mięsień (rozwiń „Barki”) i na sylwetce.',
      'Przy własnym ćwiczeniu na barki możesz zaznaczyć, którą część ćwiczy.',
    ],
  },
  {
    version: '0.9.2',
    date: '2026-11-25',
    items: [
      'Superserie i obwody: połącz 2–3 ćwiczenia w planie albo w trakcie treningu — robisz po jednej serii z każdego, a przerwa jest dopiero po rundzie.',
      'Ćwiczenia na czas i dystans: deska i inne utrzymania ze stoperem, spacer farmera w metrach, bieżnia i rower z czasem i kilometrami. Rodzaj ćwiczenia zmienisz na jego karcie.',
      'Przycisk „Rozgrzewka” przy ćwiczeniu proponuje lżejsze serie przed właściwym ciężarem (np. sam gryf, potem ok. 40%, 60% i 80%).',
      'Gotowe plany do wyboru (Plany › „Dodaj z szablonu”): FBW dla początkujących — wersje dla kobiet i mężczyzn — oraz plan 4-dniowy dla średnio zaawansowanych, z opisem, dla kogo są i jak z nimi robić postępy.',
      'Długie okienka (np. „Co nowego”) mają teraz stały nagłówek i wygodny odstęp przy przewijaniu.',
    ],
  },
  {
    version: '0.9.1',
    date: '2026-11-24',
    items: [
      'Podpowiedź dla każdej serii osobno: każda seria ma swój cel i krótkie wyjaśnienie, np. „Ostatnio 9 powtórzeń — dorzuć 1”. Przycisk „?” tłumaczy, jak to działa.',
      'Nowe ustawienie „Jak ciężko trenujesz?” — jeśli oceniasz trudność serii, podpowiedź bierze to pod uwagę.',
      'Gdy przez 3 treningi nic nie rośnie, aplikacja zaproponuje zejście o ok. 10% na ten trening.',
      'Kolejność ćwiczeń zmienisz w trakcie treningu: przeciągnij na liście albo „Przesuń wyżej/niżej” w opcjach. Po treningu możesz zapisać nową kolejność w planie.',
      'Nowe dźwięki końca przerwy (dzwonek, gong, dwa tony…) z przyciskiem „Posłuchaj” i osobnym włącznikiem odliczania 3-2-1.',
    ],
  },
  {
    version: '0.9.0',
    date: '2026-11-24',
    items: [
      'Plany treningowe z dniami i ćwiczeniami — możesz je wysłać znajomemu linkiem albo kodem QR.',
      'Trening na żywo: ciężar i powtórzenia wpisane z ostatniego razu, podpowiedź, kiedy dołożyć ciężar, i licznik przerwy z dźwiękiem.',
      'Ponad 4700 ćwiczeń ze zdjęciami lub opisem, polskimi nazwami i radami. Przy dodawaniu ćwiczenia do planu lub treningu działają teraz te same filtry „Mięśnie” i „Sprzęt” co w zakładce Ćwiczenia.',
      'Zamiana ćwiczenia w trakcie treningu pokazuje najpierw ćwiczenia na ten sam mięsień (np. „Podobne (barki)”), a dopiero potem pozostałe — wyszukiwarka dalej znajduje wszystko.',
      'W trakcie treningu pod „Opis” zobaczysz zdjęcia, rady i instrukcję ćwiczenia, a w „Statystykach” także swoje rekordy.',
      'Czytelna historia: każdy trening, każda seria, rozgrzewki, ocena trudności (RPE) i puchar przy rekordzie.',
      'Statystyki: cel treningów w tygodniu, seria tygodni z rzędu, serie na mięsień, rekordy i odznaki, kalendarz całego roku.',
      'Pomiary ciała (waga, obwody) z wykresami.',
      'Import historii z pliku CSV, kopia zapasowa do pliku i odtworzenie planu z ostatnich treningów.',
      'Instrukcja instalacji na telefonie (iPhone, Android, komputer) na ekranie Start przy pierwszym otwarciu strony w przeglądarce; potem w Ustawieniach › „Jak zainstalować na telefonie”.',
      'Wszystko zostaje w Twoim telefonie i działa bez internetu.',
    ],
  },
];
