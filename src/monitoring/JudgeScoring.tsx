import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, ClipboardCheck, ExternalLink, RefreshCw, UserPlus } from 'lucide-react'
import { readStoredSession } from '@/auth/session-storage'
import { ApiError, postAction } from '@/services/monitoring-api'
import { buildJudgeMatrix, buildJudgeStandings, type RecapJudge } from './judge-standings'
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
export type Score = { id: string; teamId: string; category: string; score: number; note: string; criteria: number[]; judgeEmail?: string }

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
      const payload = { session_token: token, team_id: teamId, category: challenge.id, criteria_json: JSON.stringify(criteria), note }
      const retryable = (error: unknown) => error instanceof TypeError || (error instanceof ApiError && ['TIMEOUT', 'BUSY'].includes(error.code ?? ''))
      let row: Score | undefined
      try {
        row = (await postAction('saveJudgeScore', payload)).row as Score | undefined
      } catch (firstError) {
        if (!retryable(firstError) || readStoredSession()?.token !== token) throw firstError
        // The backend upserts by authenticated judge, team and challenge under a lock.
        // Retry only the same ballot, once, and only in the same authenticated session.
        setNotice('Koneksi terganggu. Mencoba menyimpan kembali nilai yang sama...')
        await new Promise<void>(resolve => window.setTimeout(resolve, 1200))
        if (readStoredSession()?.token !== token) throw new Error('Sesi berubah. Catat nilai sebelum masuk kembali.')
        try {
          row = (await postAction('saveJudgeScore', payload)).row as Score | undefined
        } catch (secondError) {
          if (!retryable(secondError) || readStoredSession()?.token !== token) throw secondError
          // A failed HTTP response does not prove the server failed to save.
          // getData exposes only the current judge's own ballots for a jury account.
          setNotice('Memeriksa apakah nilai sudah tercatat di server...')
          try {
            const checked = await postAction('getData', { session_token: token })
            const matches = Array.isArray(checked.scores) ? (checked.scores as Score[]).filter(item =>
              item.teamId === teamId && item.category === challenge.id &&
              Array.isArray(item.criteria) && item.criteria.length === criteria.length &&
              item.criteria.every((value, index) => value === criteria[index]) &&
              (item.note ?? '').trim() === note.trim()) : []
            if (matches.length === 1) row = matches[0]
          } catch { /* Preserve the entered values if verification also fails. */ }
          if (!row) throw new Error('Koneksi gagal. Nilai masih ada di formulir, tetapi status server belum terkonfirmasi. Jangan refresh atau pindah tim sebelum mencatat nilai. Tekan Simpan Penilaian lagi saat koneksi pulih, atau gunakan lembar offline.')
        }
      }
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
  const [liveScores, setLiveScores] = useState<Score[]>([])
  const [judges, setJudges] = useState<RecapJudge[] | null>(null)
  const [backendMissing, setBackendMissing] = useState(false)
  const [fallbackScores, setFallbackScores] = useState<Score[] | null>(null)
  const fallbackMode = useRef(false)
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshError, setRefreshError] = useState(false)
  const refreshNow = useRef<() => void>(() => {})
  const matrix = buildJudgeMatrix(teams, judges ?? [], liveScores, category)
  const totalSaved = judgeChallenges.reduce((sum, item) => sum + buildJudgeMatrix(teams, judges ?? [], liveScores, item.id).saved, 0)
  const expected = teams.length * 4 * judgeChallenges.length
  const isReady = judges !== null
  const fallbackRows = buildJudgeStandings(teams, fallbackScores ?? scores, category)

  useEffect(() => {
    let active = true
    let inFlight = false
    async function refresh() {
      const token = readStoredSession()?.token
      if (!active || !token || inFlight || document.hidden) return
      inFlight = true
      setRefreshing(true)
      try {
        if (fallbackMode.current) {
          const result = await postAction('getData', { session_token: token })
          if (result.judgeScoringReady !== true || !Array.isArray(result.scores)) throw new Error('Rekap belum tersedia')
          if (!active) return
          setFallbackScores(result.scores as Score[])
          setLastRefresh(new Date())
          setRefreshError(false)
          return
        }
        const result = await postAction('getJudgeRecap', { session_token: token })
        if (result.judgeRecapReady !== true || !Array.isArray(result.scores) || !Array.isArray(result.judges)) throw new Error('Rekap belum tersedia')
        if (!active) return
        setLiveScores(result.scores as Score[])
        setJudges(result.judges as RecapJudge[])
        setBackendMissing(false)
        setLastRefresh(new Date())
        setRefreshError(false)
      } catch (error) {
        if (active) {
          setRefreshError(true)
          const missing = error instanceof Error && error.message.includes('Unknown action')
          if (missing) { fallbackMode.current = true; setBackendMissing(true) }
        }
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
      refreshNow.current()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Akun belum tersimpan.') }
    finally { setBusy(false) }
  }

  return (
    <div className="judge-scoring content-grid">
      <section className="panel judge-recap">
        <div className="judge-recap-heading">
          <div>
            <h3>Monitoring &amp; Hasil Penilaian</h3>
            <p className="muted">{lastRefresh ? `Diperbarui ${refreshTime.format(lastRefresh)} WIB` : 'Menunggu pembaruan pertama'}</p>
          </div>
          <button type="button" className="monitoring-button icon" title="Perbarui klasemen" aria-label="Perbarui klasemen" disabled={refreshing}
            onClick={() => refreshNow.current()}><RefreshCw size={18} aria-hidden="true" /></button>
        </div>
        {backendMissing ? <p role="status">Matriks memerlukan deployment Apps Script terbaru. Rekap sementara di bawah belum dapat membedakan identitas juri. Setelah deployment, muat ulang halaman.</p> : refreshError && <p role="status">Sinkronisasi gagal. Data terakhir tetap ditampilkan dan hasil akhir belum dapat dipastikan.</p>}
        {isReady && <div className="judge-recap-progress">
          <div><small>Keseluruhan</small><strong>{totalSaved} / {expected}</strong><progress value={Math.min(totalSaved, expected)} max={expected || 1} /></div>
          <div><small>Challenge terpilih</small><strong>{matrix.saved} / {teams.length * 4}</strong></div>
          <div><small>Juri aktif</small><strong>{matrix.judges.length} / 4</strong></div>
        </div>}
        {isReady && matrix.judges.length !== 4 && <p role="status">Jumlah akun juri aktif bukan empat. Periksa akun sebelum menetapkan hasil.</p>}
        {matrix.conflicts > 0 && <p role="status">Terdapat {matrix.conflicts} penilaian ganda. Periksa database sebelum menetapkan hasil.</p>}
        <div className="judge-choices" role="group" aria-label="Kategori klasemen">
          {judgeChallenges.map((item) => <button key={item.id} type="button" className={item.id === category ? 'monitoring-button primary' : 'monitoring-button'}
            aria-pressed={item.id === category} onClick={() => setCategory(item.id)}>{item.label}</button>)}
        </div>
        {isReady ? <>
          <p className="muted">{matrix.complete && !refreshError ? 'Seluruh nilai challenge ini lengkap. Peringkat dihitung dari akumulasi skor berbobot empat juri.' : 'Progres sementara. Peringkat akhir muncul setelah seluruh tim dinilai empat juri dan data tersinkron.'}</p>
          <div className="judge-recap-table judge-matrix">
            <table>
              <thead><tr><th scope="col">Peringkat</th><th scope="col">Tim</th>{matrix.judges.map(j => <th scope="col" key={j.email} title={j.email}>{j.name}</th>)}<th scope="col">Total / 400</th><th scope="col">Rata-rata</th><th scope="col">Progres</th></tr></thead>
              <tbody>{matrix.rows.map(row => <tr key={row.id}>
                <td>{matrix.complete && !refreshError ? row.rank : '–'}</td><th scope="row">{row.name}</th>
                {row.cells.map(cell => <td key={cell.email} className={cell.conflict ? 'judge-cell-conflict' : cell.score !== null ? 'judge-cell-done' : 'judge-cell-pending'}>{cell.conflict ? 'Ganda' : cell.score !== null ? <><Check size={14} aria-label="Sudah menilai" /> {numberFormat.format(cell.score)}</> : <span aria-label="Belum menilai">–</span>}</td>)}
                <td>{row.count ? numberFormat.format(row.score) : '–'}</td><td>{row.count ? numberFormat.format(row.score/row.count) : '–'}</td><td>{row.count}/4</td>
              </tr>)}</tbody>
            </table>
          </div>
          <p className="muted">Tanda centang berarti nilai tersimpan. Tanda – berarti belum dinilai atau belum valid. Rata-rata sementara dihitung dari nilai yang telah masuk. Data diperbarui otomatis setiap 5 detik saat tab aktif, sesuai respons server.</p>
        </> : backendMissing ? <div className="judge-recap-table">
          <table><thead><tr><th scope="col">Tim</th><th scope="col">Total sementara</th><th scope="col">Lembar masuk</th></tr></thead>
          <tbody>{fallbackRows.map(row => <tr key={row.id}><th scope="row">{row.name}</th><td>{row.count ? numberFormat.format(row.score) : '–'}</td><td>{row.count}</td></tr>)}</tbody></table>
          <p className="muted">Peringkat akhir tidak tersedia sampai identitas empat juri dapat diverifikasi.</p>
        </div> : <p className="muted">Menunggu rekap resmi dari server.</p>}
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
