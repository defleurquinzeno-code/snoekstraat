// Lade: paneel dat van onderen omhoog schuift (in plaats van inhoud die de pagina langer maakt).
// Sluiten: ✕, tik naast de lade, Escape, of naar beneden vegen.
import { useEffect, useRef, type ReactNode } from 'react'

export default function Lade({ open, titel, onClose, children }: { open: boolean; titel: string; onClose: () => void; children: ReactNode }) {
  const paneel = useRef<HTMLDivElement>(null)
  const y0 = useRef<number | null>(null)
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    const vorige = document.body.style.overflow
    document.body.style.overflow = 'hidden' // pagina eronder niet laten meescrollen
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = vorige }
  }, [open, onClose])
  if (!open) return null
  const zet = (d: number) => { if (paneel.current) paneel.current.style.transform = d > 0 ? `translateY(${d}px)` : '' }
  return <div className="fixed inset-0 z-40 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={titel}>
    <button aria-label="Sluiten" className="absolute inset-0 cursor-default bg-black/55" onClick={onClose} />
    <div ref={paneel} className="lade relative max-h-[82svh] w-full max-w-3xl overflow-y-auto overscroll-contain border-4 border-b-0 border-foreground bg-background px-3 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-5"
      onTouchStart={e => { y0.current = paneel.current && paneel.current.scrollTop <= 0 ? e.touches[0].clientY : null }}
      onTouchMove={e => { if (y0.current != null) zet(e.touches[0].clientY - y0.current) }}
      onTouchEnd={e => { if (y0.current == null) return; const d = e.changedTouches[0].clientY - y0.current; y0.current = null; zet(0); if (d > 90) onClose() }}>
      <div className="mx-auto mb-2 h-1.5 w-12 bg-muted" aria-hidden />
      <div className="mb-3 flex items-center gap-2">
        <b className="flex-1 font-pixel text-lg leading-tight">{titel}</b>
        <button aria-label="Sluiten" className="min-h-10 px-2 font-pixel text-lg" onClick={onClose}>✕</button>
      </div>
      {children}
    </div>
  </div>
}
