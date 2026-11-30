// Nieuwe versie oppikken: een app op het beginscherm van een iPhone blijft op de achtergrond openstaan
// en laadt zichzelf niet opnieuw. Telkens de app weer zichtbaar wordt, kijken we of de site een nieuwe
// bouw heeft (andere bestandsnaam van het hoofdscript) en herladen we dan meteen.
const naam = (src: string) => src.split('/').pop() ?? ''
const huidig = () => [...document.querySelectorAll<HTMLScriptElement>('script[type="module"][src]')].map(s => naam(s.src)).join()

let laatst = 0
async function check() {
  if (Date.now() - laatst < 30_000) return // hoogstens om de 30 seconden
  laatst = Date.now()
  try {
    const html = await (await fetch('./index.html?v=' + Date.now(), { cache: 'no-store' })).text()
    const nieuw = [...html.matchAll(/<script[^>]*type="module"[^>]*src="([^"]+)"/g)].map(m => naam(m[1])).join()
    if (nieuw && nieuw !== huidig()) location.reload()
  } catch { /* offline: later opnieuw */ }
}

if (!import.meta.env.DEV) {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check() })
  window.addEventListener('focus', check)
}
