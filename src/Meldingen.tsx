// Pushmeldingen aan/uit voor dit toestel. Het token komt in push/{Naam}.tokens (max 5 toestellen);
// de dagelijkse GitHub-taak (scripts/meldingen.ts) stuurt er de herinneringen naartoe.
import { useEffect, useState } from 'react'
import { getMessaging, getToken, deleteToken, isSupported } from 'firebase/messaging'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { app, db } from './firebase'
import { Button } from '@/components/ui/8bit/button'
import { Card, CardContent } from '@/components/ui/8bit/card'

// Publieke "Web Push"-sleutel (VAPID) uit Firebase-console > Projectinstellingen > Cloud Messaging.
// Geen geheim: die mag in de code.
export const VAPID = 'BOfEJLyCOFEM-wAHGDlPrw0BpmWeY8e3de24P74fW2AukX8yNnbYLTaMNqGnVuRqrmimZMNsJdjW9TK-cxkMI1k'

const LS = 'snoek-push-token'
const lees = () => { try { return localStorage.getItem(LS) } catch { return null } }
const schrijf = (t: string | null) => { try { if (t) localStorage.setItem(LS, t); else localStorage.removeItem(LS) } catch { /* privémodus */ } }

async function bewaar(me: string, voeg?: string, weg?: string) {
  const ref = doc(db, 'push', me), s = await getDoc(ref)
  let tokens: string[] = s.exists() && Array.isArray(s.data().tokens) ? s.data().tokens : []
  tokens = tokens.filter(t => t !== voeg && t !== weg)
  if (voeg) tokens.push(voeg)
  await setDoc(ref, { tokens: tokens.slice(-5), at: Date.now() })
}

export default function Meldingen({ me, run, say }: { me: string; run: (fn: () => Promise<void>) => Promise<void>; say: (t: string) => void }) {
  const [kan, setKan] = useState<boolean | null>(null)
  const [aan, setAan] = useState(() => !!lees() && typeof Notification !== 'undefined' && Notification.permission === 'granted')
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
  useEffect(() => { isSupported().then(setKan).catch(() => setKan(false)) }, [])

  const zetAan = () => run(async () => {
    const p = await Notification.requestPermission()
    if (p !== 'granted') { say('Meldingen geweigerd'); return }
    const reg = await navigator.serviceWorker.register('./sw.js')
    await navigator.serviceWorker.ready
    const token = await getToken(getMessaging(app), { vapidKey: VAPID, serviceWorkerRegistration: reg })
    await bewaar(me, token, lees() ?? undefined)
    schrijf(token); setAan(true); say('Meldingen staan aan')
  })
  const zetUit = () => run(async () => {
    const t = lees()
    try { await deleteToken(getMessaging(app)) } catch { /* al weg */ }
    if (t) await bewaar(me, undefined, t)
    schrijf(null); setAan(false); say('Meldingen staan uit')
  })
  const test = () => run(async () => {
    const reg = await navigator.serviceWorker.getRegistration('./') ?? await navigator.serviceWorker.register('./sw.js')
    await reg.showNotification('Snoekstraat', { body: 'Zo ziet een melding eruit 🐟', icon: './icon-192.png' })
  })

  let uitleg = ''
  if (!VAPID) uitleg = 'Meldingen zijn nog niet ingesteld (de sleutel ontbreekt).'
  else if (ios && !standalone) uitleg = 'Op iPhone werken meldingen enkel als de app op je beginscherm staat: Safari > Deel > Zet op beginscherm, en open hem van daaruit.'
  else if (kan === false) uitleg = 'Deze browser ondersteunt geen pushmeldingen.'
  else if (typeof Notification !== 'undefined' && Notification.permission === 'denied') uitleg = 'Je hebt meldingen geweigerd. Zet ze terug aan in de instellingen van je gsm (Instellingen > Meldingen > Snoekstraat).'

  return <Card className="mt-8">
    <CardContent className="flex flex-col gap-2 p-3">
      <h2 className="font-pixel text-xl font-bold">🔔 Meldingen</h2>
      <p className="text-sm text-muted-foreground">Elke dag rond 17 uur een seintje als er iets voor jou is: je poetsbeurt, dorstige planten, het vuilnis of als er nog geen kok is.</p>
      {uitleg
        ? <p className="text-sm text-accent">{uitleg}</p>
        : <div className="flex flex-wrap gap-2">
          {aan ? <Button variant="outline" onClick={zetUit}>Meldingen uit</Button> : <Button onClick={zetAan}>Meldingen aan</Button>}
          {aan && <Button variant="outline" onClick={test}>Test op dit toestel</Button>}
        </div>}
    </CardContent>
  </Card>
}
