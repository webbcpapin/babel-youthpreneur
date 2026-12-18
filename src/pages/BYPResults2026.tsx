import { Link } from 'react-router'
import { getTeamPhoto } from '../lib/team-photos'
import Navigation from '../sections/Navigation'
import Footer from '../sections/Footer'
import './Home2026.css'
import './BYPResults2026.css'

export const livestreamUrl = 'https://www.youtube.com/live/B0XYnsca-4Q?si=lKzy66ilXXINpRes'
const officialDecision = 'https://drive.google.com/file/d/1OKXYhEG66Sk7QgAE5PH_VfYlNtde_JpN/view'
const teams = {
  sandau: { id: 'byp26-ubb-2', name: 'The Sandau', umkm: 'SBA Cual Bangka', campus: 'Universitas Bangka Belitung', members: ['Muhammad Dafit', 'Meliya', 'Iren Ajeng'] },
  green: { id: 'byp26-pertiba-1', name: 'Go Green', umkm: 'D’Bhori', campus: 'Universitas Pertiba', members: ['Fitrianty Anggriana', 'Regina Awaliyah', 'Mira Apriani'] },
  wastra: { id: 'byp26-ubb-1', name: 'Wastra Serumpun', umkm: 'Asti Rajutan dan Batik', campus: 'Universitas Bangka Belitung', members: ['Ninda', 'Moresha Jatman', 'Evelyn Gracia'] },
}
const categories = [
  { title: 'Best Digital Marketing Strategy', teams: [teams.sandau, teams.green, teams.wastra] },
  { title: 'Best Catalog Product & Innovative Business Idea', teams: [teams.sandau, teams.wastra, teams.green] },
]

const coverage = [
  { media: 'RRI Sungailiat', phase: 'Grand Final • 17 Desember 2026', title: 'Kemenkeu Satu Dorong UMKM Naik Kelas lewat Babel Youthpreneur', url: 'https://rri.co.id/sungailiat/ekonomi/umkm/2987587/kemenkeu-satu-dorong-umkm-naik-kelas-lewat-babel-youthpreneur' },
  { media: 'RRI Sungailiat', phase: 'Grand Final • 17 Desember 2026', title: 'Eva: Ini Kali Kedua Ikut Youthpreneur, Belum Menang', url: 'https://rri.co.id/sungailiat/ekonomi/umkm/2987634/eva-ini-kali-kedua-ikut-youthpreneur-belum-menang' },
  { media: 'RRI Sungailiat', phase: 'Kolaborasi media • 2 Desember 2026', title: 'RRI Sungailiat dan Kemenkeu Bahas Kolaborasi Babel Youthpreneur 2026', url: 'https://rri.co.id/sungailiat/berita-lain/2948717/rri-sungailiat-dan-kemenkeu-bahas-kolaborasi-babel-youthpreneur-2026' },
  { media: 'RRI Sungailiat', phase: 'Pembukaan • 19 November 2026', title: 'Kemenkeu Satu Babel Gelar Youthpreneur', url: 'https://rri.co.id/sungailiat/ekonomi/bisnis/2909239/kemenkeu-satu-babel-gelar-youthpreneur' },
  { media: 'Inilah.com', phase: 'Pembukaan • November 2026', title: 'Bea Cukai Dampingi UMKM Jabar dan Bangka Belitung agar Siap Tembus Pasar Ekspor', url: 'https://www.inilah.com/bea-cukai-dampingi-umkm-jabar-dan-bangka-belitung-agar-siap-tembus-pasar-ekspor' },
  { media: 'Suara Pemerintah', phase: 'Pembukaan • November 2026', title: 'Sinergi Bea Cukai dan Kemenkeu Perkuat Daya Saing UMKM di Bandung hingga Bangka Belitung', url: 'https://suarapemerintah.id/2026/11/sinergi-bea-cukai-dan-kemenkeu-perkuat-daya-saing-umkm-di-bandung-hingga-bangka-belitung/' },
  { media: 'Radar News', phase: 'Pembukaan • November 2026', title: 'Bea Cukai Dorong UMKM Jabar dan Bangka Naik Kelas Menuju Pasar Ekspor', url: 'https://radar-news.com/bea-cukai-dorong-umkm-jabar-dan-bangka-naik-kelas-menuju-pasar-ekspor-XdT2WZ3Kuw' },
]

export function Results2026Preview() {
  return <section className="home26-section byp-results-preview" id="hasil-2026"><div className="home26-inner byp-preview-grid">
    <img src="/images/byp-2026-grand-final.webp" alt="Backdrop Grand Final Babel Youthpreneur 2026" loading="lazy" />
    <div><p className="home26-kicker">Grand Final • 17 Desember 2026</p><h2>Selamat kepada para pemenang!</h2><p>Sepuluh tim telah menuntaskan Final Showcase. The Sandau bersama SBA Cual Bangka meraih juara pertama di kedua kategori.</p>
      <div className="home26-actions"><Link to="/hasil-2026">Lihat hasil & dokumentasi</Link><Link to="/monitoring">Nilai & sertifikat saya</Link></div>
    </div>
  </div></section>
}

export default function BYPResults2026() {
  return <div className="home26 byp-results"><Navigation/><main>
    <section className="byp-results-hero"><div className="home26-inner">
      <img src="/images/byp-2026-grand-final.webp" alt="Grand Final Babel Youthpreneur 2026" />
      <p className="home26-kicker">Final Showcase • 17 Desember 2026</p>
      <h1>Hasil Akhir Babel Youthpreneur 2026</h1>
      <p>Kolaborasi 10 UMKM, 10 tim, 30 mahasiswa, dan 5 perguruan tinggi. Apresiasi kepada seluruh peserta dan mitra yang telah menyelesaikan program pendampingan.</p>
      <div className="home26-actions"><a href="#/monitoring">Akses nilai & sertifikat pribadi</a><a href={livestreamUrl} target="_blank" rel="noreferrer">Tonton rekaman Grand Final</a></div>
    </div></section>
    <section className="home26-section"><div className="home26-inner">
      <p className="home26-kicker">Pengumuman resmi</p><h2>Pemenang kedua kategori</h2><p>Penetapan berdasarkan KEP-13/PWK.9/2026 tanggal 17 Desember 2026. Skor individual tim tersedia melalui akun Monitoring System.</p>
      {categories.map((category, i) => <section className="byp-category" key={category.title}><h3>Challenge {i+1}: {category.title}</h3><div className="byp-podium">{category.teams.map((team, idx) => <article className={'byp-rank byp-rank-'+(idx+1)} key={team.id}>
        <div className="byp-rank-label">Juara {['I','II','III'][idx]}</div>
        <img src={getTeamPhoto(team.id)} alt={'Tim '+team.name} loading="lazy" />
        <h4>{team.name}</h4><p className="byp-umkm">{team.umkm}</p><p>{team.campus}</p><ul>{team.members.map(member => <li key={member}>{member}</li>)}</ul>
      </article>)}</div></section>)}
      <a className="home26-textlink" href={officialDecision} target="_blank" rel="noreferrer">Keputusan resmi daftar pemenang</a>
    </div></section>
    <section className="home26-section home26-soft"><div className="home26-inner"><p className="home26-kicker">Cerita program</p><h2>Dari pembelajaran ke implementasi UMKM</h2>
      <p>Sejak pelatihan 18 November hingga Final Showcase 17 Desember 2026 di Aula Kanwil DJPb Bangka Belitung, mahasiswa mendampingi UMKM dalam strategi pemasaran digital, katalog produk, serta inovasi usaha. Program ini merupakan kolaborasi Kemenkeu Satu Babel, perguruan tinggi, pelaku usaha, dan mitra media.</p>
      <p>Empat dewan juri, Isnawaty Hadi (Ishadi Cual), Yang Finalia (Tanahwari), Maria Lucky Ariana (Kanwil DJPb Babel), dan Merlian Dea Gisela (RRI Sungailiat), menilai karya pada dua kategori. Pendampingan diarahkan untuk berlanjut melalui penerapan karya mahasiswa oleh UMKM.</p>
      <div className="byp-material"><h3>Berbagi pengalaman bersama Ishadi Cual</h3><p>Isnawaty Hadi membagikan perjalanan usaha Ishadi Cual sejak tahun 2000, pelestarian tenun cual, inovasi produk, pemasaran digital, dan kolaborasi dengan generasi muda.</p></div>
    </div></section>
    <section className="home26-section"><div className="home26-inner"><p className="home26-kicker">Dokumentasi 2026</p><h2>Tonton kembali Grand Final</h2>
      <div className="byp-video"><iframe loading="lazy" title="Rekaman Grand Final Babel Youthpreneur 2026" src="https://www.youtube-nocookie.com/embed/B0XYnsca-4Q" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen /></div>
      <a className="home26-textlink" href={livestreamUrl} target="_blank" rel="noreferrer">Buka video di YouTube</a>
      <div className="byp-jingle"><h3>Jingle Babel Youthpreneur 2026</h3><audio controls preload="none" src="/media/byp-2026-jingle.mp3">Browser Anda tidak mendukung pemutar audio.</audio></div>
      <div className="home26-actions"><Link to="/dokumentasi">Galeri dokumentasi</Link></div>
    </div></section>
    <section className="home26-section home26-soft" id="liputan-2026"><div className="home26-inner"><p className="home26-kicker">Jejak publikasi</p><h2>Liputan media</h2>
      <div className="byp-coverage">{coverage.map(item => <a key={item.url} href={item.url} target="_blank" rel="noreferrer"><span>{item.media}</span><small>{item.phase}</small><strong>{item.title}</strong><span className="byp-read">Baca berita ↗</span></a>)}</div>
    </div></section>
    <section className="home26-section home26-dark"><div className="home26-inner"><h2>Sertifikat & hasil penilaian peserta</h2><p>Sertifikat keikutsertaan dan penghargaan tersedia di akun masing-masing. Mahasiswa dan UMKM dapat melihat total skor serta rata-rata nilai kedua challenge untuk timnya sendiri.</p><div className="home26-actions"><Link to="/monitoring">Masuk ke Monitoring System</Link></div></div></section>
  </main><Footer/></div>
}
