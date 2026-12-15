import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, ClipboardCheck, ExternalLink, RefreshCw, UserPlus } from 'lucide-react'
import { readStoredSession } from '@/auth/session-storage'
import { postAction } from '@/services/monitoring-api'
import { buildJudgeStandings } from './judge-standings'
import './JudgeScoring.css'

const common = [
  { label: 'Kelengkapan dan Akurasi Informasi', weight: 20 },
  { label: 'Kreativitas dan Desain Visual', weight: 20 },
  { label: 'Analisis Pengembangan Ide Bisnis', weight: 35 },
  { label: 'Presentasi dan Argumentasi Tim', weight: 25 },
]

export const judgeChallenges = [
  { id: 'digital', label: 'Digital Marketing Strategy', criteria: [
    { label: 'Kreativitas dan Inovasi Konten Digital', weight: 20 },
    { label: 'Kualitas dan Implementasi Strategi Digital Marketing', weight: 20 },
    { label: 'Analisis dan Potensi Dampak Strategi', weight: 40 },
    { label: 'Penyampaian Ide dan Presentasi', weight: 20 },
  ] },
  { id: 'catalog_innovation', label: 'Best Catalog Product & Best Innovative Business Idea', criteria: common },
]

type Challenge = (typeof judgeChallenges)[number]
type Team = { id: string; name: string; campus: string }
type Work = { id: string; teamId: string; title: string; type: string; driveLink?: string }
export type Score = { id: string; teamId: string; category: string; score: number; note: string; criteria: number[] }

function validLink(value?: string) {
  try {
    const url = new URL(value ?? '')
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : ''
  } catch { return '' }
}

const numberFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 })
const refreshTime = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', timeStyle: 'medium' })

export default function JudgeScoring({ role, teams, scores, outputs, onSave, simulationId }: {
  role: string; teams: Team[]; scores: Score[]; outputs: Work[]; onSave: (score: Score) => void; simulationId?: string
}) {
  const [teamId, setTeamId] = useState('')
  const [category, setCategory] = useState(judgeChallenges[0].id)
  const [hasUnsaved, setHasUnsaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const team = teams.find((entry) => entry.id === teamId) ?? teams[0]
  const challenge = judgeChallenges.find((item) => item.id === category) ?? judgeChallenges[0]
  const ballots = scores.filter((item) => Array.isArray(item.criteria) && judgeChallenges.some(c => c.id === item.category))
  const active = ballots.find((item) => item.teamId === team?.id && item.category === category)
  const done = new Set(ballots.filter((item) => item.teamId === team?.id).map(item => item.category)).size

  function pick(update: () => void) {
    if (hasUnsaved && !window.confirm('Ada nilai yang belum disimpan. Pindah tanpa menyimpannya?')) return
    setHasUnsaved(false)
    setNotice('')
    update()
  }

  if (role === 'admin' && simulationId) return null
  if (role === 'admin') return <JudgeAdmin teams={teams} scores={ballots} />
  if (role !== 'juri') return null
  if (!team) return <p className="empty-state">Belum ada tim BYP 2026 yang tersedia untuk dinilai.</p>

  return (
    <section className="judge-scoring judge-entry content-grid" aria-labelledby="judge-title">
      <div className="judge-workspace panel">
        <header><h2 id="judge-title">Lembar Penilaian Challenge</h2><p className="muted">{done} dari {judgeChallenges.length} challenge tim sudah dinilai</p><p className="judge-progress-text">{new Set(ballots.map(item => item.teamId + ":" + item.category)).size} / {teams.length * judgeChallenges.length} lembar tersimpan</p></header>
        <label>Tim yang dinilai<select value={team.id} disabled={busy} onChange={(event) => pick(() => setTeamId(event.target.value))}>
          {teams.map((item) => <option key={item.id} value={item.id}>{item.name} ({new Set(ballots.filter(b => b.teamId === item.id).map(b => b.category)).size}/{judgeChallenges.length})</option>)}
        </select></label>
        <div className="judge-choices" role="group" aria-label="Pilih challenge">
          {judgeChallenges.map((item) => (
            <button type="button" key={item.id} className={item.id === category ? 'monitoring-button primary' : 'monitoring-button'} aria-pressed={item.id === category} disabled={busy}
              onClick={() => { if (item.id !== category) pick(() => setCategory(item.id)) }}>
              {ballots.some((score) => score.teamId === team.id && score.category === item.id) && <Check size={19} aria-label="Sudah dinilai" />}
              {item.label}
            </button>
          ))}
        </div>
        {outputs.filter((item) => item.teamId === team.id && (challenge.id === 'catalog_innovation' ? ['Best Catalog Product', 'Best Innovative Business Idea'].includes(item.type) : item.type === challenge.label) && validLink(item.driveLink)).map((item) => (
          <a key={item.id} className="monitoring-button judge-work-link" href={validLink(item.driveLink)} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={19} aria-hidden="true" /> {item.type === item.title ? item.type : `${item.type} — ${item.title || 'Buka karya'}`}
          </a>
        ))}
      </div>
      <JudgeForm key={team.id + ':' + category} teamId={team.id} challenge={challenge} existing={active} simulationId={simulationId} busy={busy} setBusy={setBusy}
        notice={notice} setNotice={setNotice} onEdit={() => { setHasUnsaved(true); setNotice('') }} onSave={(score) => {
          onSave(score); setHasUnsaved(false)
        }} />
    </section>
  )
}

function JudgeForm({ teamId, challenge, existing, simulationId, busy, setBusy, notice, setNotice, onEdit, onSave }: {
  teamId: string; challenge: Challenge; existing?: Score; simulationId?: string; busy: boolean; setBusy: (value: boolean) => void;
  notice: string; setNotice: (text: string) => void; onEdit: () => void; onSave: (score: Score) => void
}) {
  const [values, setValues] = useState(() => challenge.criteria.map((_, index) => existing?.criteria[index]?.toString() ?? ''))
  const [note, setNote] = useState(existing?.note ?? '')
  const saving = useRef(false)
  const criteria = values.map(Number)
  const valid = criteria.every((value) => Number.isInteger(value) && value >= 1 && value <= 100)
  const total = criteria.reduce((sum, value, index) => sum + value * challenge.criteria[index].weight, 0) / 100

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!valid || saving.current) return
    // Simulation is local-only and never calls the production scoring API.
    if (simulationId) {
      if (note.trim().startsWith('=')) { setNotice('Catatan tidak boleh diawali tanda sama dengan.'); return }
      try {
        onSave({ id: `${simulationId}:${teamId}:${challenge.id}`, teamId, category: challenge.id, score: total, note: note.trim(), criteria })
        setNotice('Nilai simulasi tersimpan di perangkat ini.')
      } catch { setNotice('Penyimpanan lokal gagal. Periksa pengaturan browser.') }
      return
    }
    const token = readStoredSession()?.token
    if (!token) { setNotice('Sesi tidak tersedia. Silakan masuk kembali.'); return }
    saving.current = true
    setBusy(true)
    setNotice('')
    try {
      const result = await postAction('saveJudgeScore', { session_token: token, team_id: teamId, category: challenge.id, criteria_json: JSON.stringify(criteria), note })
      const row = result.row as Score | undefined
      if (!row?.id || row.teamId !== teamId || row.category !== challenge.id || !Array.isArray(row.criteria)) throw new Error('Server belum mengonfirmasi lembar nilai. Hubungi panitia.')
      onSave(row)
      setNotice('Nilai tersimpan.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Nilai belum tersimpan.')
    } finally { saving.current = false; setBusy(false) }
  }

  return (
    <form className="panel judge-form" onSubmit={(event) => { void save(event) }}>
      <h3>{challenge.label}</h3>
      <fieldset disabled={busy}>
        <legend className="muted">Nilai tiap kriteria: 1–100</legend>
        {challenge.criteria.map(({ label, weight }, index) => (
          <div key={label}>
          {challenge.id === 'catalog_innovation' && (index === 0 || index === 2) && <h4 style={{ margin: '16px 0 8px' }}>{index === 0 ? 'Best Catalog Product (40%)' : 'Best Innovative Business Idea (60%)'}</h4>}
          <label className="judge-criterion">
            <span>{label} <small>{weight}%</small></span>
            <input aria-label={label + " (" + weight + "%)"} type="number" min={1} max={100} step={1} inputMode="numeric" required value={values[index]} onChange={(event) => {
              const value = event.target.value
              setValues((current) => current.map((score, i) => i === index ? value : score))
              onEdit()
            }} />
          </label>
          </div>
        ))}
        <label>Catatan (opsional)<textarea rows={2} maxLength={500} value={note} onChange={(event) => { setNote(event.target.value); onEdit() }} /></label>
      </fieldset>
      {challenge.id === 'catalog_innovation' && <p className="muted">Katalog: {valid ? numberFormat.format((criteria[0] * 20 + criteria[1] * 20) / 100) : '–'} / 40 · Ide bisnis: {valid ? numberFormat.format((criteria[2] * 35 + criteria[3] * 25) / 100) : '–'} / 60</p>}
      <div className="judge-save-area">
      <div className="judge-total">Skor berbobot <strong>{valid ? numberFormat.format(total) : '–'}<small> / 100</small></strong></div>
      <button type="submit" className="monitoring-button primary judge-save" disabled={!valid || busy}><ClipboardCheck size={24} aria-hidden="true" />{busy ? 'Menyimpan...' : 'Simpan Penilaian'}</button>
      <p role="status" aria-live="polite">{notice}</p>
      </div>
    </form>
  )
}

function JudgeAdmin({ teams, scores }: { teams: Team[]; scores: Score[] }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [category, setCategory] = useState(judgeChallenges[0].id)
  const [liveScores, setLiveScores] = useState<Score[] | null>(null)
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshError, setRefreshError] = useState(false)
  const refreshNow = useRef<() => void>(() => {})
  const standings = buildJudgeStandings(teams, liveScores ?? scores, category)

  useEffect(() => {
    let active = true
    let inFlight = false
    async function refresh() {
      const token = readStoredSession()?.token
      if (!active || !token || inFlight || document.hidden) return
      inFlight = true
      setRefreshing(true)
      try {
        const result = await postAction('getData', { session_token: token })
        if (result.judgeScoringReady !== true || !Array.isArray(result.scores)) throw new Error('Rekap belum tersedia')
        if (!active) return
        setLiveScores(result.scores as Score[])
        setLastRefresh(new Date())
        setRefreshError(false)
      } catch {
        if (active) setRefreshError(true)
      } finally {
        inFlight = false
        if (active) setRefreshing(false)
      }
    }
    const trigger = () => { void refresh() }
    refreshNow.current = trigger
    trigger()
    const timer = window.setInterval(trigger, 5000)
    document.addEventListener('visibilitychange', trigger)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', trigger)
    }
  }, [])

  async function provision(event: FormEvent) {
    event.preventDefault()
    const token = readStoredSession()?.token
    if (!token || busy) return
    setBusy(true)
    setNotice('')
    try {
      await postAction('provisionJudge', { session_token: token, name, email })
      setNotice(email + ' sudah aktif sebagai juri.')
      setName('')
      setEmail('')
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Akun belum tersimpan.') }
    finally { setBusy(false) }
  }

  return (
    <div className="judge-scoring content-grid">
      <section className="panel judge-recap">
        <div className="judge-recap-heading">
          <div>
            <h3>Klasemen Sementara</h3>
            <p className="muted">{lastRefresh ? `Diperbarui ${refreshTime.format(lastRefresh)} WIB` : 'Menunggu pembaruan pertama'}</p>
          </div>
          <button type="button" className="monitoring-button icon" title="Perbarui klasemen" aria-label="Perbarui klasemen" disabled={refreshing}
            onClick={() => refreshNow.current()}><RefreshCw size={18} aria-hidden="true" /></button>
        </div>
        {refreshError && <p role="status">Sinkronisasi gagal. Nilai terakhir tetap ditampilkan.</p>}
        <div className="judge-choices" role="group" aria-label="Kategori klasemen">
          {judgeChallenges.map((item) => <button key={item.id} type="button" className={item.id === category ? 'monitoring-button primary' : 'monitoring-button'}
            aria-pressed={item.id === category} onClick={() => setCategory(item.id)}>{item.label}</button>)}
        </div>
        <div className="judge-recap-table">
          <table>
            <thead><tr><th scope="col">Peringkat</th><th scope="col">Tim</th><th scope="col">Total skor</th><th scope="col">Juri menilai</th></tr></thead>
            <tbody>{standings.map((row) => (
              <tr key={row.id}><td>{row.rank ?? '–'}</td><th scope="row">{row.name}</th>
                <td>{row.count ? <strong>{numberFormat.format(row.score)}</strong> : 'Belum dinilai'}</td><td>{row.count}</td></tr>
            ))}</tbody>
          </table>
        </div>
        <p className="muted">Urutan berdasarkan akumulasi skor berbobot per challenge. Pastikan empat juri sudah menilai setiap tim sebelum menetapkan hasil akhir.</p>
      </section>
      <form className="panel judge-form" onSubmit={(event) => { void provision(event) }}>
        <h3>Siapkan Akun Juri</h3>
        <div className="judge-admin-fields">
          <label>Nama juri<input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label>Email akun Google<input type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        </div>
        <button type="submit" className="monitoring-button primary judge-save" disabled={busy}><UserPlus size={20} aria-hidden="true" />{busy ? 'Menyiapkan...' : 'Aktifkan Akun Juri'}</button>
        <p role="status">{notice}</p>
      </form>
    </div>
  )
}
