# Co mówią księgi parafii Dobra i Jurków

Strona z prawdziwymi historiami z ksiąg metrykalnych parafii Dobra i Jurków (1634–1926).

## Korzystanie

Z historii i z Księgi domów wolno korzystać we własnych poszukiwaniach i cytować je z podaniem linku do strony. Autor zastrzega
sobie prawa do treści opisanych historii i do Księgi domów i nie zgadza się na ich samowolne kopiowanie. Kto chce wykorzystać te
informacje, na przykład w publikacji albo na innej stronie, może się z nim skontaktować (adres na stronie „O stronie”).
Biblioteka Leaflet, czcionki, ilustracje i dane OpenStreetMap mają własne licencje.

## Jak to działa

- `tresci/spis.json` — lista wszystkich historii (gotowych i w przygotowaniu): tytuł, rok, miejsce, zajawka, tematy, źródło.
- `tresci/historie/<id>.html` — tekst gotowej historii (bez nagłówka; nagłówek bierze się ze spisu).
- `tresci/o-stronie.html` — strona „O stronie” (od autora, zasady, źródła).
- `szablony/` — wygląd (`styl.css`) i filtr tematów (`lista.js`).
- `buduj.py` — składa stronę. Tylko biblioteka standardowa Pythona.

```
python3 buduj.py
```

Wynik:
- `docs/` — gotowa strona; GitHub Pages publikuje ją z gałęzi `main`, folder `/docs`;
- `_podglad/podglad.html` — cała strona w jednym pliku, do podglądu (nie trafia do repozytorium).

## Pozostałe skrypty

- `eksport_dostepnosci.py` — czyta bazę Fototeki **tylko do odczytu** i zapisuje `tresci/dostepnosc.json`
  (jakie księgi każdej wsi są w serwisie Metryki PTG i ile z nich odczytano). Z tego `dostepnosc.py`
  rysuje na stronie głównej osie czasu „Jakie księgi się zachowały”. Uruchamiać, gdy przybędzie odczytów.
- `obrazki.py` — obrazki 1200 × 630 do podglądu linków (Facebook, komunikatory) w `obrazki/`;
  wymaga Pillow (systemowy `python3` go ma). Czcionki do obrazków: `narzedzia/czcionki/`.
- `szablony/fonty/` — czcionki strony (SIL Open Font License), serwowane ze strony, bez Google.
- `szablony/licznik.js` — licznik odwiedzin (GoatCounter, bez ciasteczek). Nazwa konta: `licznik` w `tresci/spis.json`; pusta = strona bez licznika. Własnego urządzenia można nie liczyć: raz otworzyć stronę z dopiskiem `#toggle-goatcounter`.

Pełna przebudowa:

```
python3 eksport_dostepnosci.py && python3 obrazki.py && python3 buduj.py
```

## Zasady treści

- Tylko ludzie zmarli dawno temu; historie do roku 1926; o żyjących nie piszemy.
- W historiach samobójstwa i dzieci nieślubne bez imion i nazwisk. W Księdze domów dzieci tak jak w księgach (także z samą matką), bez samobójstw i przyczyn śmierci.
- Skany ksiąg tylko jako link do serwisu Metryki PTG (metryki.genealodzy.pl), z sygnaturą i numerem skanu.
- Przy każdym wniosku etykieta pewności: Pewne / Prawdopodobne / Możliwe / Do sprawdzenia.
- Historie z książek rodzinnych autor pisze w pierwszej osobie.

## Nowa historia

1. Dopisz wpis w `tresci/spis.json` (`"gotowa": false` = zapowiedź na liście).
2. Gdy tekst gotowy: plik `tresci/historie/<id>.html`, w spisie `"gotowa": true` oraz pola `znacznik` i `lead`.
3. `python3 buduj.py`, przejrzyj podgląd, commit, push.

## Księga domów (domy.html)

Mapa i spis mieszkańców domów w parafiach Jurków (Jurków, Chyszówki, Półrzeczki, Wilczyce, domy 1–25 z Łostówki) i Dobra
(Dobra, Gruszowiec, Porąbka, Zadziele), tylko po polsku. Dane i tło: `tresci/domy/` (`spis.json` wczytywany od razu,
`wsie/<kod>.json` z zapisami po otwarciu domu, `tlo.json`,
napisy w `strona.json`), wygląd i skrypt: `szablony/domy/` (z biblioteką Leaflet 1.9.4, licencja BSD-2). `buduj.py` składa
z nich `docs/domy.html` i `docs/domy/`. Tło mapy: © autorzy OpenStreetMap (ODbL), rzeźba terenu z Terrain Tiles (Mapzen, SRTM, EU-DEM).
W danych nie ma osób urodzonych po 1916 roku, zapisów po 1926 roku, przyczyn śmierci ani dzieci, przy których nie zapisano ojca.
