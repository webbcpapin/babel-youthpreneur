type Ballot = { id: string; teamId: string; category: string; score: number; criteria: number[] }
type StandingTeam = { id: string; name: string }

export function buildJudgeStandings(teams: StandingTeam[], ballots: Ballot[], category: string) {
  const totals = new Map(teams.map((team) => [team.id, { points: 0, count: 0 }]))
  const seen = new Set<string>()
  for (const ballot of ballots) {
    if (ballot.category !== category || !ballot.id || seen.has(ballot.id)
      || ballot.criteria?.length !== 4 || !Number.isFinite(ballot.score) || ballot.score < 1 || ballot.score > 100) continue
    const total = totals.get(ballot.teamId)
    if (!total) continue
    seen.add(ballot.id)
    total.points += Math.round(ballot.score * 100)
    total.count++
  }

  const rows = teams.map((team) => ({ ...team, ...totals.get(team.id)! }))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, 'id'))
  let rank = 0
  return rows.map((row, index) => {
    if (row.count && row.points !== rows[index - 1]?.points) rank = index + 1
    return { ...row, rank: row.count ? rank : null, score: row.points / 100 }
  })
}

export type RecapJudge = { email: string; name: string }
type RecapBallot = Ballot & { judgeEmail?: string }

// Only count identifiable active judges and valid rubrics. Duplicate ballots
// are flagged as conflicts rather than counted twice or silently resolved.
export function buildJudgeMatrix(teams: StandingTeam[], judges: RecapJudge[], ballots: RecapBallot[], category: string) {
  const uniqueJudges = Array.from(new Map(judges.filter(j => j.email).map(j => [j.email, j])).values())
  const byKey = new Map<string, RecapBallot[]>()
  const teamIds = new Set(teams.map(t => t.id))
  const emails = new Set(uniqueJudges.map(j => j.email))
  for (const ballot of ballots) {
    if (ballot.category !== category || !teamIds.has(ballot.teamId) || !ballot.judgeEmail || !emails.has(ballot.judgeEmail)) continue
    const weights = category === 'digital' ? [20,20,40,20] : category === 'catalog_innovation' ? [20,20,35,25] : []
    if (weights.length !== 4 || ballot.criteria?.length !== 4 || !ballot.criteria.every(v => Number.isInteger(v) && v >= 1 && v <= 100) || !Number.isFinite(ballot.score) || Math.abs(ballot.score - ballot.criteria.reduce((sum,v,i) => sum + v * weights[i],0)/100) > .005) continue
    const key = ballot.teamId + ':' + ballot.judgeEmail
    const list = byKey.get(key) ?? []
    list.push(ballot)
    byKey.set(key, list)
  }
  const rows = teams.map(team => {
    const cells = uniqueJudges.map(judge => {
      const entries = byKey.get(team.id + ':' + judge.email) ?? []
      return { email: judge.email, score: entries.length === 1 ? entries[0].score : null, conflict: entries.length > 1 }
    })
    const count = cells.filter(c => c.score !== null).length
    const points = cells.reduce((sum,c) => sum + (c.score === null ? 0 : Math.round(c.score * 100)),0)
    return {...team, cells, count, points, score: points/100, rank: null as number | null}
  }).sort((a,b) => b.points-a.points || a.name.localeCompare(b.name,'id'))
  const complete = uniqueJudges.length === 4 && judges.length === 4 && teams.length > 0 && rows.every(r => r.count === 4)
  if (complete) {
    let rank = 0
    rows.forEach((r,i) => { if (i === 0 || r.points !== rows[i-1].points) rank = i+1; r.rank = rank })
  }
  return { judges: uniqueJudges, rows, complete, saved: rows.reduce((sum,r) => sum+r.count,0), conflicts: rows.reduce((sum,r) => sum+r.cells.filter(c => c.conflict).length,0) }
}
