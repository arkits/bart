import { useState, useEffect, useCallback, useRef, useLayoutEffect } from 'react'

const API_KEY = 'MW9S-E7SL-26DU-VV8V'

interface Station {
  name: string
  abbr: string
}

interface Departure {
  minutes: string
  destination: string
  abbreviation: string
  hexcolor: string
  length: string
}

interface ETDEntry {
  destination: string
  abbreviation: string
  estimate: {
    minutes: string
    hexcolor: string
    color: string
    direction: string
    length: string
  }[]
}

// BART signs use uppercase abbreviated destinations. Map common BART
// destinations to the short style seen on the platform displays.
const SIGN_DESTINATION: Record<string, string> = {
  'SFIA': 'SF AIRPORT',
  'MLBR': 'MILLBRAE/CALTRN',
  'DALY': 'DALY CITY',
  'SBRN': 'SAN BRUNO',
  'SSAN': 'SO SAN FRAN',
  'BALB': 'BALBOA PARK',
  'GLEN': 'GLEN PARK',
  '24TH': '24TH ST MISSION',
  '16TH': '16TH ST MISSION',
  'CIVC': 'CIVIC CENTER',
  'POWL': 'POWELL ST',
  'MONT': 'MONTGOMERY',
  'EMBR': 'EMBARCADERO',
  'WOAK': 'WEST OAKLAND',
  'OAKL': 'OAK AIRPORT',
  'COLS': 'COLISEUM',
  'SANL': 'SAN LEANDRO',
  'BAYF': 'BAY FAIR',
  'HAYW': 'HAYWARD',
  'SHAY': 'SOUTH HAYWARD',
  'UCTY': 'UNION CITY',
  'FRMT': 'FREMONT',
  'WARM': 'WARM SPRINGS',
  'MLPT': 'MILPITAS',
  'BERY': 'BERRYESSA',
  'CAST': 'CASTRO VALLEY',
  'WDUB': 'WEST DUBLIN',
  'DUBL': 'DUBLIN/PLEASNTN',
  'LAKE': 'LAKE MERRITT',
  'FTVL': 'FRUITVALE',
  '12TH': '12TH ST OAKLAND',
  '19TH': '19TH ST OAKLAND',
  'MCAR': 'MACARTHUR',
  'ASHB': 'ASHBY',
  'DBRK': 'DOWNTOWN BRKLY',
  'NBRK': 'NORTH BERKELEY',
  'PLZA': 'EL CERRITO PLZA',
  'DELN': 'EL CERRITO DELN',
  'RICH': 'RICHMOND',
  'ROCK': 'ROCKRIDGE',
  'ORIN': 'ORINDA',
  'LAFY': 'LAFAYETTE',
  'WCRK': 'WALNUT CREEK',
  'PHIL': 'PLEASANT HILL',
  'CONC': 'CONCORD',
  'NCON': 'NORTH CONCORD',
  'PITT': 'PITTSBG/BAY PT',
  'PCTR': 'PITTSBURG CTR',
  'ANTC': 'ANTIOCH',
}

function abbrevDestination(d: { abbreviation: string; destination: string }): string {
  const fromMap = SIGN_DESTINATION[d.abbreviation.toUpperCase()]
  if (fromMap) return fromMap
  return d.destination.toUpperCase()
}

// Pad a left part and right part to fit a fixed column width on the LED.
function ledLine(left: string, right: string, width: number): string {
  const leftClipped = left.length > width - right.length - 1
    ? left.slice(0, Math.max(0, width - right.length - 1))
    : left
  const spaces = Math.max(1, width - leftClipped.length - right.length)
  return leftClipped + ' '.repeat(spaces) + right
}

export default function App() {
  const [stations, setStations] = useState<Station[]>([])
  const [selectedStation, setSelectedStation] = useState('EMBR')
  const [direction, setDirection] = useState<'North' | 'South'>('South')
  const [departures, setDepartures] = useState<Departure[]>([])
  const [loading, setLoading] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Measure available width and choose font-size + column count so the
  // line "DESTINATION ........ XX MIN" always fits. Doto-800 advance is
  // ~0.62em including letter-spacing.
  const screenRef = useRef<HTMLDivElement>(null)
  const [cols, setCols] = useState(26)
  const [fontPx, setFontPx] = useState(36)

  useLayoutEffect(() => {
    const CHAR_EM = 0.68 // empirical advance for Doto 800 + letter-spacing
    const calc = () => {
      const el = screenRef.current
      if (!el) return
      const inner = el.clientWidth - 32 // horizontal padding inside screen
      const targetCols = inner < 360 ? 22 : inner < 460 ? 24 : 26
      // font-size such that targetCols * (font * CHAR_EM) ≤ inner
      const fitPx = Math.floor(inner / (targetCols * CHAR_EM))
      const px = Math.max(20, Math.min(44, fitPx))
      setCols(targetCols)
      setFontPx(px)
    }
    calc()
    const ro = new ResizeObserver(calc)
    if (screenRef.current) ro.observe(screenRef.current)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    fetch(`https://api.bart.gov/api/stn.aspx?cmd=stns&key=${API_KEY}&json=y`)
      .then(r => r.json())
      .then(data => {
        const stns: Station[] = data.root.stations.station.map((s: { name: string; abbr: string }) => ({
          name: s.name,
          abbr: s.abbr,
        }))
        stns.sort((a, b) => a.name.localeCompare(b.name))
        setStations(stns)
      })
      .catch(() => setError('NO STATION DATA'))
  }, [])

  const fetchDepartures = useCallback(() => {
    setLoading(true)
    fetch(`https://api.bart.gov/api/etd.aspx?cmd=etd&orig=${selectedStation}&key=${API_KEY}&json=y`)
      .then(r => r.json())
      .then(data => {
        const etdList: ETDEntry[] = data.root.station?.[0]?.etd ?? []
        const flat: Departure[] = []
        for (const entry of etdList) {
          for (const est of entry.estimate) {
            if (est.direction === direction) {
              flat.push({
                minutes: est.minutes,
                destination: entry.destination,
                abbreviation: entry.abbreviation,
                hexcolor: est.hexcolor,
                length: est.length,
              })
            }
          }
        }
        flat.sort((a, b) => {
          const am = a.minutes === 'Leaving' ? 0 : parseInt(a.minutes)
          const bm = b.minutes === 'Leaving' ? 0 : parseInt(b.minutes)
          return am - bm
        })
        setDepartures(flat)
        setLastUpdated(new Date())
        setError(null)
      })
      .catch(() => setError('CONNECTION ERROR'))
      .finally(() => setLoading(false))
  }, [selectedStation, direction])

  useEffect(() => {
    fetchDepartures()
    const id = setInterval(fetchDepartures, 30000)
    return () => clearInterval(id)
  }, [fetchDepartures])

  const stationName = stations.find(s => s.abbr === selectedStation)?.name ?? selectedStation
  const platformNum = direction === 'South' ? 1 : 2

  // Build the LED display lines: each train uses 2 lines.
  // Line A:  "DEST..............X MIN"
  // Line B:  "N CAR TRAIN"
  // We display up to 3 trains (6 lines).
  const visibleDepartures = departures.slice(0, 3)
  const ledLines: { text: string; isLeaving?: boolean; isLastOfGroup?: boolean }[] = []
  for (let idx = 0; idx < visibleDepartures.length; idx++) {
    const d = visibleDepartures[idx]
    const dest = abbrevDestination(d)
    const right = d.minutes === 'Leaving' ? 'LEAVING' : `${d.minutes} MIN`
    ledLines.push({ text: ledLine(dest, right, cols), isLeaving: d.minutes === 'Leaving' })
    const carText = d.length ? `${d.length} CAR TRAIN` : 'TRAIN'
    ledLines.push({ text: carText, isLastOfGroup: idx < visibleDepartures.length - 1 })
  }

  // Pad with empty lines so the screen is always the same height.
  const TOTAL_LINES = 6
  while (ledLines.length < TOTAL_LINES) ledLines.push({ text: '' })

  return (
    <div className="station-bg min-h-full w-full flex flex-col items-center px-4 py-8 sm:py-12 relative">
      <div className="ceiling-slats absolute inset-0 pointer-events-none opacity-60" />

      {/* Page header */}
      <div className="relative z-10 text-center mb-8 sm:mb-10">
        <div className="text-[34px] sm:text-[42px] font-extrabold tracking-tight text-white leading-none">
          <span className="text-[#0067b1]">B</span>ART
        </div>
        <div className="text-[10px] sm:text-xs text-gray-500 uppercase tracking-[0.25em] mt-2">
          Platform Departure Display
        </div>
      </div>

      {/* Controls panel — placed above the sign */}
      <div className="relative z-10 w-[min(680px,95vw)] mb-6 control-panel rounded-md p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 sm:items-end">
          <div className="flex-1">
            <label className="block text-[10px] uppercase tracking-[0.22em] text-gray-500 mb-2">
              Station
            </label>
            <select
              value={selectedStation}
              onChange={e => setSelectedStation(e.target.value)}
              className="control-select w-full rounded-sm py-2.5 px-3 text-base font-medium cursor-pointer"
            >
              {stations.map(s => (
                <option key={s.abbr} value={s.abbr}>{s.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] uppercase tracking-[0.22em] text-gray-500 mb-2">
              Direction
            </label>
            <div className="flex gap-2">
              {(['South', 'North'] as const).map(dir => (
                <button
                  key={dir}
                  onClick={() => setDirection(dir)}
                  className={`dir-btn px-5 py-2.5 rounded-sm text-sm font-bold uppercase tracking-wider cursor-pointer ${
                    direction === dir ? 'dir-btn-active' : ''
                  }`}
                >
                  {dir}
                </button>
              ))}
            </div>
          </div>
        </div>

        {lastUpdated && (
          <div className="mt-4 pt-3 border-t border-gray-800 flex items-center justify-between text-[10px] uppercase tracking-[0.22em] text-gray-500">
            <span>
              Updated {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
            <span className="flex items-center gap-2">
              <span
                className={`inline-block w-1.5 h-1.5 rounded-full ${loading ? 'bg-amber-400' : 'bg-emerald-500'}`}
                style={{ boxShadow: loading ? '0 0 6px #fbbf24' : '0 0 6px #10b981' }}
              />
              {loading ? 'Refreshing' : 'Live'}
            </span>
          </div>
        )}
      </div>

      {/* Ceiling I-beam with hangers that join seamlessly to the housing */}
      <div className="relative z-10 w-[min(680px,95vw)]">
        <div className="beam h-4 w-full rounded-[2px]" />
        <div className="flex justify-between px-10">
          <div className="beam-strap w-3 h-5" />
          <div className="beam-strap w-3 h-5" />
        </div>
      </div>

      {/* The Sign — pulled up to overlap the hangers, no visible seam */}
      <div className="relative z-10 w-[min(680px,95vw)] sign-housing rounded-md -mt-1">
        {/* Hood / visor */}
        <div className="sign-hood h-4 rounded-t-md" />

        {/* LED panel */}
        <div className="px-2 pt-2">
          <div
            ref={screenRef}
            className="led-screen rounded-sm"
            style={{ ['--led-cell' as string]: '7px' }}
          >
            <div className="relative px-4 py-3 sm:py-4">
              {error ? (
                <div className="led-text text-2xl sm:text-3xl text-center py-8">
                  {error}
                </div>
              ) : visibleDepartures.length === 0 ? (
                <div className="led-text text-xl sm:text-2xl text-center py-10 leading-tight">
                  {loading ? 'LOADING...' : 'NO TRAINS SCHEDULED'}
                </div>
              ) : (
                <div className="led-text leading-[1.15]" style={{ fontSize: `${fontPx}px` }}>
                  {ledLines.map((ln, i) => (
                    <div
                      key={i}
                      className={ln.isLeaving ? 'led-blink' : ''}
                      style={{ minHeight: '1.15em', marginBottom: ln.isLastOfGroup ? '0.45em' : 0 }}
                    >
                      {ln.text || ' '}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="led-vignette" />
          </div>
        </div>

        {/* White bottom strip — "PLATFORM N" */}
        <div className="sign-bottom-strip mx-2 mb-2 mt-2 px-4 py-2 flex items-center justify-between rounded-sm">
          <div className="text-[13px] sm:text-[15px] font-extrabold tracking-[0.18em] text-black uppercase">
            Platform {platformNum}
          </div>
          <div className="text-[10px] sm:text-[11px] tracking-[0.22em] text-black/60 uppercase font-semibold">
            {stationName}
          </div>
        </div>
      </div>

      <div className="relative z-10 mt-8 text-[10px] text-gray-600 tracking-[0.2em] uppercase">
        api.bart.gov · {new Date().getFullYear()}
      </div>
    </div>
  )
}
