import { useState, useEffect, useCallback } from 'react'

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
}

interface ETDEntry {
  destination: string
  abbreviation: string
  estimate: {
    minutes: string
    hexcolor: string
    color: string
    direction: string
  }[]
}

function getBadgeTextColor(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.55 ? '#000' : '#fff'
}

export default function App() {
  const [stations, setStations] = useState<Station[]>([])
  const [selectedStation, setSelectedStation] = useState('EMBR')
  const [direction, setDirection] = useState<'North' | 'South'>('South')
  const [departures, setDepartures] = useState<Departure[]>([])
  const [loading, setLoading] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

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
      })
      .finally(() => setLoading(false))
  }, [selectedStation, direction])

  useEffect(() => {
    fetchDepartures()
    const id = setInterval(fetchDepartures, 30000)
    return () => clearInterval(id)
  }, [fetchDepartures])

  const stationName = stations.find(s => s.abbr === selectedStation)?.name ?? selectedStation

  return (
    <div className="min-h-screen bg-[#f0f0f5] flex flex-col items-center px-6 py-10 pb-16">

      {/* Header */}
      <div className="flex flex-col items-center mb-9">
        <div className="text-[42px] font-extrabold tracking-tight text-[#1a1a2e] leading-none">
          <span className="text-[#0067b1]">B</span>ART
        </div>
        <div className="text-xs text-gray-400 uppercase tracking-widest mt-1">Real-time departures</div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-4 mb-5 flex-wrap justify-center">
        {/* Station dropdown */}
        <div className="relative flex items-center">
          <select
            value={selectedStation}
            onChange={e => setSelectedStation(e.target.value)}
            className="appearance-none bg-white border border-gray-200 rounded-2xl py-3 pl-5 pr-12 text-[17px] font-medium text-[#1a1a2e] cursor-pointer outline-none min-w-[220px] shadow-sm focus:border-[#0067b1] transition-colors"
          >
            {stations.map(s => (
              <option key={s.abbr} value={s.abbr}>{s.name}</option>
            ))}
          </select>
          <svg className="absolute right-4 w-4.5 h-4.5 text-gray-400 pointer-events-none" viewBox="0 0 20 20" fill="none">
            <path d="M5 7.5L10 12.5L15 7.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>

        {/* Direction toggle */}
        <div className="flex items-center bg-white border border-gray-200 rounded-2xl p-1 gap-0.5 shadow-sm">
          {(['South', 'North'] as const).map(dir => (
            <button
              key={dir}
              onClick={() => setDirection(dir)}
              className={`px-5 py-2 rounded-xl text-base font-medium transition-colors cursor-pointer ${
                direction === dir
                  ? 'bg-[#4a5568] text-white'
                  : 'text-gray-400 hover:text-gray-600'
              }`}
            >
              {dir}
            </button>
          ))}
        </div>
      </div>

      {/* Station name */}
      <div className="text-xs text-gray-400 tracking-wide mb-7">{stationName}</div>

      {/* Train grid */}
      {loading && departures.length === 0 ? (
        <p className="text-gray-400 text-sm mt-5">Loading…</p>
      ) : departures.length === 0 ? (
        <p className="text-gray-400 text-sm mt-5">No departures found for this direction.</p>
      ) : (
        <div className="grid grid-cols-3 gap-3.5 w-full max-w-[560px]">
          {departures.map((d, i) => {
            const mins = d.minutes === 'Leaving' ? 0 : parseInt(d.minutes)
            const textColor = getBadgeTextColor(d.hexcolor)
            return (
              <div key={i} className="bg-white rounded-[18px] px-4 py-5 flex items-center justify-between shadow-sm">
                <div className="flex items-baseline gap-px">
                  {d.minutes === 'Leaving' ? (
                    <span className="text-xl font-bold text-[#1a1a2e]">Now</span>
                  ) : (
                    <>
                      <span className="text-[32px] font-bold text-[#1a1a2e] leading-none tracking-tight">{mins}</span>
                      <span className="text-base font-medium text-gray-400 ml-0.5">m</span>
                    </>
                  )}
                </div>
                <div
                  className="text-[11px] font-bold tracking-wide px-2.5 py-1.5 rounded-lg min-w-[44px] text-center"
                  style={{ background: d.hexcolor, color: textColor }}
                >
                  {d.abbreviation}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Last updated */}
      {lastUpdated && (
        <p className="mt-7 text-[11px] text-gray-300 tracking-wide">
          Updated {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          {loading && <span className="text-[#0067b1]"> · refreshing…</span>}
        </p>
      )}
    </div>
  )
}
