import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import {
  Bell,
  BookOpen,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  Gauge,
  GraduationCap,
  LogOut,
  Menu,
  X,
  Medal,
  Search,
  Users,
  UploadCloud,
} from 'lucide-react'
import { useAuth } from '@/auth/useAuth'
import { readStoredSession } from '@/auth/session-storage'
import { getMonitoringConfig, hasGoogleBackend } from '@/lib/monitoring-config'
import { getTeamPhoto } from '@/lib/team-photos'
import { postAction } from '@/services/monitoring-api'
import { prepareSubmission, saveSubmission, type SubmissionAttempt } from './submission'
import AiToolkit from './AiToolkit'
import ParticipantArchive from './ParticipantArchive'
import JudgeScoring, { type Score } from './JudgeScoring'
import WeeklyReports2026, { stateOf, weeklyCompletion, type WeeklyReport } from './WeeklyReports2026'
import { WeeklyVisitSchedule, type WeeklyVisit } from './WeeklyVisits2026'
import { activationDate, finalDeadlineLabel, reportingPeriods, reportIsOpen } from './monitoring-schedule'
import './MonitoringPage.css'

type Role = 'admin' | 'dosen' | 'mahasiswa' | 'umkm' | 'juri' | 'viewer'
type View = 'dashboard' | 'learning' | 'weekly' | 'outputs' | 'challenge' | 'pendamping' | 'approvals' | 'reports' | 'archive'
type TeamStatus = 'aman' | 'perlu_perhatian' | 'kritis'
type OutputStatus = 'draft' | 'submitted' | 'revision' | 'approved'

type Profile = {
  role: Role
  name: string
  title: string
  email?: string
}

type Team = {
  id: string
  name: string
  nickname?: string
  campus: string
  umkm: string
  members: string[]
  umkmCategory: string
  umkmOwner: string
  umkmLocation: string
  progress: number
  status: TeamStatus
  reports: number
  outputs: number
}

type LearningModule = { id: string; title: string; date: string; materialName: string; materialUrl: string }
type TeamActivation = { teamId: string; students: number; umkm: boolean }

type OutputItem = {
  id: string
  teamId: string
  type: string
  title: string
  status: OutputStatus
  linkStatus: 'valid format' | 'perlu dicek' | 'kosong' | 'restricted' | 'perlu revisi'
  umkmFeedback: string
  driveLink?: string
}

type Mentor = {
  id: string
  name: string
  email: string
  role: 'dosen' | 'admin_panitia'
  campus: string
  specialization: string
  assignedTeams: number
  status: 'aktif' | 'perlu_penugasan'
}

type MonitoringData = {
  teams: Team[]
  learningModules: LearningModule[]
  visits: WeeklyVisit[]
  activations?: TeamActivation[]
  reports: WeeklyReport[]
  outputs: OutputItem[]
  scores: Score[]
  judgeScoringReady?: boolean
  judgeScoringSchema?: string
  mentors: Mentor[]
}

type BackendStatus = {
  mode: 'loading' | 'error' | 'google'
  message: string
  sheetId?: string
}


const emptyMonitoringData: MonitoringData = { teams: [], learningModules: [], visits: [], reports: [], outputs: [], scores: [], mentors: [] }

const navItems: Array<{ key: View; label: string; icon: typeof Gauge }> = [
  { key: 'dashboard', label: 'Dashboard', icon: Gauge },
  { key: 'archive', label: 'Hasil & Sertifikat', icon: Medal },
  { key: 'learning', label: 'Course', icon: BookOpen },
  { key: 'weekly', label: 'Laporan', icon: ClipboardCheck },
  { key: 'outputs', label: 'Output', icon: UploadCloud },
  { key: 'challenge', label: 'Challenge', icon: Medal },
  { key: 'pendamping', label: 'Pendamping', icon: Users },
  { key: 'approvals', label: 'Persetujuan Akun', icon: ClipboardCheck },
  { key: 'reports', label: 'Export', icon: FileSpreadsheet },
]

function initials(value: string) {
  return value
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

function statusLabel(value: string) {
  return value.replace(/_/g, ' ')
}

function downloadCsv(filename: string, rows: Array<Record<string, string | number>>) {
  const headers = Object.keys(rows[0] ?? { status: 'Tidak ada data' })
  const escape = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`
  const csv = [headers.join(','), ...rows.map((row) => headers.map((header) => escape(row[header] ?? '')).join(','))].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

async function fetchGoogleData(): Promise<MonitoringData> {
  const token = readStoredSession()?.token
  if (!token) throw new Error('Sesi login tidak tersedia.')
  const payload = await postAction('getData', { session_token: token })
  const teams = ((payload.teams as Team[] | undefined) ?? []).filter((team) => team.id.startsWith('byp26-'))
  const teamIds = new Set(teams.map((team) => team.id))
  return {
    teams,
    learningModules: (payload.learningModules as LearningModule[] | undefined) ?? [],
    visits: (payload.visits as WeeklyVisit[] | undefined) ?? [],
    activations: payload.activations as TeamActivation[] | undefined,
    reports: ((payload.reports as WeeklyReport[] | undefined) ?? []).filter((row) => teamIds.has(row.teamId)),
    outputs: ((payload.outputs as OutputItem[] | undefined) ?? []).filter((row) => teamIds.has(row.teamId)),
    scores: ((payload.scores as Score[] | undefined) ?? []).filter((row) => teamIds.has(row.teamId)),
    judgeScoringReady: payload.judgeScoringReady === true && payload.judgeScoringSchema === 'two-challenges-v2',
    judgeScoringSchema: typeof payload.judgeScoringSchema === 'string' ? payload.judgeScoringSchema : undefined,
    mentors: (payload.mentors as Mentor[] | undefined) ?? [],
  }
}

function getScopedTeams(_profile: Profile, sourceTeams: Team[]) {
  return sourceTeams
}

function toMonitoringRole(role: string): Role {
  if (['super_admin', 'admin_panitia', 'admin'].includes(role)) return 'admin'
  if (role === 'ketua_tim') return 'mahasiswa'
  if (role === 'dosen' || role === 'mahasiswa' || role === 'umkm' || role === 'juri') return role
  return 'viewer'
}

function MonitoringPage() {
  const { profile: authProfile, logout } = useAuth()
  const [view, setView] = useState<View>(() => authProfile?.role === 'juri' ? 'challenge' : 'dashboard')
  const [query, setQuery] = useState('')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [data, setData] = useState<MonitoringData>(emptyMonitoringData)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [backendStatus, setBackendStatus] = useState<BackendStatus>(() => ({
    mode: hasGoogleBackend() ? 'loading' : 'error',
    message: hasGoogleBackend() ? 'Menghubungkan ke Google Sheet...' : 'Backend Google belum dikonfigurasi.',
    sheetId: getMonitoringConfig().sheetId,
  }))

  const profile = useMemo<Profile | null>(() => authProfile ? {
    role: toMonitoringRole(authProfile.role),
    name: authProfile.name,
    title: authProfile.title,
    email: authProfile.email,
  } : null, [authProfile])

  useEffect(() => {
    let cancelled = false
    if (!hasGoogleBackend() || !authProfile) return
    fetchGoogleData()
      .then((nextData) => {
        if (cancelled) return
        setData(nextData)
        setBackendStatus({ mode: 'google', message: 'Data monitoring berhasil dimuat.', sheetId: getMonitoringConfig().sheetId })
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setBackendStatus({
          mode: 'error',
          message: error instanceof Error ? error.message : 'Data monitoring belum dapat dimuat.',
          sheetId: getMonitoringConfig().sheetId,
        })
      })

    return () => {
      cancelled = true
    }
  }, [authProfile, loadAttempt])

  const scopedTeams = useMemo(() => {
    const base = profile ? getScopedTeams(profile, data.teams) : []
    const cleanQuery = query.toLowerCase().trim()
    if (!cleanQuery) return base
    return base.filter((team) => `${team.name} ${team.nickname ?? ''} ${team.campus} ${team.umkm} ${team.members.join(' ')}`.toLowerCase().includes(cleanQuery))
  }, [data.teams, profile, query])

  if (!profile) return null
  const isJudge = profile.role === 'juri'
  const canReadArchive = ['mahasiswa', 'umkm', 'dosen'].includes(profile.role)

  return (
    <div className={`monitoring-shell${isJudge ? " judge-shell" : ""}`}>
      <div className={`monitoring-app${mobileNavOpen ? " mobile-nav-open" : ""}`}>
        <div className="monitoring-mobile-header">
          <button type="button" className="monitoring-button mobile-menu-toggle" aria-label={mobileNavOpen ? "Tutup menu" : "Buka menu"} aria-expanded={mobileNavOpen} aria-controls="monitoring-sidebar" onClick={() => setMobileNavOpen(open => !open)}>{mobileNavOpen ? <X size={22} /> : <Menu size={22} />}</button>
          <div className="mobile-brand"><img src="/images/byp-2026-logo-final.jpeg" alt="" /><div><strong>Babel Youthpreneur</strong><small>{isJudge ? "Penilaian Juri" : profile.title}</small></div></div>
          <button type="button" className="monitoring-button mobile-logout" aria-label="Keluar" onClick={() => { void logout() }}><LogOut size={20} /></button>
        </div>
        <aside className="monitoring-sidebar" id="monitoring-sidebar">
          <div className="brand-row">
            <img className="brand-mark" src="/images/byp-2026-logo-final.jpeg" alt="" />
            <div>
              <p className="sidebar-title">Babel Youthpreneur</p>
              <h2 className="sidebar-heading">Monitoring System</h2>
            </div>
          </div>

          <nav className="monitoring-nav" aria-label="Navigasi monitoring">
            {navItems.filter((item) => isJudge ? ['challenge', 'weekly'].includes(item.key) : (item.key !== 'archive' || canReadArchive) && (item.key !== 'pendamping' || profile.role === 'admin' || profile.role === 'dosen') && (!['approvals', 'challenge'].includes(item.key) || profile.role === 'admin')).map((item) => {
              const Icon = item.icon
              return (
                <button className={`nav-button${view === item.key ? ' active' : ''}${item.key === 'challenge' ? ' judge-nav-button' : ''}`} key={item.key} aria-current={view === item.key ? 'page' : undefined} onClick={() => { setView(item.key); setMobileNavOpen(false) }}>
                  <Icon size={18} />
                  {item.key === 'challenge' ? 'Penilaian Juri' : isJudge && item.key === 'weekly' ? 'Laporan Peserta' : item.label}
                </button>
              )
            })}
          </nav>

          <div className="profile-row">
            <div className="avatar">{initials(profile.name)}</div>
            <div>
              <strong>{profile.name}</strong>
              <small>{profile.title}</small>
            </div>
          </div>
          <button className="monitoring-button" onClick={() => { void logout() }}>
            <LogOut size={16} /> Keluar
          </button>
        </aside>

        <main className={`monitoring-main${view === "challenge" ? " monitoring-scoring-view" : ""}`}>
          <header className="monitoring-topbar">
            <div>
              <p className="workspace-label">Workspace {profile.title}</p>
              <h1 className="page-title">{isJudge && view === 'weekly' ? 'Laporan Peserta' : pageTitle(view)}</h1>
            </div>
            <div className="top-actions">
              <label className="monitoring-search-label">
                <span className="sr-only">Cari data monitoring</span>
                <input className="search-box" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari tim, kampus, UMKM..." />
              </label>
              <button className="monitoring-button icon" title="Cari">
                <Search size={18} />
              </button>
              <button className="monitoring-button icon" title="Notifikasi">
                <Bell size={18} />
              </button>
            </div>
          </header>

          <BackendNotice status={backendStatus} showSheet={profile.role === 'admin'} />
          {backendStatus.mode === 'google' && data.teams.length === 0 && <div className="backend-notice local"><strong>Roster 2026 belum dimuat</strong><span>Admin perlu menjalankan setup2026Roster dari editor Apps Script dan menetapkan tim pada akun peserta. Data 2025 tidak ditampilkan di dashboard ini.</span></div>}
          {backendStatus.mode === 'error' && <button className="monitoring-button" onClick={() => { setBackendStatus((current) => ({ ...current, mode: 'loading', message: 'Memuat ulang data monitoring...' })); setLoadAttempt((value) => value + 1) }}>Coba muat ulang data</button>}

          {view === 'dashboard' && <div className="panel byp-private"><h2>Grand Final BYP 2026 telah selesai</h2><p>Hasil resmi, dokumentasi, dan liputan media tersedia di website. {canReadArchive ? 'Nilai tim dan sertifikat dapat diakses melalui menu Hasil & Sertifikat.' : profile.role === 'admin' ? 'Panitia dapat meninjau rekap penilaian melalui menu Penilaian Juri.' : 'Pengumuman resmi tersedia untuk publik.'}</p><div className="flex flex-wrap gap-2">{canReadArchive && <button className="monitoring-button primary" onClick={() => setView('archive')}>Hasil & Sertifikat</button>}<a className="monitoring-button" href="#/hasil-2026">Lihat hasil resmi</a></div></div>}
          {view === 'archive' && canReadArchive && <ParticipantArchive />}
          {view === 'dashboard' && <Dashboard profile={profile} teams={scopedTeams} reports={data.reports} outputs={data.outputs} visits={data.visits} activations={data.activations} />}
          {view === 'learning' && <LearningCenter profile={profile} modules={data.learningModules} setData={setData} />}
          {view === 'weekly' && <WeeklyReports2026 profile={profile} teams={scopedTeams} reports={data.reports} visits={data.visits} onVisit={(visit) => {
            setData((current) => ({
              ...current, visits: [...current.visits.filter((item) => item.teamId !== visit.teamId || item.week !== visit.week), visit],
            }))
          }} onReport={(report) => {
            setData((current) => ({ ...current, reports: [report, ...current.reports.filter((item) => item.id !== report.id)] }))
            if (report.week === 3) void fetchGoogleData().then(setData).catch(() => {})
          }} />}
          {view === 'outputs' && <OutputTracker profile={profile} teams={scopedTeams} outputs={data.outputs} setData={setData} />}
          {view === 'challenge' && backendStatus.mode === 'google' && !data.judgeScoringReady && <p className="empty-state">{data.judgeScoringSchema !== 'two-challenges-v2' ? 'Backend penilaian belum diperbarui ke dua challenge. Panitia perlu deploy versi Apps Script terbaru.' : 'Penilaian belum dibuka. Hubungi panitia.'}</p>}
          {view === 'challenge' && data.judgeScoringReady && <JudgeScoring role={profile.role} teams={scopedTeams} scores={data.scores} outputs={data.outputs} onSave={(score) => {
            setData((current) => ({ ...current, scores: [...current.scores.filter((item) => item.id !== score.id), score] }))
          }} />}
          {view === 'pendamping' && <MentorCenter profile={profile} mentors={data.mentors} teams={scopedTeams} />}
          {view === 'approvals' && <ApprovalCenter />}
          {view === 'reports' && <ReportCenter profile={profile} teams={scopedTeams} />}
        </main>
      </div>
    </div>
  )
}

function BackendNotice({ status, showSheet }: { status: BackendStatus; showSheet: boolean }) {
  return (
    <div className={status.mode === 'google' ? 'backend-notice connected' : 'backend-notice local'}>
      <strong>{status.mode === 'google' ? 'Data terhubung' : status.mode === 'loading' ? 'Memuat data' : 'Data belum dapat dimuat'}</strong>
      <span>{status.message}</span>
      {showSheet && status.sheetId && <a href={`https://docs.google.com/spreadsheets/d/${status.sheetId}/edit`} target="_blank" rel="noreferrer">Buka Google Sheet</a>}
    </div>
  )
}

function getActionItems(visibleTeams: Team[], activeReports: WeeklyReport[], activeOutputs: OutputItem[]) {
  return visibleTeams.flatMap((team) => {
    const reports = activeReports.filter((report) => report.teamId === team.id)
    const outputs = activeOutputs.filter((output) => output.teamId === team.id)
    const actions: Array<{ type: string; team: string; detail: string; tone: string }> = []

    if (reportingPeriods.some(({ week }) => reportIsOpen(week) && ['missing', 'draft', 'revision'].includes(stateOf(reports.find((report) => report.week === week))))) {
      actions.push({ type: 'Laporan', team: team.name, detail: 'Laporan mingguan belum lengkap atau perlu dikejar.', tone: 'pending' })
    }
    if (reportIsOpen(3) && (outputs.length === 0 || outputs.some((output) => output.linkStatus === 'kosong'))) {
      actions.push({ type: 'Output', team: team.name, detail: 'Ada output yang belum memiliki link atau belum dikirim.', tone: 'revision' })
    }
    if (outputs.some((output) => ['perlu dicek', 'restricted', 'perlu revisi'].includes(output.linkStatus))) {
      actions.push({ type: 'Link', team: team.name, detail: 'Ada link output yang perlu dicek panitia sebelum final.', tone: 'submitted' })
    }
    if (team.status === 'kritis') {
      actions.push({ type: 'Kritis', team: team.name, detail: 'Perlu eskalasi ke dosen pendamping dan panitia.', tone: 'kritis' })
    }

    return actions
  })
}

function Dashboard({ profile, teams: visibleTeams, reports: activeReports, outputs: activeOutputs, visits, activations }: {
  profile: Profile; teams: Team[]; reports: WeeklyReport[]; outputs: OutputItem[]; visits: WeeklyVisit[]; activations?: TeamActivation[]
}) {
  const teamIds = new Set(visibleTeams.map((team) => team.id))
  const reports = activeReports.filter((report) => teamIds.has(report.teamId))
  const finalReports = reports.filter((report) => report.week === 3)
  const completedWorks = finalReports.filter(({ finalOutputs }) => finalOutputs?.marketing && finalOutputs.catalog && finalOutputs.business).length
  const confirmedUmkm = finalReports.filter((report) => report.umkmApproved || (stateOf(report) === 'verified' && report.umkmApprovalUrl)).length
  const accountStatus = activations?.filter((activation) => teamIds.has(activation.teamId))
  const totalStudents = visibleTeams.reduce((sum, team) => sum + team.members.length, 0)
  const averageProgress = Math.round(visibleTeams.reduce((sum, team) => sum + reportingPeriods.reduce((total, { week }) =>
    total + weeklyCompletion(reports.find((item) => item.teamId === team.id && item.week === week), week), 0), 0) / Math.max(1, visibleTeams.length * reportingPeriods.length))
  const actions = getActionItems(visibleTeams, activeReports, activeOutputs)

  return (
    <div className="content-grid">
      <section className="hero-strip">
        <div>
          <p className="eyebrow">Command Center</p>
          <h2>Babel Youthpreneur 2026</h2>
          <p>Aktivasi akun pada {activationDate}. Batas akhir challenge {finalDeadlineLabel}.</p>
          <span className="role-pill status-pill submitted">Role aktif: {profile.title}</span>
        </div>
        <div className="progress-ring">
          <strong>{averageProgress}%</strong>
        </div>
      </section>

      <section className="metric-grid">
        <Metric label="Total Tim" value={visibleTeams.length} hint="Sesuai hak akses role" />
        {accountStatus && <>
          <Metric label="Akun Mahasiswa Aktif" value={accountStatus.reduce((sum, item) => sum + item.students, 0)} hint={`${totalStudents} mahasiswa di roster`} />
          <Metric label="UMKM dengan Akun Aktif" value={accountStatus.filter((item) => item.umkm).length} hint={`${visibleTeams.length} tim dampingan`} />
        </>}
        {reportingPeriods.map(({ week, dates }) => (
          <Metric key={week} label={`Laporan Minggu ${week}`} value={`${reports.filter((item) => item.week === week && ['submitted', 'revision', 'verified'].includes(stateOf(item))).length}/${visibleTeams.length}`} hint={dates} />
        ))}
        <Metric label="Progres Checklist" value={`${averageProgress}%`} hint="Rata-rata progres tiga minggu" />
        <Metric label="Tiga Karya Lengkap" value={completedWorks} hint="Tim dengan tiga tautan karya" />
        <Metric label="Konfirmasi UMKM" value={confirmedUmkm} hint="Tim dengan persetujuan atau bukti terverifikasi" />
        {profile.role === 'admin' && <Metric label="Tim Perlu Perhatian" value={new Set(actions.map((action) => action.team)).size} hint="Laporan dan keluaran yang perlu ditindaklanjuti" />}
      </section>

      {['admin', 'dosen', 'mahasiswa', 'umkm'].includes(profile.role) && <WeeklyVisitSchedule teams={visibleTeams} visits={visits} />}

      {profile.role === 'admin' && (
        <section className="panel">
          <div className="panel-title">
            <h3>Action List Panitia</h3>
            <span className="muted">{actions.length} prioritas</span>
          </div>
          <div className="action-list">
            {actions.length === 0 && <div className="empty-state">Tidak ada isu kritis untuk role ini.</div>}
            {actions.map((action) => (
              <article className="action-item" key={`${action.type}-${action.team}`}>
                <span className={`status-pill ${action.tone}`}>{action.type}</span>
                <strong>{action.team}</strong>
                <p>{action.detail}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="panel">
        <div className="panel-title">
          <h3>Monitoring Tim</h3>
          <span className="muted">{visibleTeams.length} tim</span>
        </div>
        <TeamList teams={visibleTeams} />
      </section>
    </div>
  )
}

function LearningCenter({ profile, modules, setData }: { profile: Profile; modules: LearningModule[]; setData: Dispatch<SetStateAction<MonitoringData>> }) {
  return (
    <div className="content-grid">
      <section className="hero-strip">
        <div>
          <p className="eyebrow">Materi Grand Final • 17 Desember 2026</p>
          <h2>Perjalanan Membangun dan Mengembangkan Usaha Ishadi Cual</h2>
          <p>Narasumber: Hj. Isnawaty Hadi (Ishadi Cual).</p>
        </div>
        <GraduationCap size={96} color="#0f766e" />
      </section>
      <section className="learning-grid" aria-label="Materi Grand Final">
        <article className="learning-card">
          <div className="module-head"><BookOpen size={28} /><div><h3>Studi kasus pengembangan UMKM wastra</h3><p>Materi narasumber • 22 halaman</p></div></div>
          <p className="muted">Pelestarian kain cual, perjalanan dan branding usaha, inovasi produk, pemasaran digital, kolaborasi dengan pemangku kepentingan, serta pesan untuk generasi muda.</p>
          <a className="monitoring-button primary" href="/files/BYP_2026_Materi_Ishadi_Cual.pdf" target="_blank" rel="noopener noreferrer">Buka Materi PDF</a>
          <a className="monitoring-button" href="/files/BYP_2026_Materi_Ishadi_Cual.pdf" download>Unduh PDF</a>
        </article>
      </section>
      <AiToolkit />
      <section className="hero-strip">
        <div>
          <p className="eyebrow">Learning Center</p>
          <h2>Pembekalan 18 November 2026</h2>
          <p>Materi narasumber yang sudah diterima panitia. Batas pengumpulan karya challenge: {finalDeadlineLabel}.</p>
        </div>
        <GraduationCap size={96} color="#0f766e" />
      </section>
      <section className="learning-grid">
        {modules.map((module, index) => <ModuleCard key={module.id} module={module} index={index} canEdit={profile.role === 'admin'} setData={setData} />)}
        {modules.length === 0 && <div className="empty-state">Modul belum tersedia. Admin perlu menjalankan setup2026Roster pada Apps Script terbaru.</div>}
      </section>
    </div>
  )
}

function ModuleCard({ module, index, canEdit, setData }: { module: LearningModule; index: number; canEdit: boolean; setData: Dispatch<SetStateAction<MonitoringData>> }) {
  const [url, setUrl] = useState(module.materialUrl)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function save() {
    const token = readStoredSession()?.token
    if (!token || busy) return
    setBusy(true)
    setMessage('')
    try {
      const result = await postAction('saveModule', { session_token: token, module_id: module.id, material_url: url.trim() })
      const materialUrl = String(result.materialUrl ?? '')
      setData((current) => ({ ...current, learningModules: current.learningModules.map((item) => item.id === module.id ? { ...item, materialUrl } : item) }))
      setMessage('Tautan materi tersimpan.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Tautan belum tersimpan.')
    } finally { setBusy(false) }
  }

  return <article className="learning-card">
    <div className="module-head"><div className="module-number">{String(index + 1).padStart(2, '0')}</div><div><h3>{module.title}</h3><p>{module.date}</p></div></div>
    <p className="muted">{module.materialName}</p>
    {module.materialUrl ? <a className="monitoring-button primary" href={module.materialUrl} target="_blank" rel="noopener noreferrer">Buka Materi</a> : <p className="muted">Tautan materi belum dipublikasikan.</p>}
    {canEdit && <div className="module-editor"><label>URL Google Drive materi<input type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://drive.google.com/..." /></label><button className="monitoring-button" onClick={() => { void save() }} disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan Tautan'}</button></div>}
    {message && <p className="form-message" role="status">{message}</p>}
  </article>
}

function OutputTracker({ profile, teams: visibleTeams, outputs: activeOutputs, setData }: { profile: Profile; teams: Team[]; outputs: OutputItem[]; setData: Dispatch<SetStateAction<MonitoringData>> }) {
  const visibleOutputs = activeOutputs.filter((output) => visibleTeams.some((team) => team.id === output.teamId))
  const [teamId, setTeamId] = useState(visibleTeams[0]?.id ?? '')
  const [type, setType] = useState('Digital Marketing Strategy')
  const [title, setTitle] = useState('')
  const [driveLink, setDriveLink] = useState('')
  const [message, setMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const inFlight = useRef(false)
  const attempt = useRef<SubmissionAttempt | null>(null)
  const selectedTeamId = teamId || visibleTeams[0]?.id || ''
  const columns: Array<{ key: OutputStatus; label: string }> = [
    { key: 'draft', label: 'Belum dikirim' },
    { key: 'submitted', label: 'Perlu validasi' },
    { key: 'revision', label: 'Perlu revisi' },
    { key: 'approved', label: 'Valid' },
  ]

  async function submitOutput() {
    if (inFlight.current) return
    const targetTeam = visibleTeams.find((team) => team.id === selectedTeamId)
    if (!targetTeam || !title.trim()) {
      setMessage('Pilih tim dan isi judul output sebelum menyimpan.')
      return
    }

    const cleanLink = driveLink.trim()
    const payload = {
      team_id: targetTeam.id,
      type,
      title: title.trim(),
      drive_link: cleanLink,
    }
    attempt.current = prepareSubmission(payload, attempt.current)
    inFlight.current = true
    setIsSubmitting(true)
    setMessage('')
    try {
      const row = await saveSubmission('submitOutput', payload, attempt.current.id)
      const output: OutputItem = {
        id: row.id, teamId: row.team_id, type: String(row.type ?? ''), title: String(row.title ?? ''),
        status: String(row.status ?? 'submitted') as OutputStatus,
        linkStatus: String(row.link_status ?? 'kosong') as OutputItem['linkStatus'],
        umkmFeedback: String(row.umkm_feedback ?? ''), driveLink: String(row.drive_link ?? ''),
      }
      setData((current) => {
        const outputs = [output, ...current.outputs.filter((item) => item.id !== output.id)]
        return { ...current, outputs, teams: current.teams.map((team) => team.id === targetTeam.id ? { ...team, outputs: outputs.filter((item) => item.teamId === team.id).length } : team) }
      })
      attempt.current = null
      setTitle('')
      setDriveLink('')
      setMessage('Output berhasil dikirim ke Google Sheet.')
    } catch (error) {
      setMessage(`${error instanceof Error ? error.message : 'Pengiriman belum dapat dikonfirmasi.'} Isian Anda tetap tersedia di halaman ini.`)
    } finally {
      inFlight.current = false
      setIsSubmitting(false)
    }
  }

  return (
    <div className="content-grid">
      {(profile.role === 'admin' || profile.role === 'mahasiswa') && (
        <section className="panel">
          <div className="panel-title">
            <h3>Upload Output</h3>
            <span className="muted">Batas pengumpulan {finalDeadlineLabel}</span>
          </div>
          <div className="form-grid" inert={isSubmitting}>
            <label>Tim <select value={selectedTeamId} onChange={(event) => setTeamId(event.target.value)}><option value="">Pilih tim</option>{visibleTeams.map((team) => <option value={team.id} key={team.id}>{team.name}</option>)}</select></label>
            <label>Jenis Output <select value={type} onChange={(event) => setType(event.target.value)}><option>Digital Marketing Strategy</option><option>Best Catalog Product</option><option>Best Innovative Business Idea</option></select></label>
            <label>Judul <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Judul output" /></label>
            <label>Link Google Drive <input value={driveLink} onChange={(event) => setDriveLink(event.target.value)} placeholder="Opsional jika belum ada" /></label>
            <button className="monitoring-button primary" disabled={isSubmitting || !selectedTeamId} onClick={submitOutput}>{isSubmitting ? 'Mengirim...' : 'Simpan Output'}</button>
          </div>
          {message && <p className="form-message" role="status">{message}</p>}
        </section>
      )}
      <section className="output-board">
        {columns.map((column) => {
          const items = visibleOutputs.filter((output) => output.status === column.key)
          return (
            <div className="output-column" key={column.key}>
              <div className="panel-title">
                <strong>{column.label}</strong>
                <span className="muted">{items.length}</span>
              </div>
              {items.length === 0 && <div className="empty-state">Belum ada output</div>}
              {items.map((output) => {
                const team = visibleTeams.find((item) => item.id === output.teamId)
                return (
                  <article className="output-card" key={output.id}>
                    <span>{output.type}</span>
                    <strong>{output.title}</strong>
                    <p>{team?.name} - {output.linkStatus}</p>
                    <small>{output.umkmFeedback}</small>
                    {/^https?:\/\//i.test(output.driveLink ?? '') && <a href={output.driveLink} target="_blank" rel="noreferrer">Buka output</a>}
                  </article>
                )
              })}
            </div>
          )
        })}
      </section>
    </div>
  )
}

type ApprovalRegistration = { id: string; email: string; name: string; requestedRole: string; institution: string; whatsapp?: string; note?: string; requestedAssignmentId?: string; suggestedAssignmentId?: string }
type ApprovalCampus = { id: string; name: string }
type ApprovalTeam = { id: string; name: string; campusId: string }
type ApprovalUmkm = { id: string; name: string }

function ApprovalCenter() {
  const [queue, setQueue] = useState<ApprovalRegistration[]>([])
  const [campuses, setCampuses] = useState<ApprovalCampus[]>([])
  const [teams, setTeams] = useState<ApprovalTeam[]>([])
  const [umkms, setUmkms] = useState<ApprovalUmkm[]>([])
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const token = readStoredSession()?.token
    if (!token) return
    let cancelled = false
    postAction('getApprovalQueue', { session_token: token }).then((response) => {
      if (cancelled) return
      setQueue((response.registrations as ApprovalRegistration[]) ?? [])
      setCampuses((response.campuses as ApprovalCampus[]) ?? [])
      setTeams((response.teams as ApprovalTeam[]) ?? [])
      setUmkms((response.umkms as ApprovalUmkm[]) ?? [])
      setMessage('')
    }).catch((error: unknown) => {
      if (!cancelled) setMessage(error instanceof Error ? error.message : 'Antrean belum dapat dimuat.')
    }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [revision])

  async function approve(registrationId: string, role: string, assignmentId: string) {
    const token = readStoredSession()?.token
    if (!token) throw new Error('Sesi login tidak tersedia.')
    await postAction('approveAccount', {
      session_token: token,
      registration_id: registrationId,
      role,
      campus_id: ['dosen', 'kampus_viewer'].includes(role) ? assignmentId : '',
      team_id: ['mahasiswa', 'ketua_tim'].includes(role) ? assignmentId : '',
      umkm_id: role === 'umkm' ? assignmentId : '',
    })
    setRevision((value) => value + 1)
  }

  return <section className="panel">
    <div className="panel-title"><h3>Persetujuan Akun</h3><span className="muted">{queue.length} menunggu review</span></div>
    <p className="muted">Role dan penugasan ditetapkan admin setelah memeriksa identitas pemohon. Pendaftaran tidak memberi akses otomatis.</p>
    {loading && <p role="status">Memuat antrean...</p>}
    {message && <p className="form-message" role="status">{message}</p>}
    {!loading && queue.length === 0 && !message && <div className="empty-state">Tidak ada pendaftaran yang menunggu.</div>}
    <div className="report-list">
      {queue.map((item) => <ApprovalRow key={item.id} item={item} campuses={campuses} teams={teams} umkms={umkms} onApprove={approve} />)}
    </div>
  </section>
}

function ApprovalRow({ item, campuses, teams, umkms, onApprove }: { item: ApprovalRegistration; campuses: ApprovalCampus[]; teams: ApprovalTeam[]; umkms: ApprovalUmkm[]; onApprove: (id: string, role: string, assignmentId: string) => Promise<void> }) {
  const supported = ['dosen', 'mahasiswa', 'ketua_tim', 'umkm', 'kampus_viewer'].includes(item.requestedRole)
  const [role, setRole] = useState(item.requestedRole === 'ketua_tim' ? 'mahasiswa' : item.requestedRole)
  const [assignmentId, setAssignmentId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const options = ['dosen', 'kampus_viewer'].includes(role) ? campuses : role === 'umkm' ? umkms : teams
  const assignmentName = (id?: string) => campuses.find((campus) => campus.id === id)?.name ?? teams.find((team) => team.id === id)?.name ?? umkms.find((umkm) => umkm.id === id)?.name ?? id

  async function submit() {
    if (!assignmentId || busy) return
    setBusy(true)
    setError('')
    try { await onApprove(item.id, role, assignmentId) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Persetujuan gagal.') }
    finally { setBusy(false) }
  }

  return <article className="approval-row">
    <div><strong>{item.name}</strong><p>{item.email}</p><p className="muted">Daftar sebagai {item.requestedRole} · {item.institution || 'Instansi belum diisi'}</p>{item.whatsapp && <p className="muted">WhatsApp: {item.whatsapp}</p>}{item.note && <p className="muted">Catatan: {item.note}</p>}{item.requestedAssignmentId && <p className="muted">Pilihan pendaftar: {assignmentName(item.requestedAssignmentId)}</p>}{item.suggestedAssignmentId && <p className="muted">Cocok roster: {assignmentName(item.suggestedAssignmentId)}</p>}</div>
    {supported ? <div className="approval-controls">
      <label>Role<select value={role} onChange={(event) => { setRole(event.target.value); setAssignmentId('') }} disabled={busy}>
        {['mahasiswa', 'ketua_tim'].includes(item.requestedRole) ? <><option value="mahasiswa">Mahasiswa</option><option value="ketua_tim">Ketua Tim</option></> : <option value={role}>{role === 'dosen' ? 'Dosen Pendamping' : role === 'kampus_viewer' ? 'Universitas' : 'UMKM'}</option>}
      </select></label>
      <label>{['dosen', 'kampus_viewer'].includes(role) ? 'Kampus' : role === 'umkm' ? 'UMKM' : 'Tim'}<select value={assignmentId} onChange={(event) => setAssignmentId(event.target.value)} disabled={busy}>
        <option value="">Pilih {['dosen', 'kampus_viewer'].includes(role) ? 'kampus' : role === 'umkm' ? 'UMKM' : 'tim'}</option>
        {options.map((option) => <option value={option.id} key={option.id}>{option.name}{'campusId' in option ? ` (${campuses.find((campus) => campus.id === option.campusId)?.name ?? ''})` : ''}</option>)}
      </select></label>
      <button className="monitoring-button primary" onClick={() => { void submit() }} disabled={!assignmentId || busy}>{busy ? 'Memproses...' : 'Setujui Akun'}</button>
    </div> : <p className="muted">Role ini perlu ditetapkan melalui proses admin khusus.</p>}
    {error && <p className="form-message" role="status">{error}</p>}
  </article>
}

function MentorCenter({ profile, mentors, teams: visibleTeams }: { profile: Profile; mentors: Mentor[]; teams: Team[] }) {
  if (profile.role !== 'admin' && profile.role !== 'dosen') {
    return <section className="panel"><div className="empty-state">Data pendamping hanya tersedia untuk Panitia dan Dosen.</div></section>
  }

  const activeMentors = mentors.filter((mentor) => mentor.status === 'aktif')

  return (
    <div className="content-grid">
      <section className="metric-grid">
        <Metric label="Total Pendamping" value={mentors.length} hint="Dosen dan panitia pendamping" />
        <Metric label="Pendamping Aktif" value={activeMentors.length} hint="Status aktif" />
        <Metric label="Tim Dalam Scope" value={visibleTeams.length} hint="Sesuai akses pengguna" />
      </section>
      <section className="panel">
        <div className="panel-title"><h3>Data Pendamping Program</h3><span className="muted">Sumber: akun aktif di AppUsers</span></div>
        <div className="list-grid">
          {mentors.map((mentor) => (
            <article key={mentor.id} className="list-item">
              <div><strong>{mentor.name}</strong><p className="muted">{mentor.email}</p></div>
              <div className="tag-row"><span className="role-pill">{mentor.role === 'dosen' ? 'Dosen Pendamping' : 'Panitia Pendamping'}</span><span className={mentor.status === 'aktif' ? 'status-pill approved' : 'status-pill pending'}>{mentor.status}</span></div>
              <p className="muted">{mentor.campus}</p><p>{mentor.specialization}</p><p className="muted">Tim binaan: {mentor.assignedTeams}</p>
            </article>
          ))}
          {mentors.length === 0 && <div className="empty-state">Belum ada pendamping aktif yang sesuai dengan akses Anda.</div>}
        </div>
      </section>
    </div>
  )
}

function ReportCenter({ profile, teams: visibleTeams }: { profile: Profile; teams: Team[] }) {
  if (profile.role !== 'admin' && profile.role !== 'dosen') {
    return (
      <section className="panel">
        <div className="empty-state">Export laporan hanya tersedia untuk Panitia dan Dosen.</div>
      </section>
    )
  }

  const rows = visibleTeams.map((team) => ({
    tim: team.name,
    julukan: team.nickname ?? '',
    kampus: team.campus,
    mahasiswa: team.members.join('; '),
    umkm: team.umkm,
    komoditi: team.umkmCategory,
    pemilik: team.umkmOwner,
    lokasi: team.umkmLocation,
    progress: team.progress,
    status: team.status,
    laporan: team.reports,
    output: team.outputs,
  }))

  return (
    <div className="content-grid">
      <section className="hero-strip">
        <div>
          <p className="eyebrow">Report Center</p>
          <h2>Pusat Laporan</h2>
          <p>CSV lokal sudah aktif untuk kebutuhan cepat. Export server-side bisa dibuat oleh Apps Script dan disimpan otomatis ke Google Drive.</p>
        </div>
        <button className="monitoring-button primary" onClick={() => downloadCsv('babel-youthpreneur-monitoring.csv', rows)}>
          <Download size={16} /> Download CSV
        </button>
      </section>
      <section className="panel">
        <div className="panel-title">
          <h3>Riwayat Export</h3>
          <span className="muted">Status job</span>
        </div>
        <div className="job-list">
          {['Excel Monitoring', 'PDF Executive Summary', 'Weekly Report Recap', 'Output Recap', 'Challenge Score Recap'].map((job, index) => (
            <article className="job-row" key={job}>
              <div>
                <strong>{job}</strong>
                <span>{visibleTeams.length} tim tercakup</span>
              </div>
              <span className={`status-pill ${index === 0 ? 'approved' : 'submitted'}`}>{index === 0 ? 'csv ready' : 'queued'}</span>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}

function Metric({ label, value, hint }: { label: string; value: string | number; hint: string }) {
  return (
    <article className="metric-card">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{hint}</small>
    </article>
  )
}

function TeamPhoto({ team }: { team: Team }) {
  const photo = getTeamPhoto(team.id)
  if (!photo) return <div className="avatar">{initials(team.name)}</div>
  return <img className="team-photo" src={photo} alt={`Foto tim ${team.nickname || team.name}`} loading="lazy" decoding="async" />
}

function TeamList({ teams: visibleTeams }: { teams: Team[] }) {
  if (visibleTeams.length === 0) return <div className="empty-state">Tidak ada tim yang cocok dengan pencarian.</div>

  return (
    <div className="team-list">
      {visibleTeams.map((team) => (
        <article className="team-card" key={team.id}>
          <div className="team-line">
            <TeamPhoto team={team} />
            <div>
              <strong>{team.name}</strong>
              {team.nickname && <span className="team-nickname">{team.nickname}</span>}
              <span>{team.campus}</span>
            </div>
          </div>
          <div>
            <span>UMKM Dampingan</span>
            <strong>{team.umkm}</strong>
            <span>{[team.umkmCategory, team.umkmOwner].filter(Boolean).join(' - ')}</span>
          </div>
          <div>
            <span>Progress</span>
            <div className="bar">
              <span style={{ width: `${team.progress}%` }} />
            </div>
          </div>
          <div>
            <span>Mahasiswa</span>
            <strong>{team.members.length} peserta</strong>
            <span>{team.members.join(', ')}</span>
          </div>
          <span className={`status-pill ${team.status}`}>{statusLabel(team.status)}</span>
        </article>
      ))}
    </div>
  )
}

function pageTitle(view: View) {
  const titles: Record<View, string> = {
    dashboard: 'Visual Monitoring',
    archive: 'Hasil & Sertifikat',
    learning: 'Course Pelatihan',
    weekly: 'Laporan Mingguan',
    outputs: 'Output UMKM',
    challenge: 'Penilaian Juri',
    pendamping: 'Data Pendamping',
    approvals: 'Persetujuan Akun',
    reports: 'Pusat Laporan',
  }
  return titles[view]
}

export default MonitoringPage
