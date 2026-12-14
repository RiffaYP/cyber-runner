/**
 * Deterministic Option B-2 (Structured Arcade) drum-to-lane mapper.
 *
 * Maps detected drum hits onto the 4 lanes so finger patterns stay balanced,
 * musical, and consistent across runs:
 *  - kick  -> left side (lanes 0, 1)
 *  - snare -> right side (lanes 2, 3)
 *  - hat   -> flowing across lanes 1..3
 *  - crash -> outer accent block (or Kick + Crash 2-note chord when allowChords is true)
 */
export function createLaneMapper() {
  let lastLane = -1
  let lastKickLane = 1
  let lastSnareLane = 3
  let lastCrashLane = 0
  let hatDir = 1
  let fallbackStep = 0

  const FALLBACK_PATTERN = [0, 1, 2, 3, 2, 1]

  return {
    reset() {
      lastLane = -1
      lastKickLane = 1
      lastSnareLane = 3
      lastCrashLane = 0
      hatDir = 1
      fallbackStep = 0
    },

    pick(noteMeta, { allowChords = false } = {}) {
      const type = noteMeta?.type

      if (type === 'crash') {
        if (allowChords) {
          lastLane = 3
          lastKickLane = 0
          lastCrashLane = 3
          return [
            { lane: 0, type: 'kick', isAccent: false },
            { lane: 3, type: 'crash', isAccent: true },
          ]
        }

        const lane = lastCrashLane === 3 && lastLane === 3 ? 0 : 3
        lastCrashLane = lane
        lastLane = lane
        return [{ lane, type: 'crash', isAccent: true }]
      }

      if (type === 'kick') {
        let lane
        if (lastLane === 0) lane = 1
        else if (lastLane === 1) lane = 0
        else lane = lastKickLane === 0 ? 1 : 0

        lastKickLane = lane
        lastLane = lane
        return [{ lane, type: 'kick', isAccent: false }]
      }

      if (type === 'snare') {
        let lane
        if (lastLane === 2) lane = 3
        else if (lastLane === 3) lane = 2
        else lane = lastSnareLane === 2 ? 3 : 2

        lastSnareLane = lane
        lastLane = lane
        return [{ lane, type: 'snare', isAccent: false }]
      }

      if (type === 'hat') {
        const base = lastLane >= 1 && lastLane <= 3 ? lastLane : 1
        let next = base + hatDir
        if (next > 3 || next < 1) {
          hatDir = -hatDir
          next = base + hatDir
        }
        let lane = Math.max(1, Math.min(3, next))
        if (lane === lastLane) lane = 2

        lastLane = lane
        return [{ lane, type: 'hat', isAccent: false }]
      }

      const lane = FALLBACK_PATTERN[fallbackStep % FALLBACK_PATTERN.length]
      fallbackStep += 1
      lastLane = lane
      return [{ lane, type: 'beat', isAccent: false }]
    },
  }
}
