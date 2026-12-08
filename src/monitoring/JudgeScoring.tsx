import { useRef, useState, type FormEvent } from 'react'
import { Check, ClipboardCheck, ExternalLink, UserPlus } from 'lucide-react'
import { readStoredSession } from '@/auth/session-storage'
import { postAction } from '@/services/monitoring-api'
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
  { id: 'catalog', label: 'Best Catalog Product', criteria: common },
  { id: 'innovation', label: 'Best Innovative Business Idea', criteria: common },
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

export default function JudgeScoring({ role, teams, scores, outputs, onSave }: {
  role: string; teams: Team[]; scores: Score[]; outputs: Work[]; onSave: (score: Score) => void
}) {
  const [teamId, setTeamId] = useState('')
  const [category, setCategory] = useState(judgeChallenges[0].id)
  const [hasUnsaved, setHasUnsaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const team = teams.find((entry) => entry.id === teamId) ?? teams[0]
  const challenge = judgeChallenges.find((item) => item.id === category) ?? judgeChallenges[0]
  const ballots = scores.filter((item) => Array.isArray(item.criteria))
  const active = ballots.find((item) => item.teamId === team?.id && item.category === category)
  const done = ballots.filter((item) => item.teamId === team?.id).length

  function pick(update: () => void) {
    if (hasUnsaved && !window.confirm('Ada nilai yang belum disimpan. Pindah tanpa menyimpannya?')) return
    setHasUnsaved(false)
    setNotice('')
    update()
  }

  if (role === 'admin') return <JudgeAdmin teams={teams} scores={ballots} />
  if (role !== 'juri') return null
  if (!team) return <p className="empty-state">Belum ada tim BYP 2026 yang tersedia untuk dinilai.</p>

  return (
    <section className="judge-scoring content-grid" aria-labelledby="judge-title">
      <div className="judge-workspace">
        <header><h2 id="judge-title">Lembar Penilaian Challenge</h2><p className="muted">{done} dari 3 karya tim sudah dinilai</p></header>
        <label>Tim yang dinilai<select value={team.id} disabled={busy} onChange={(event) => pick(() => setTeamId(event.target.value))}>
          {teams.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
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
        {outputs.filter((item) => item.teamId === team.id && item.type === challenge.label && validLink(item.driveLink)).map((item) => (
          <a key={item.id} className="monitoring-button judge-work-link" href={validLink(item.driveLink)} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={19} aria-hidden="true" /> {item.title || 'Buka karya'}
          </a>
        ))}
      </div>
      <JudgeForm key={team.id + ':' + category} teamId={team.id} challenge={challenge} existing={active} busy={busy} setBusy={setBusy}
        notice={notice} setNotice={setNotice} onEdit={() => { setHasUnsaved(true); setNotice('') }} onSave={(score) => {
          onSave(score); setHasUnsaved(false)
        }} />
    </section>
  )
}

function JudgeForm({ teamId, challenge, existing, busy, setBusy, notice, setNotice, onEdit, onSave }: {
  teamId: string; challenge: Challenge; existing?: Score; busy: boolean; setBusy: (value: boolean) => void;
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
    const token = readStoredSession()?.token
    if (!valid || saving.current) return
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
          <label className="judge-criterion" key={label}>
            <span>{label} <small>{weight}%</small></span>
            <input type="number" min={1} max={100} step={1} inputMode="numeric" required value={values[index]} onChange={(event) => {
              const value = event.target.value
              setValues((current) => current.map((score, i) => i === index ? value : score))
              onEdit()
            }} />
          </label>
        ))}
        <label>Catatan (opsional)<textarea rows={2} maxLength={500} value={note} onChange={(event) => { setNote(event.target.value); onEdit() }} /></label>
      </fieldset>
      <div className="judge-total">Skor berbobot <strong>{valid ? numberFormat.format(total) : '–'}</strong></div>
      <button type="submit" className="monitoring-button primary judge-save" disabled={!valid || busy}><ClipboardCheck size={24} aria-hidden="true" />{busy ? 'Menyimpan...' : 'Simpan Penilaian'}</button>
      <p role="status">{notice}</p>
    </form>
  )
}

function JudgeAdmin({ teams, scores }: { teams: Team[]; scores: Score[] }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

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
      <form className="panel judge-form" onSubmit={(event) => { void provision(event) }}>
        <h3>Siapkan Akun Juri</h3>
        <div className="judge-admin-fields">
          <label>Nama juri<input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label>Email akun Google<input type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        </div>
        <button type="submit" className="monitoring-button primary judge-save" disabled={busy}><UserPlus size={20} aria-hidden="true" />{busy ? 'Menyiapkan...' : 'Aktifkan Akun Juri'}</button>
        <p role="status">{notice}</p>
      </form>
      <section className="panel judge-recap">
        <h3>Rekap Penilaian</h3>
        <table>
          <thead><tr><th scope="col">Tim</th>{judgeChallenges.map(({ id, label }) => <th key={id} scope="col">{label}</th>)}</tr></thead>
          <tbody>{teams.map((team) => (
            <tr key={team.id}><th scope="row">{team.name}</th>{judgeChallenges.map(({ id }) => {
              const entries = scores.filter((score) => score.teamId === team.id && score.category === id)
              return <td key={id}>{entries.length ? <><strong>{numberFormat.format(entries.reduce((total, item) => total + item.score, 0))}</strong><small>{entries.length} juri</small></> : 'Belum dinilai'}</td>
            })}</tr>
          ))}</tbody>
        </table>
      </section>
    </div>
  )
}
