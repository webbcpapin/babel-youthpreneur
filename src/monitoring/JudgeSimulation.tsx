import { useEffect, useState } from 'react'
import JudgeScoring, { judgeChallenges, type Score } from './JudgeScoring'
import { buildJudgeStandings } from './judge-standings'

const KEY = 'byp2026-judge-simulation-v2'
const judges = ['uji-juri-01', 'uji-juri-02', 'uji-juri-03', 'uji-juri-04']
const teams = Array.from({ length: 10 }, (_, i) => ({ id: 'sim-team-' + (i + 1), name: 'Tim Simulasi ' + String(i + 1).padStart(2, '0'), campus: 'Data uji' }))
type Ballot = Score & { judge: string }
function readBallots(): Ballot[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(data) ? data.filter((b: Ballot) => b && judges.includes(b.judge) && teams.some(t => t.id === b.teamId) && judgeChallenges.some(c => c.id === b.category) && Array.isArray(b.criteria) && b.criteria.length === 4 && b.criteria.every(n => Number.isInteger(n) && n >= 1 && n <= 100) && Number.isFinite(b.score)) : []
  } catch { return [] }
}

export default function JudgeSimulation() {
  const [judge, setJudge] = useState(judges[0])
  const [ballots, setBallots] = useState(readBallots)
  const [category, setCategory] = useState(judgeChallenges[0].id)
  useEffect(() => {
    function sync(event: StorageEvent) { if (event.key === KEY) setBallots(readBallots()) }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  const standings = buildJudgeStandings(teams, ballots, category)
  function save(score: Score) {
    const next = [...readBallots().filter(b => !(b.judge === judge && b.teamId === score.teamId && b.category === score.category)), { ...score, judge }]
    localStorage.setItem(KEY, JSON.stringify(next))
    setBallots(next)
  }
  return <main className="monitoring-page" style={{ maxWidth: 1120, margin: '0 auto', padding: '24px 16px 48px' }}>
    <section className="panel" style={{ padding: 24, marginBottom: 20 }}>
      <p className="eyebrow">Babel Youthpreneur 2026 · Mode simulasi</p>
      <h1>Uji Penilaian Juri</h1>
      <p>Empat profil dummy, sepuluh tim fiktif. Nilai hanya tersimpan di browser ini, bukan di database resmi. Tidak memerlukan login Google.</p>
      <label>Pilih profil simulasi<select value={judge} onChange={e => setJudge(e.target.value)}>
        {judges.map((id, i) => <option key={id} value={id}>Juri Dummy {i + 1}</option>)}
        <option value="recap">Rekap Panitia (Simulasi)</option>
      </select></label>
      <p>{ballots.length} / {judges.length * teams.length * judgeChallenges.length} lembar simulasi tersimpan</p>
      <button type="button" className="monitoring-button" onClick={() => { if (window.confirm('Hapus semua nilai simulasi di browser ini?')) { localStorage.removeItem(KEY); setBallots([]) } }}>Reset nilai simulasi</button>
      <a className="monitoring-button" href="#/monitoring">Kembali ke penilaian resmi</a>
    </section>
    {judge === 'recap' ? <section className="panel judge-scoring judge-recap" style={{ padding: 24 }}>
      <h2>Rekap simulasi</h2>
      <div className="judge-choices">{judgeChallenges.map(c => <button key={c.id} type="button" className={'monitoring-button' + (category === c.id ? ' primary' : '')} onClick={() => setCategory(c.id)}>{c.label}</button>)}</div>
      <div className="judge-recap-table"><table><thead><tr><th>Peringkat</th><th>Tim</th><th>Total skor</th><th>Juri menilai</th></tr></thead><tbody>
        {standings.map(r => <tr key={r.id}><td>{r.rank ?? '–'}</td><th>{r.name}</th><td>{r.count ? r.score.toLocaleString('id-ID') : '–'}</td><td>{r.count}/4</td></tr>)}
      </tbody></table></div>
      <p className="muted">Gunakan empat profil untuk menguji rekap. Hasil ini bukan nilai resmi.</p>
    </section> : <JudgeScoring key={judge} role="juri" teams={teams} scores={ballots.filter(b => b.judge === judge)} outputs={[]} onSave={save} simulationId={judge} />}
  </main>
}
