/**
 * Pure scoring, accuracy, grade, timing bias, and time formatting helpers
 * for HUD and Result Screen stats. Zero DOM dependencies.
 */

export const GRADE_ORDER = ['D', 'C', 'B', 'A', 'S', 'S+']

export function gradeRank(grade) {
  return GRADE_ORDER.indexOf(grade)
}

export function getMultiplier(combo) {
  return 1 + Math.min(Math.max(0, combo), 20) * 0.05
}

export function calculateAccuracy(counts, emptyValue = 100) {
  const { perfect = 0, good = 0, ok = 0, bad = 0, miss = 0 } = counts || {}
  const total = perfect + good + ok + bad + miss
  if (total === 0) return emptyValue
  const weighted = perfect + good * 0.75 + ok * 0.5
  return Math.round((weighted / total) * 1000) / 10
}

export function calculateGrade(accuracy, counts, completed = true) {
  const { perfect = 0, good = 0, ok = 0, bad = 0, miss = 0 } = counts || {}
  const total = perfect + good + ok + bad + miss
  if (total === 0) return 'D'
  if (completed && good === 0 && ok === 0 && bad === 0 && miss === 0 && perfect > 0) {
    return 'S+'
  }
  if (accuracy >= 95) return 'S'
  if (accuracy >= 88) return 'A'
  if (accuracy >= 78) return 'B'
  if (accuracy >= 65) return 'C'
  return 'D'
}

export function getRunBadge(counts, completed = true) {
  const { perfect = 0, good = 0, ok = 0, bad = 0, miss = 0 } = counts || {}
  const total = perfect + good + ok + bad + miss
  if (!completed || total === 0 || miss > 0 || bad > 0) return null
  if (good === 0 && ok === 0) return 'ALL PERFECT'
  return 'FULL COMBO'
}

export function calculateAvgTimingMs(timingSumSec, hitCount) {
  if (!hitCount || hitCount <= 0) return null
  return Math.round((timingSumSec / hitCount) * 1000)
}

export function formatTimingBias(avgMs) {
  if (avgMs === null || avgMs === undefined) return '—'
  if (Math.abs(avgMs) <= 5) return 'ON BEAT'
  return avgMs > 0 ? `EARLY ${avgMs} ms` : `LATE ${Math.abs(avgMs)} ms`
}

export function formatTime(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return '00:00'
  }
  const total = Math.floor(seconds)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
