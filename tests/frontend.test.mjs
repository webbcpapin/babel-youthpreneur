import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import vm from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import * as React from 'react'
import * as jsxRuntime from 'react/jsx-runtime'
import { renderToStaticMarkup } from 'react-dom/server'

function loadTs(file, globals = {}, imports = {}) {
  const source = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText
  const context = vm.createContext({ exports: {}, console, Date, URL, AbortController, Event, CustomEvent, crypto: { randomUUID }, ...globals, require: (name) => {
    if (!(name in imports)) throw new Error(`Unexpected import: ${name}`)
    return imports[name]
  } })
  vm.runInContext(code, context)
  return context.exports
}

test('Course AI toolkit offers 15 distinct copy-ready prompts in four stages', () => {
  const schedule = loadTs('monitoring/monitoring-schedule.ts')
  const content = loadTs('monitoring/ai-toolkit-content.ts', {}, { './monitoring-schedule': schedule })
  const phases = content.aiToolkitPhases
  assert.deepEqual(Array.from(phases, (phase) => phase.prompts.length), [4, 5, 5, 1])
  assert.deepEqual(Array.from(phases.slice(0, 3), (phase) => phase.dates), Array.from(schedule.reportingPeriods, (period) => period.dates))
  const prompts = phases.flatMap((phase) => phase.prompts)
  assert.equal(new Set(prompts.map((prompt) => prompt.title)).size, 15)
  assert.ok(prompts.every((prompt) => prompt.outcome && prompt.body.length > 150))
  assert.match(prompts[0].body, /Nama tim: \[isi\]/)
  assert.match(prompts[13].body, /14 Desember 2026/)
  assert.doesNotMatch(prompts[13].body, /23\.59/)

  const Icon = () => null
  const toolkit = loadTs('monitoring/AiToolkit.tsx', {}, {
    react: React,
    'react/jsx-runtime': jsxRuntime,
    'lucide-react': { Check: Icon, ChevronDown: Icon, Clipboard: Icon, Sparkles: Icon },
    './ai-toolkit-content': content,
    './AiToolkit.css': {},
  })
  const markup = renderToStaticMarkup(React.createElement(toolkit.default))
  assert.match(markup, /AI Business Mentoring Toolkit/)
  assert.match(markup, /Panduan opsional/)
  assert.match(markup, /<footer class="ai-toolkit-credit">\u00a9 2026 @agung3956<\/footer>/)
  assert.equal((markup.match(/aria-label="Salin prompt /g) ?? []).length, 4)
  assert.match(markup, /Salin prompt 04: Action Plan/)
})

test('weekly reporting stays open throughout 14 December WIB', () => {
  const schedule = loadTs('monitoring/monitoring-schedule.ts')
  assert.equal(schedule.reportingPeriods[2].dates, '5–14 Desember 2026')
  assert.equal(schedule.finalDeadline, Date.parse('2026-12-15T00:00:00+07:00'))
})

function storedSession(value) {
  const values = new Map(value ? [['byp.session.v1', JSON.stringify(value)]] : [])
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, entry) => values.set(key, entry), removeItem: (key) => values.delete(key) }
}

test('jury standings order weighted totals by category, keep ties, and leave unscored teams unranked', () => {
  const { buildJudgeStandings } = loadTs('monitoring/judge-standings.ts')
  const teams = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }, { id: 'd', name: 'D' }]
  const ballot = (id, teamId, score, category = 'digital') => ({ id, teamId, score, category, criteria: [80, 80, 80, 80] })
  const ballots = [ballot('1', 'a', 87.4), ballot('2', 'a', 80.3), ballot('3', 'b', 84.5), ballot('4', 'b', 83.2), ballot('5', 'c', 95), ballot('6', 'd', 100, 'catalog_innovation')]
  const result = (category, entries = ballots) => Array.from(buildJudgeStandings(teams, entries, category), (r) => [r.id, r.rank, r.score, r.count])
  assert.deepEqual(result('digital', [...ballots, ballots[0], ballot('invalid', 'd', Infinity)]), [['a', 1, 167.7, 2], ['b', 1, 167.7, 2], ['c', 3, 95, 1], ['d', null, 0, 0]])
  assert.deepEqual(result('catalog_innovation')[0], ['d', 1, 100, 1])
  assert.deepEqual(result('digital', [ballot('1', 'a', 90), ...ballots.slice(1)])[0], ['a', 1, 170.3, 2])
})

test('the report opens on the current week at the WIB boundary', () => {
  const { currentReportingWeek } = loadTs('monitoring/monitoring-schedule.ts')
  const weekAt = (value) => currentReportingWeek(Date.parse(value))
  assert.equal(weekAt('2026-11-25T12:00:00+07:00'), 1)
  assert.equal(weekAt('2026-11-29T23:59:59+07:00'), 1)
  assert.equal(weekAt('2026-11-30T00:00:00+07:00'), 2)
  assert.equal(weekAt('2026-12-05T00:00:00+07:00'), 3)
})

test('browser session rejects malformed and expired values', () => {
  const auth = loadTs('auth/session-storage.ts', { sessionStorage: storedSession() })
  for (const value of [null, {}, { token: 't', expiresAt: 'nonsense' }, { token: 't', expiresAt: new Date(0).toISOString() }, { token: 42, expiresAt: '2099-01-01' }]) {
    assert.equal(auth.isValidSession(value), false)
  }
  assert.equal(auth.isValidSession({ token: 't', expiresAt: '2099-01-01' }), true)
})

test('browser session can save, restore and clear', () => {
  const auth = loadTs('auth/session-storage.ts', { sessionStorage: storedSession() })
  auth.storeSession({ token: 't', expiresAt: '2099-01-01' })
  assert.equal(auth.readStoredSession().token, 't')
  auth.clearStoredSession()
  assert.equal(auth.readStoredSession(), null)
})

function submissions(postAction, session = { token: 'session-token' }) {
  return loadTs('monitoring/submission.ts', {}, {
    '@/auth/session-storage': { readStoredSession: () => session },
    '@/services/monitoring-api': { postAction },
  })
}

test('unchanged retry keeps request id while edited content gets a new id', () => {
  const api = submissions(() => {})
  const first = api.prepareSubmission({ team_id: 't1', activity: 'A' }, null)
  assert.equal(api.prepareSubmission({ team_id: 't1', activity: 'A' }, first).id, first.id)
  assert.notEqual(api.prepareSubmission({ team_id: 't1', activity: 'B' }, first).id, first.id)
})

test('submission returns confirmed server id and sends session plus request id', async () => {
  let captured
  const api = submissions(async (action, payload) => { captured = { action, payload }; return { ok: true, row: { id: 'server-id', teamId: 't1' } } })
  assert.equal((await api.saveSubmission('submitWeeklyReport', { team_id: 't1' }, 'request-id')).id, 'server-id')
  assert.equal(captured.payload.session_token, 'session-token')
  assert.equal(captured.payload.request_id, 'request-id')
})

test('failed or incomplete saves do not return an invented success record', async () => {
  for (const result of [{ ok: true }, { ok: true, row: { id: '', team_id: 't1' } }, { ok: true, row: { id: 'x', team_id: 'other-team' } }]) {
    await assert.rejects(() => submissions(async () => result).saveSubmission('submitWeeklyReport', { team_id: 't1' }, 'r'))
  }
  await assert.rejects(() => submissions(async () => { throw new Error('Network down') }).saveSubmission('submitOutput', { team_id: 't1' }, 'r'), /Network down/)
})

test('submission without a valid session never calls backend', async () => {
  let calls = 0
  const api = submissions(async () => { calls++ }, null)
  await assert.rejects(() => api.saveSubmission('submitWeeklyReport', { team_id: 't1' }, 'r'), /Sesi login/)
  assert.equal(calls, 0)
})

function googleEnvironment() {
  let element
  const timers = new Map()
  const window = { setTimeout: (fn) => { const id = randomUUID(); timers.set(id, fn); return id }, clearTimeout: (id) => timers.delete(id) }
  const document = {
    getElementById: () => element ?? null,
    createElement: () => {
      const listeners = new Map()
      return { isConnected: false, addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: (name) => listeners.delete(name), fire: (name) => listeners.get(name)?.(), remove: () => { element = undefined } }
    },
    head: { appendChild: (node) => { element = node; node.isConnected = true } },
  }
  return { window, document, timers, element: () => element }
}

test('Google script loading is shared across concurrent renders', async () => {
  const env = googleEnvironment()
  const loader = loadTs('auth/google-identity.ts', env)
  const first = loader.loadGoogleIdentity()
  assert.equal(loader.loadGoogleIdentity(), first)
  env.window.google = { accounts: { id: {} } }
  env.element().fire('load')
  await first
  assert.equal(env.timers.size, 0)
})

test('Google script failure and timeout can be retried', async () => {
  for (const trigger of ['error', 'timeout']) {
    const env = googleEnvironment()
    const loader = loadTs('auth/google-identity.ts', env)
    const failed = loader.loadGoogleIdentity()
    if (trigger === 'error') env.element().fire('error')
    else [...env.timers.values()][0]()
    await assert.rejects(() => failed)
    const retry = loader.loadGoogleIdentity()
    env.window.google = { accounts: { id: {} } }
    env.element().fire('load')
    await retry
  }
})

test('API expires session on server rejection and bounds request time', async () => {
  const events = []
  let timeout
  const window = { dispatchEvent: (event) => events.push({ type: event.type, token: event.detail }), setTimeout: (fn) => { timeout = fn; return 1 }, clearTimeout: () => {} }
  let fetchImpl = async () => new Response(JSON.stringify({ ok: false, code: 'SESSION_EXPIRED', error: 'Expired' }), { headers: { 'content-type': 'application/json' } })
  const api = loadTs('services/monitoring-api.ts', { window, fetch: (...args) => fetchImpl(...args) }, {
    '@/lib/monitoring-config': { getAppsScriptUrl: () => 'https://example.test/api', hasGoogleBackend: () => true },
  })
  await assert.rejects(() => api.postAction('getData', { session_token: 'old-session' }), { code: 'SESSION_EXPIRED' })
  assert.deepEqual(events, [{ type: 'byp:session-invalid', token: 'old-session' }])
  fetchImpl = async (_url, options) => new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(new Error('aborted'))))
  const request = api.postAction('getData')
  timeout()
  await assert.rejects(() => request, { code: 'TIMEOUT' })
})

test('six registration profiles use the intended roles and institution fields', () => {
  const { REGISTRATION_PROFILES: profiles } = loadTs('auth/registration-profiles.ts')
  assert.deepEqual(Object.keys(profiles), ['mahasiswa', 'dosen', 'umkm', 'universitas', 'juri', 'kemenkeu'])
  assert.equal(profiles.dosen.role, 'dosen')
  assert.equal(profiles.universitas.role, 'kampus_viewer')
  assert.equal(profiles.juri.role, 'juri')
  assert.equal(profiles.kemenkeu.role, 'pimpinan_viewer')
  assert.match(profiles.universitas.institutionLabel, /universitas/)
  assert.match(profiles.kemenkeu.institutionLabel, /Unit kerja/)
})

const registrationImports = {
  react: React,
  'react/jsx-runtime': jsxRuntime,
  'react-router': { Link: ({ to, children, ...props }) => React.createElement('a', { ...props, href: to }, children) },
  'lucide-react': { ShieldCheck: () => null },
  '@/services/monitoring-api': { postAction: () => { throw new Error('Rendering must not submit a registration') }, getPublicAction: () => { throw new Error('Static rendering must not fetch assignment options') } },
  '@/monitoring/MonitoringPage.css': {},
}

test('each registration form renders role-specific content with required consent and login return', () => {
  const { REGISTRATION_PROFILES: profiles } = loadTs('auth/registration-profiles.ts')
  const Form = loadTs('auth/RegistrationForm.tsx', {}, registrationImports).default
  for (const profile of Object.values(profiles)) {
    const markup = renderToStaticMarkup(React.createElement(Form, { profile }))
    assert.ok(markup.includes(profile.title))
    assert.ok(markup.includes(profile.institutionLabel))
    assert.ok(markup.includes(profile.accessNote))
    assert.match(markup, /type="checkbox"[^>]*required=""|required=""[^>]*type="checkbox"/)
    assert.match(markup, /href="\/login"/)
    assert.ok(markup.includes(`Daftar ${profile.label}`))
    if (['mahasiswa', 'dosen', 'umkm', 'kampus_viewer'].includes(profile.role)) assert.match(markup, /Pilih (tim|UMKM|kampus)/)
  }
})

test('login offers all six registration routes without needing an authenticated session', () => {
  const profiles = loadTs('auth/registration-profiles.ts')
  const Login = loadTs('auth/LoginPage.tsx', {}, {
    ...registrationImports,
    'react-router': { ...registrationImports['react-router'], Navigate: () => null, useLocation: () => ({}), useNavigate: () => () => {} },
    '@/auth/useAuth': { useAuth: () => ({ profile: null, loginWithGoogleCredential: async () => {} }) },
    '@/auth/google-identity': { loadGoogleIdentity: async () => {} },
    '@/auth/registration-profiles': profiles,
    '@/lib/monitoring-config': { getGoogleOAuthClientId: () => '', hasGoogleBackend: () => false },
  }).default
  const markup = renderToStaticMarkup(React.createElement(Login))
  for (const [path, profile] of Object.entries(profiles.REGISTRATION_PROFILES)) {
    assert.ok(markup.includes(`href="/register/${path}"`))
    assert.ok(markup.includes(`Daftar ${profile.label}`))
  }
})

test('official jury matrix gates rank until four active judges complete all teams and flags duplicates', () => {
  const { buildJudgeMatrix } = loadTs('monitoring/judge-standings.ts')
  const judges = [1,2,3,4].map(i => ({email: 'j'+i, name: 'J'+i}))
  const teams = [{id:'a',name:'A'},{id:'b',name:'B'}]
  const ballots = teams.flatMap(t => judges.map(j => ({id:t.id+j.email,teamId:t.id,category:'digital',judgeEmail:j.email,score:t.id==='a'?90:80,criteria:Array(4).fill(t.id==='a'?90:80)})))
  assert.equal(buildJudgeMatrix(teams,judges,ballots.slice(1),'digital').complete,false)
  const result=buildJudgeMatrix(teams,judges,ballots,'digital')
  assert.equal(result.complete,true)
  assert.equal(result.saved,8)
  assert.equal(result.rows[0].rank,1)
  assert.equal(result.rows[0].score,360)
  const duplicate=buildJudgeMatrix(teams,judges,[...ballots, {...ballots[0],id:'duplicate'}],'digital')
  assert.equal(duplicate.conflicts,1)
  assert.equal(duplicate.complete,false)
  assert.equal(duplicate.saved,7)
})
