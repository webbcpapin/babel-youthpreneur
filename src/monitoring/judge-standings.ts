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
