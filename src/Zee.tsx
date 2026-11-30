// Decoratieve achtergrond: nachtelijk kanaal met sterren, belletjes en zwemmende snoeken.

const VIS = [
  '....KKK.........',
  '.KKKGGGGGGGGK.KK',
  'KgegggyggggygKfK',
  'KmgggggggyggggK.',
  '.KlllllllgggK.fK',
  '..KKKKKKKKKK..KK',
]
const KLR: Record<string, string> = { K: '#0a1c24', G: '#2f5822', g: '#5d8f3a', y: '#d6cc68', l: '#d6dea0', f: '#c46830', e: '#f2f2f2', m: '#28401e' }

function Snoek({ size }: { size: number }) {
  return (
    <svg className="pix" width={size} height={size * 6 / 16} viewBox="0 0 16 6" aria-hidden>
      {VIS.flatMap((r, y) => [...r].map((c, x) => c === '.' ? null : <rect key={x + '-' + y} x={x} y={y} width={1.02} height={1.02} fill={KLR[c]} />))}
    </svg>
  )
}

const VISSEN = [
  { top: '18%', size: 64, dur: 46, delay: -10, terug: false },
  { top: '47%', size: 44, dur: 60, delay: -38, terug: true },
  { top: '74%', size: 80, dur: 52, delay: -24, terug: false },
]
const BELLEN = [
  { left: '6%', size: 6, dur: 11, delay: -2 },
  { left: '14%', size: 4, dur: 14, delay: -9 },
  { left: '31%', size: 8, dur: 17, delay: -5 },
  { left: '52%', size: 4, dur: 12, delay: -11 },
  { left: '68%', size: 6, dur: 15, delay: -1 },
  { left: '83%', size: 8, dur: 13, delay: -7 },
  { left: '94%', size: 4, dur: 10, delay: -4 },
]

export function Zee() {
  return (
    <div className="zee" aria-hidden>
      <div className="sterren" />
      <div className="sterren sterren-2" />
      {BELLEN.map((b, i) => <span key={i} className="bel" style={{ left: b.left, width: b.size, height: b.size, animationDuration: b.dur + 's', animationDelay: b.delay + 's' }} />)}
      {VISSEN.map((v, i) => (
        <div key={i} className={'zwem' + (v.terug ? ' terug' : '')} style={{ top: v.top, animationDuration: v.dur + 's', animationDelay: v.delay + 's' }}>
          <div className="dobber"><Snoek size={v.size} /></div>
        </div>
      ))}
      <div className="golven" />
    </div>
  )
}
