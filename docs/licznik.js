/* Licznik odwiedzin: GoatCounter, bez ciasteczek i bez zapisywania adresów IP.
   Nazwę konta („licznik” w tresci/spis.json) i adres strony wpisuje buduj.py. */
(function () {
  if (location.hostname !== 'lukasztram.github.io') return;              // podgląd na komputerze się nie liczy
  var konto = 'https://ksiegi-dobra-jurkow.goatcounter.com/', ile = 0;
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.v5.js';                 // stała wersja; przeglądarka sprawdza jej sumę
  s.crossOrigin = 'anonymous';
  s.integrity = 'sha384-atnOLvQb9t+jTSipvd75X2yginT4PjVbqDdlJAmxMm+wYElFmeR6EmLP5bYeoRVQ';
  s.setAttribute('data-goatcounter', konto + 'count');
  document.body.appendChild(s);
  window.pokazLicznik = function () {
    if (!ile) return;                                      // brak odpowiedzi: licznika po prostu nie widać
    document.querySelectorAll('[data-licznik]').forEach(function (p) {
      p.querySelector('b').textContent = ile.toLocaleString(document.documentElement.lang);
      p.hidden = false;
    });
  };
  fetch(konto + 'counter/TOTAL.json')
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { ile = d ? +String(d.count).replace(/\D/g, '') : 0; window.pokazLicznik(); })
    .catch(function () {});
})();
