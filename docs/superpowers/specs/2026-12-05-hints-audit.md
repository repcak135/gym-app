# Audyt podpowiedzi ciężaru i powtórzeń (0.9.29)

Data: 2026-12-05. Kod: `src/data/setTargets.ts`, widok: `src/components/workout/ExercisePanel.tsx`.

## Podsumowanie dla właściciela (po polsku, krótko)

**Czy logika była dobra?** W większości tak. Zasada „dokładaj po 1 powtórzeniu do górnej granicy, potem +krok i od dołu zakresu” to klasyczna *double progression* i zgadza się ze źródłami. Ocena trudności (RIR/RPE) jest czytana rozsądnie.

**Co było źle (7 rzeczy):**
1. Za ciężko → nigdy mniej. 60 kg × 4 w zakresie 8–12 dawało „dorzuć 1” (60 × 5) w nieskończoność. Teraz: „za ciężko — weź 52,5 kg i zrób 8”.
2. Ignorowało dzisiejsze serie. Gdy seria 1 wyszła ciężko albo poniżej celu, seria 2 i tak kazała dokładać. Teraz bierze pod uwagę serię zrobioną przed chwilą.
3. Masa ciała: +1 powtórzenie bez końca (16, 17, 18…). Teraz przy 3+ ponad zakres proponuje obciążenie (pas/kamizelka).
4. Pierwszy raz z ćwiczeniem: brak jakiejkolwiek podpowiedzi. Teraz: „Pierwszy raz — dobierz ciężar na 8–12 powt. z 1–2 w zapasie”.
5. **Nowy błąd znaleziony w audycie:** po „Zastosuj −10%” (deload) następny trening **znowu** pokazywał „3 treningi bez postępu”, bo lżejszy trening liczył się jako „brak postępu”. Teraz lżejszy trening = nowy start.
6. **Nowy błąd:** ćwiczenia na czas (np. plank) po 4 treningach zawsze pokazywały „bez postępu — zejdź o 10%”, bo nie mają powtórzeń do porównania. Teraz komunikat tylko dla serii na powtórzenia z ciężarem.
7. Martwy kod (`suggestProgression`, `progressionText`) — usunięty.

**Co zostało bez zmian (Twoje decyzje):** na górze zakresu +krok i start od dołu (30×10 w 6–10 → 32,5 × 6); spadek powtórzeń między seriami jest normalny i nie jest wyrównywany; podpowiedź to tylko propozycja z przyciskiem „Zastosuj”.

## Źródła

1. Double progression — praca w zakresie, po dojściu do górnej granicy więcej ciężaru i powrót w dół zakresu: [StrengthLog](https://www.strengthlog.com/increase-reps-or-weight/), [RippedBody](https://rippedbody.com/progression/), [Legion](https://legionathletics.com/double-progression). Progi (ile serii na górze) to wiedza trenerska, nie wynik badań.
2. Plotkin i in. 2022 (RCT, 43 osoby, 8 tyg.): progresja ciężarem i progresja powtórzeniami dają podobne efekty siły i masy — [PMC9528903](https://pmc.ncbi.nlm.nih.gov/articles/PMC9528903). Wniosek: +1 powtórzenie na serię to rozsądna droga, nie trzeba się spieszyć z ciężarem.
3. Skala RPE oparta na RIR (Tuchscherer, Helms i in.): oceny dobrze korelują z prędkością sztangi; trafność RIR jest lepsza przy ≤12 powtórzeniach i pod koniec serii — [Stronger by Science: RIR](https://www.strongerbyscience.com/reps-in-reserve), [Helms i in., Frontiers in Physiology 2018](https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2018.00247/epub). Metoda „RPE stop” obniża ciężar o 2–6% między seriami, gdy seria jest za ciężka — to wspiera korektę w trakcie treningu.
4. Wzory 1RM (Epley/Brzycki): dokładne do ok. 10 powtórzeń, gorsze powyżej — Robergs i in. 2006 ([PDF](https://www.unm.edu/~rrobergs/478RMStrengthPrediction.pdf)), LeSuer i in. ([PDF](https://www.unm.edu/~rrobergs/478PredictionAccuracy.pdf)). Dlatego „za ciężko” liczymy Epleyem tylko w dół (z 0–10 powtórzeń do dołu zakresu, gdzie wzór jest najpewniejszy) i zaokrąglamy **w dół** do kroku.

## Reguły po zmianach (kolejność sprawdzania dla serii N)

1. **Za ciężko** (ciężar > 0 i: 2+ powt. poniżej dołu zakresu, albo poniżej i ocena „ciężko”) → ciężar z Epleya: `w × (1 + powt/30) / (1 + min/30)`, w dół do kroku, co najmniej 1 krok lżej; cel = dół zakresu. Gdy wyszłoby 0 kg — zostaje „dorzuć 1”.
2. **Ciężko** (ocena poniżej pasma z ustawienia) i w zakresie → powtórz to samo.
3. **Poniżej zakresu o 1** → ten sam ciężar, +1 powt.
4. **Na górze zakresu** → +krok, dół zakresu. Masa ciała (0 kg): +1 powt., a od 3 ponad zakres → dodaj krok jako obciążenie (pas/kamizelka), dół zakresu.
5. **Lekko** → +2 powt. albo +krok, gdy +2 wyjdzie ponad zakres.
6. Inaczej → +1 powt. (max do górnej granicy).

**Dzisiejsze serie** (seria N+1 po zaliczonej serii N; tylko gdy zmienia to cel, i nie dla serii zaplanowanej lżej niż dzisiejsza N):
- seria N za ciężka → lżejszy ciężar jak w p. 1 („Seria 1 dziś za ciężka — weź 57,5 kg i zrób 8”);
- seria N oceniona „ciężko” → bez postępu: wynik tej serii z ostatniego razu, nie więcej niż dziś w serii N, ciężar z dzisiejszej serii („…wyszła ciężko — zostań przy 60 kg”);
- seria N poniżej swojego celu → nie więcej ciężaru ani powtórzeń niż w serii N („Seria 1 dziś: 8 powt. — zostań przy 60 kg”);
- seria N „lekko” i cel osiągnięty → +1 powt. (do górnej granicy).

**Pierwszy raz:** seria 1 dostaje tekst bez przycisku „Zastosuj” (pasmo zapasu z ustawienia „Jak ciężko trenujesz?”). Po zaliczeniu serii 1 kolejna: zostań przy tym ciężarze / lżej, gdy za ciężko / +krok, gdy 3+ ponad zakres.

**Stagnacja:** lżejszy trening = nowy start (nie stagnacja); nigdy dla serii bez ciężaru ani dla ćwiczeń na czas/dystans.

## Decyzje podjęte samodzielnie (do zmiany na życzenie)

- Próg „za ciężko”: 2+ poniżej dołu zakresu, albo 1 poniżej z oceną „ciężko”. 1 poniżej bez oceny to zwykłe „dorzuć 1”.
- Próg obciążenia dla masy ciała: 3 powtórzenia ponad górną granicę; proponowane obciążenie = krok ćwiczenia (domyślnie 2,5 kg).
- „Normalny spadek” między seriami nic nie zmienia: korekta tylko gdy seria N nie osiągnęła swojego celu i to obniża cel serii N+1.
- „Lekko” dziś → tylko +1 powtórzenie, nigdy skok ciężaru w trakcie treningu (bezpieczniej).
- Duża nadwyżka z ciężarem (np. 60 × 20 w 8–12) dalej daje tylko +krok, bez dużego skoku: Epley jest niepewny powyżej 10 powtórzeń, a to Twoja zasada „+krok”. Ewentualnie do decyzji później.

## Scenariusze: przed → po (pierwsza kolumna = stan, cel dla serii 1, a w scenariuszach „dziś” — dla serii 2)

| Scenariusz | Przed (0.9.28) | Po (0.9.29) |
|---|---|---|
| 60x12 w 8-12 | 62.5×8 „Ostatnio 12, czyli górna granica — weź 2,5 kg więcej i zacznij od 8” | 62.5×8 „Ostatnio 12, czyli górna granica — weź 2,5 kg więcej i zacznij od 8” |
| 60x10 w 8-12 | 60×11 „Ostatnio 10 powtórzeń — dorzuć 1” | 60×11 „Ostatnio 10 powtórzeń — dorzuć 1” |
| 60x4 w 8-12 | 60×5 „Ostatnio 4 — poniżej zakresu, dorzuć 1” | 52.5×8 „Ostatnio 4 — za ciężko. Weź 52,5 kg i zrób 8” |
| 60x7 w 8-12 | 60×8 „Ostatnio 7 — poniżej zakresu, dorzuć 1” | 60×8 „Ostatnio 7 — poniżej zakresu, dorzuć 1” |
| 60x7 RIR0 w 8-12 | 60×8 „Ostatnio 7 — poniżej zakresu, dorzuć 1” | 57.5×8 „Ostatnio 7 — za ciężko. Weź 57,5 kg i zrób 8” |
| 60x0 w 8-12 | 60×1 „Ostatnio 0 — poniżej zakresu, dorzuć 1” | 45×8 „Ostatnio 0 — za ciężko. Weź 45 kg i zrób 8” |
| 60x10 RIR0 (close) | 60×10 „Było ciężej niż chcesz — powtórz to samo” | 60×10 „Było ciężej niż chcesz — powtórz to samo” |
| 60x10 RIR5 (close) | 60×12 „Ostatnio 10 i było lekko — dorzuć 2” | 60×12 „Ostatnio 10 i było lekko — dorzuć 2” |
| 60x10 RIR0 (failure) | 60×11 „Ostatnio 10 powtórzeń — dorzuć 1” | 60×11 „Ostatnio 10 powtórzeń — dorzuć 1” |
| 60x10 bez RIR | 60×11 „Ostatnio 10 powtórzeń — dorzuć 1” | 60×11 „Ostatnio 10 powtórzeń — dorzuć 1” |
| mieszane 35x8,35x6,30x5 w 6-8 | 37.5×6 „Ostatnio 8, czyli górna granica — weź 2,5 kg więcej i zacznij od 6” | 37.5×6 „Ostatnio 8, czyli górna granica — weź 2,5 kg więcej i zacznij od 6” |
| hantle 20x12 krok 2 w 8-12 | 22×8 „Ostatnio 12, czyli górna granica — weź 2 kg więcej i zacznij od 8” | 22×8 „Ostatnio 12, czyli górna granica — weź 2 kg więcej i zacznij od 8” |
| hantle 20x5 krok 2 w 8-12 | 20×6 „Ostatnio 5 — poniżej zakresu, dorzuć 1” | 18×8 „Ostatnio 5 — za ciężko. Weź 18 kg i zrób 8” |
| masa ciała 0x12 w 8-12 | 0×13 „Ostatnio 12 — dorzuć 1” | 0×13 „Ostatnio 12 — dorzuć 1” |
| masa ciała 0x16 w 8-12 | 0×17 „Ostatnio 16 — dorzuć 1” | 2.5×8 „Ostatnio 16 — sporo ponad zakres. Dodaj 2,5 kg (pas lub kamizelka) i zacznij od 8” |
| masa ciała 0x5 w 8-12 | 0×6 „Ostatnio 5 — poniżej zakresu, dorzuć 1” | 0×6 „Ostatnio 5 — poniżej zakresu, dorzuć 1” |
| siła 100x5 w 3-5 | 102.5×3 „Ostatnio 5, czyli górna granica — weź 2,5 kg więcej i zacznij od 3” | 102.5×3 „Ostatnio 5, czyli górna granica — weź 2,5 kg więcej i zacznij od 3” |
| siła 100x2 w 3-5 | 100×3 „Ostatnio 2 — poniżej zakresu, dorzuć 1” | 100×3 „Ostatnio 2 — poniżej zakresu, dorzuć 1” |
| siła 100x1 w 3-5 | 100×2 „Ostatnio 1 — poniżej zakresu, dorzuć 1” | 92.5×3 „Ostatnio 1 — za ciężko. Weź 92,5 kg i zrób 3” |
| właściciel 30x10x3 w 6-10 | 32.5×6 „Ostatnio 10, czyli górna granica — weź 2,5 kg więcej i zacznij od 6” | 32.5×6 „Ostatnio 10, czyli górna granica — weź 2,5 kg więcej i zacznij od 6” |
| pierwszy raz 8-12 | — | 0×8 „Pierwszy raz — dobierz ciężar na 8–12 powt. z 1–2 w zapasie” |
| dziś s1 60x10 RIR0, hist 60x10,60x9 | 60×10 „Ostatnio 9 powtórzeń — dorzuć 1” | 60×9 „Seria 1 dziś wyszła ciężko — zostań przy 60 kg” |
| dziś s1 60x8 (cel 11), hist 60x10,60x10 | 60×11 „Ostatnio 10 powtórzeń — dorzuć 1” | 60×8 „Seria 1 dziś: 8 powt. — zostań przy 60 kg” |
| dziś s1 62,5x5 (cel 8), hist 60x12,60x12 | 62.5×8 „Ostatnio 12, czyli górna granica — weź 2,5 kg więcej i zacznij od 8” | 57.5×8 „Seria 1 dziś za ciężka — weź 57,5 kg i zrób 8” |
| dziś s1 60x11 RIR5, hist 60x10,60x9 | 60×10 „Ostatnio 9 powtórzeń — dorzuć 1” | 60×11 „Seria 1 dziś poszła lekko — spróbuj o 1 więcej” |
| pierwszy raz, dziś s1 40x10 | — | 40×10 „Jak seria 1 — zostań przy 40 kg” |
| pierwszy raz, dziś s1 40x5 | — | 35×8 „Seria 1 dziś za ciężka — weź 35 kg i zrób 8” |

Ocena: wszystkie wyniki „po” są sensowne. Błędne „przed”: 60×4, 60×7 RIR0, 60×0, hantle 20×5, siła 100×1 (endless +1), masa ciała 0×16 (+1 bez końca), pierwszy raz (brak podpowiedzi), wszystkie scenariusze „dziś” (ignorowane). Plus dwa błędy stagnacji opisane wyżej (testy w `setTargets.test.ts`).
