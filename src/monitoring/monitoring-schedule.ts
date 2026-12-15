export const activationDate = '25 November 2026'
export const finalDeadlineDay = '14 Desember'
export const finalDeadlineLabel = `${finalDeadlineDay} 2026`
// Keep the confirmed date open in WIB until the committee confirms a specific hour.
export const finalDeadline = Date.parse('2026-12-15T00:00:00+07:00')
export const revisionDeadline = Date.parse('2026-12-15T12:00:00+07:00')

// A revision is available only for a report that was submitted before the initial cutoff.
export function canSubmitReport(week: number, submittedAt?: string, now = Date.now()) {
  if (now < finalDeadline) return true
  const previous = Date.parse(submittedAt || '')
  return week === 3 && now < revisionDeadline && Number.isFinite(previous) && previous < finalDeadline
}

export const reportingPeriods = [
  { week: 1, dates: '26–29 November 2026', starts: '2026-11-26' },
  { week: 2, dates: '30 November–4 Desember 2026', starts: '2026-11-30' },
  { week: 3, dates: `5–${finalDeadlineLabel}`, starts: '2026-12-05' },
] as const

export function reportIsOpen(week: number, now = Date.now()) {
  const period = reportingPeriods.find((item) => item.week === week)
  return !!period && now >= Date.parse(`${period.starts}T00:00:00+07:00`)
}

export function currentReportingWeek(now = Date.now()) {
  return reportingPeriods.reduce<number>(
    (week, period) => reportIsOpen(period.week, now) ? period.week : week,
    1,
  )
}

export function jakartaDate(value = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(value)
}

export function jakartaTimestamp(value: string) {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta',
  }).format(new Date(value))
}
