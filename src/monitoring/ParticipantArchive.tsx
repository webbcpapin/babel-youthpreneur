import { useEffect, useState } from 'react'
import { useAuth } from '@/auth/useAuth'
import './ParticipantArchive.css'

type Result = {
  asOf: string
  teamName?: string
  umkm?: string
  scores: Array<{ category: 'digital' | 'catalog_innovation'; total: number; average: number }>
  certificates: Array<{ label: string; url: string }>
}

const labels = { digital: 'Digital Marketing Strategy', catalog_innovation: 'Best Catalog Product & Innovative Business Idea' }
const format = (n: number) => n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default function ParticipantArchive() {
  const { session, profile } = useAuth()
  const token = session?.token
  const [data, setData] = useState<Result | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!token || window.location.hostname !== 'babelyouthpreneur.id') return
    let cancelled = false
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 20000)
    setLoading(true); setData(null); setError('')
    fetch('/api/participant-results', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({session_token: token}),
      cache: 'no-store', signal: controller.signal,
    }).then(async response => {
      const payload = await response.json()
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Arsip tidak tersedia.')
      if (!cancelled) setData(payload as Result)
    }).catch(e => {
      if (!cancelled) setError(e instanceof Error && e.name !== 'AbortError' ? e.message : 'Koneksi terputus. Silakan coba lagi.')
    }).finally(() => { window.clearTimeout(timer); if (!cancelled) setLoading(false) })
    return () => { cancelled = true; window.clearTimeout(timer); controller.abort() }
  }, [token, attempt])
  // Canonical domain hosts the authenticated API. GitHub Pages and preview
  // deployments should redirect users to it instead of making a cross-origin request.
  if (window.location.hostname !== 'babelyouthpreneur.id') return <section className="panel byp-private"><h2>Arsip peserta BYP 2026</h2><p>Buka website resmi untuk melihat nilai dan sertifikat dengan aman.</p><a className="monitoring-button primary" href="https://babelyouthpreneur.id/#/monitoring">Buka website resmi</a></section>
  return <section className="panel byp-private">
    <div className="byp-private-intro"><h2>Hasil & Sertifikat BYP 2026</h2><p>Final Showcase 17 Desember 2026. Terima kasih atas partisipasi dan kolaborasi Anda.</p></div>
    {loading && <p role="status">Memuat arsip dari akun Anda…</p>}
    {error && <div role="alert"><p>{error}</p><button className="monitoring-button" onClick={() => setAttempt(x=>x+1)}>Coba lagi</button></div>}
    {data && <>
      {data.teamName && <><h3>{data.teamName} · {data.umkm}</h3><p>Nilai akhir dari empat dewan juri untuk bahan pembelajaran tim Anda.</p><div className="byp-private-grid">{data.scores.map(score => <article className="byp-private-score" key={score.category}><h4>{labels[score.category]}</h4><div><span>Total skor <strong>{format(score.total)}</strong><small>maks. 400</small></span><span>Rata-rata <strong>{format(score.average)}</strong><small>maks. 100</small></span></div></article>)}</div></>}
      <h3>Sertifikat Anda</h3><p>Mohon segera simpan dan pergunakan sertifikat sebagaimana mestinya.</p>
      {data.certificates.length ? <div className="byp-cert-list">{data.certificates.map(c => <a key={c.url} href={c.url} target="_blank" rel="noreferrer"><strong>{c.label}</strong><span>Buka sertifikat ↗</span></a>)}</div> : <p>Belum ada sertifikat yang cocok dengan akun {profile?.name}.</p>}
    </>}
    <a href="#/hasil-2026" className="byp-private-news">Lihat pengumuman juara dan dokumentasi publik →</a>
  </section>
}
