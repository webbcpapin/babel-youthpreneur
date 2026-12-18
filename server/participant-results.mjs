// Only server-authenticated profiles reach this function. No client-selected team ID.
const normalize = value => String(value ?? '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '')
const own = (obj, key) => obj && typeof key === 'string' && Object.hasOwn(obj, key) ? obj[key] : undefined
const categories = new Set(['digital', 'catalog_innovation'])

function safeCerts(certs) {
  return (Array.isArray(certs) ? certs : []).filter(c => typeof c.label === 'string' && /^[\w-]{15,100}$/.test(c.id)).map(c => ({
    label: c.label, url: 'https://drive.google.com/file/d/' + c.id + '/view'
  }))
}

function teamResult(team, certificates) {
  return {
    teamName: team.name,
    umkm: team.umkm,
    scores: (Array.isArray(team.scores) ? team.scores : [])
      .filter(s => categories.has(s.category) && Number.isFinite(s.total) && Number.isFinite(s.average))
      .map(s => ({ category: s.category, total: s.total, average: s.average })),
    certificates: safeCerts(certificates),
  }
}

export function selectParticipantData(profile, archive) {
  if (!profile || !archive?.teams) return null
  if (['mahasiswa', 'ketua_tim'].includes(profile.role)) {
    const team = own(archive.teams, profile.teamId)
    const roster = own(archive.students, profile.teamId)
    const certificates = own(roster, normalize(profile.name))
    return team && certificates && team.campus === profile.campusId ? teamResult(team, certificates) : null
  }
  if (profile.role === 'umkm' && profile.umkmId) {
    const teams = Object.values(archive.teams).filter(t => t.umkmId === profile.umkmId)
    return teams.length === 1 ? teamResult(teams[0], teams[0].certs) : null
  }
  if (profile.role === 'dosen') {
    const mentor = own(archive.mentors, profile.campusId)
    // Approved account names may include academic suffixes separated by commas.
    const name = normalize(String(profile.name ?? '').split(',')[0])
    if (!mentor || name !== mentor.name) return null
    return { scores: [], certificates: safeCerts(mentor.certs) }
  }
  return null
}

export async function readParticipantArchive(token, {
  fetcher = fetch,
  rawArchive = process.env.BYP_2026_PRIVATE_ARCHIVE,
} = {}) {
  if (typeof token !== 'string' || token.length < 16 || token.length > 512) return { status: 401, body: { ok: false, error: 'Sesi tidak valid. Silakan masuk kembali.' } }
  // This is the exact Google Apps Script deployment used by the existing monitoring login.
  const endpoint = 'https://script.google.com/macros/s/AKfycbw4Pjl5W_LECMB1lGQGfVAdh5TJMskGmdpygNm2hbvqDANFvT9pY8fMwWvvToHkwx8X/exec?action=getSession'
  let identity
  try {
    const response = await fetcher(endpoint, {
      method: 'POST', redirect: 'follow', headers: {'Content-Type': 'text/plain;charset=utf-8'},
      body: JSON.stringify({session_token: token}), signal: AbortSignal.timeout(12000),
    })
    if (!response.ok) throw new Error('Identity service unavailable')
    identity = await response.json()
  } catch {
    return { status: 503, body: { ok: false, error: 'Layanan verifikasi akun sedang tidak tersedia. Coba kembali.' } }
  }
  if (identity?.ok !== true || !identity.profile || identity.session?.token !== token || !(Date.parse(identity.session?.expiresAt) > Date.now())) {
    return { status: 401, body: { ok: false, error: 'Sesi tidak valid. Silakan masuk kembali.' } }
  }
  if (!['mahasiswa', 'ketua_tim', 'umkm', 'dosen'].includes(identity.profile.role)) {
    return { status: 403, body: { ok: false, error: 'Fitur ini hanya untuk peserta dan dosen pendamping.' } }
  }
  try {
    if (!rawArchive) throw new Error('Archive not configured')
    const archive = JSON.parse(rawArchive)
    const result = selectParticipantData(identity.profile, archive)
    if (!result) return { status: 404, body: { ok: false, error: 'Data sertifikat atau penugasan akun belum cocok dengan daftar peserta resmi. Hubungi panitia.' } }
    return { status: 200, body: { ok: true, asOf: archive.version, ...result } }
  } catch {
    return { status: 503, body: { ok: false, error: 'Arsip hasil belum tersedia. Hubungi panitia.' } }
  }
}
