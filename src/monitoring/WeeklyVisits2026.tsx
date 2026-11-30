import { useState } from 'react'
import { CalendarClock } from 'lucide-react'
import { readStoredSession } from '@/auth/session-storage'
import { postAction } from '@/services/monitoring-api'
import { jakartaDate, jakartaTimestamp } from './monitoring-schedule'

export type WeeklyVisit = { teamId: string; week: number; plannedVisitAt: string; updatedAt: string }
type Team = { id: string; name: string; campus: string; umkm: string }
type VisitInput = { date: string; time: string }

export function WeeklyVisitEditor({ teamId, week, visits, onSave }: {
  teamId: string; week: number; visits: WeeklyVisit[]; onSave: (visit: WeeklyVisit) => void
}) {
  const saved = visits.find((visit) => visit.week === week)?.plannedVisitAt ?? ''
  const [draft, setDraft] = useState<VisitInput | null>(null)
  const input = draft ?? { date: saved.slice(0, 10), time: saved.slice(11, 16) }
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [clearing, setClearing] = useState(false)
  const scheduled = visits.filter((visit) => visit.plannedVisitAt).sort((a, b) => a.week - b.week)

  function changeInput(patch: Partial<VisitInput>) {
    setDraft({ ...input, ...patch })
    setMessage('')
    setError('')
    setClearing(false)
  }

  async function save(value: string) {
    if (busy) return
    if (value === saved) {
      setError('')
      setMessage(value ? `Jadwal Minggu ${week} sudah tersimpan.` : '')
      return
    }
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const session = readStoredSession()
      if (!session) throw new Error('Sesi login berakhir. Silakan masuk kembali.')
      const response = await postAction('saveWeeklyVisit', {
        session_token: session.token, team_id: teamId, week, planned_visit_at: value,
      })
      const confirmed = response.visit as WeeklyVisit | undefined
      if (confirmed?.teamId !== teamId || confirmed.week !== week || confirmed.plannedVisitAt !== value || !confirmed.updatedAt) {
        throw new Error('Penyimpanan jadwal belum dikonfirmasi.')
      }
      onSave(confirmed)
      setDraft(null)
      setClearing(false)
      setMessage(value ? `Jadwal Minggu ${week} tersimpan.` : `Jadwal Minggu ${week} dikosongkan.`)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Jadwal belum tersimpan. Silakan coba lagi.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="weekly-visit-editor">
      <h3>Rencana Kunjungan ke UMKM</h3>
      <p className="muted">Silakan isi rencana tanggal dan jam kunjungan setelah berkoordinasi dengan UMKM. Informasi ini digunakan panitia untuk mengatur kehadiran, monitoring, dan dokumentasi kegiatan.</p>
      <p className="muted">Minggu {week} · Simpan jadwal kunjungan terpisah dari draft laporan.</p>
      <form className="weekly-visit-controls" onSubmit={(event) => {
        event.preventDefault()
        if (!input.date || !input.time) {
          setError('Isi tanggal dan jam kunjungan.')
          return
        }
        void save(`${input.date}T${input.time}`)
      }}>
        <label>
          Tanggal kunjungan
          <input type="date" min="2026-01-01" max="2026-12-31" required value={input.date} disabled={busy} onChange={(event) => changeInput({ date: event.target.value })} />
        </label>
        <label>
          Jam kunjungan (WIB)
          <input type="time" required value={input.time} disabled={busy} onChange={(event) => changeInput({ time: event.target.value })} />
        </label>
        <button type="submit" className="monitoring-button primary" disabled={busy || clearing}>
          <CalendarClock size={16} /> {busy ? 'Menyimpan...' : 'Simpan Jadwal Kunjungan'}
        </button>
        {saved && !clearing && <button type="button" className="monitoring-button" disabled={busy} onClick={() => setClearing(true)}>Kosongkan jadwal</button>}
      </form>
      {clearing && <div className="weekly-actions">
        <span>Kosongkan jadwal tersimpan untuk Minggu {week}?</span>
        <button type="button" className="monitoring-button" disabled={busy} onClick={() => { void save('') }}>Ya, kosongkan</button>
        <button type="button" className="monitoring-button" disabled={busy} onClick={() => setClearing(false)}>Batal</button>
      </div>}
      {message && <p className="form-message" role="status">{message}</p>}
      {error && <p className="weekly-note" role="alert">{error}</p>}
      {scheduled.length > 0 && <div>
        <strong>Jadwal tim yang tersimpan</strong>
        <ul>
          {scheduled.map((visit) => <li key={visit.week}>Minggu {visit.week} · {jakartaTimestamp(visit.plannedVisitAt + ':00+07:00')} WIB</li>)}
        </ul>
      </div>}
    </section>
  )
}

export function WeeklyVisitSchedule({ teams, visits }: { teams: Team[]; visits: WeeklyVisit[] }) {
  const teamById = new Map(teams.map((team) => [team.id, team]))
  const today = jakartaDate()
  const rows = visits.filter((visit) => visit.plannedVisitAt && teamById.has(visit.teamId))
    .sort((a, b) => a.plannedVisitAt.localeCompare(b.plannedVisitAt))
  const next = rows.find((visit) => Date.parse(visit.plannedVisitAt + ':00+07:00') >= Date.now())
  const scheduledTeamIds = new Set(rows.map((visit) => visit.teamId))
  const pending = teams.filter((team) => !scheduledTeamIds.has(team.id))
  const todayCount = rows.filter((visit) => visit.plannedVisitAt.startsWith(today)).length
  const lastChange = visits.filter((visit) => teamById.has(visit.teamId) && Number.isFinite(Date.parse(visit.updatedAt)))
    .reduce<WeeklyVisit | undefined>((latest, visit) => !latest || Date.parse(visit.updatedAt) > Date.parse(latest.updatedAt) ? visit : latest, undefined)

  return (
    <section className="panel">
      <div className="panel-title"><h3>Jadwal Kunjungan UMKM</h3></div>
      <div className="weekly-visit-summary">
        <span><strong>{todayCount}</strong> kunjungan hari ini</span>
        <span><strong>{scheduledTeamIds.size}/{teams.length}</strong> tim sudah mengisi</span>
        <span><strong>{pending.length}</strong> tim belum mengisi</span>
      </div>
      {next && <p><strong>Kunjungan berikutnya:</strong> {jakartaTimestamp(next.plannedVisitAt + ':00+07:00')} WIB · {teamById.get(next.teamId)?.name}</p>}
      {lastChange && <p className="muted">Perubahan terakhir: {jakartaTimestamp(lastChange.updatedAt)} WIB · {teamById.get(lastChange.teamId)?.name}{!lastChange.plannedVisitAt && ' (jadwal dikosongkan)'}</p>}
      {rows.length === 0 ? <p className="empty-state">Belum ada jadwal kunjungan.</p> : (
        <div className="weekly-visit-table">
          <table>
            <thead><tr><th>Tanggal</th><th>Jam WIB</th><th>Nama Tim</th><th>Universitas</th><th>UMKM</th><th>Terakhir Diubah</th></tr></thead>
            <tbody>{rows.map((visit) => {
              const team = teamById.get(visit.teamId)
              const date = new Date(visit.plannedVisitAt + ':00+07:00')
              return (
                <tr key={`${visit.teamId}:${visit.week}`}>
                  <td>{date.toLocaleDateString('id-ID', { dateStyle: 'medium', timeZone: 'Asia/Jakarta' })}{visit.plannedVisitAt.startsWith(today) && <strong> · Hari ini</strong>}</td>
                  <td>{visit.plannedVisitAt.slice(11)}</td>
                  <td>{team?.name}<small>Minggu {visit.week}</small></td>
                  <td>{team?.campus}</td><td>{team?.umkm}</td>
                  <td>{Number.isFinite(Date.parse(visit.updatedAt)) ? jakartaTimestamp(visit.updatedAt) : '-'}</td>
                </tr>
              )
            })}</tbody>
          </table>
        </div>
      )}
      {pending.length > 0 && <details className="weekly-visit-pending"><summary>Tim yang belum mengisi jadwal ({pending.length})</summary><ul>{pending.map((team) => <li key={team.id}>{team.name} · {team.campus}</li>)}</ul></details>}
    </section>
  )
}
