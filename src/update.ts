// Nieuwe versie oppikken: een app op het beginscherm van een iPhone blijft op de achtergrond openstaan
// en laadt zichzelf niet opnieuw; iOS zet hem soms ook terug uit een momentopname zonder het net te vragen.
// Daarom kijken we bij het starten, telkens de app weer zichtbaar wordt en elke 2 minuten zolang hij open
// staat of de site een nieuwe bouw heeft (andere bestandsnaam van het hoofdscript). Zo ja: meteen herladen.
const naam = (src: string) => src.split('/').pop() ?? ''
const huidig = () => [...document.querySelectorAll<HTMLScriptElement>('script[type="module"][src]')].map(s => naam(s.src)).join()

let laatst = 0
async function check() {
  if (document.visibilityState !== 'visible') return
  if (Date.now() - laatst < 15_000) return // hoogstens om de 15 seconden
  laatst = Date.now()
  try {
    const html = await (await fetch('./index.html?v=' + Date.now(), { cache: 'no-store' })).text()
    const nieuw = [...html.matchAll(/<script[^>]*type="module"[^>]*src="([^"]+)"/g)].map(m => naam(m[1])).join()
    if (nieuw && nieuw !== huidig()) {
      // niet in een lus blijven herladen als iOS toch de oude pagina teruggeeft (hoogstens 1x per minuut)
      const k = 'herladen:' + nieuw
      try { if (Date.now() - Number(sessionStorage.getItem(k) ?? 0) < 60_000) return; sessionStorage.setItem(k, String(Date.now())) } catch { /* geen opslag */ }
      location.replace(location.pathname + '?v=' + Date.now() + location.hash)
    }
  } catch { /* offline: later opnieuw */ }
}

if (!import.meta.env.DEV) {
  // ?v= van een vorige update weer uit de adresbalk halen
  if (location.search.startsWith('?v=')) history.replaceState(null, '', location.pathname + location.hash)
  document.addEventListener('visibilitychange', check)
  window.addEventListener('focus', check)
  window.addEventListener('pageshow', check)
  window.addEventListener('online', check)
  setInterval(check, 120_000)
  setTimeout(check, 3_000)
}

/** Datum en uur van deze bouw, om op de gsm te zien welke versie draait. */
declare const __BOUW__: string
export const BOUW = __BOUW__
