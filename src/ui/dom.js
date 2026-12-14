import { CONFIG } from '../config.js'

export const ui = {
  score: document.getElementById('score'),
  accuracy: document.getElementById('accuracy'),
  misses: document.getElementById('misses'),
  combo: document.getElementById('combo'),
  multiplier: document.getElementById('multiplier'),
  beat: document.getElementById('beat'),
  songProgress: document.getElementById('song-progress'),
  songProgressFill: document.getElementById('song-progress-fill'),
  hudSong: document.getElementById('hud-song'),
  hudTime: document.getElementById('hud-time'),
  hud: document.getElementById('hud'),
  laneKeys: document.getElementById('lane-keys'),
  startScreen: document.getElementById('start-screen'),
  startButton: document.getElementById('start-btn'),
  difficultyButtons: Array.from(document.querySelectorAll('[data-difficulty]')),

  // Modifiers & Settings
  speedButtons: Array.from(document.querySelectorAll('[data-speed]')),
  noFailButton: document.getElementById('mod-nofail'),
  mirrorButton: document.getElementById('mod-mirror'),
  offsetSlider: document.getElementById('offset-slider'),
  offsetReset: document.getElementById('offset-reset'),

  // Analysis progress
  analysis: document.getElementById('analysis'),
  analysisLabel: document.getElementById('analysis-label'),
  analysisBar: document.getElementById('analysis-bar'),
  analysisCancel: document.getElementById('analysis-cancel'),

  songSelect: document.getElementById('song-select'),
  songInfo: document.getElementById('song-info'),
  songStatus: document.getElementById('song-status'),
  songUpload: document.getElementById('song-upload'),
  songRemoveButton: document.getElementById('song-remove-btn'),
  retryButton: document.getElementById('song-retry'),
  previewButton: document.getElementById('preview-btn'),
  gameOver: document.getElementById('game-over'),
  overTitle: document.getElementById('over-title'),
  overReason: document.getElementById('over-reason'),
  finalGrade: document.getElementById('final-grade'),
  finalBadge: document.getElementById('final-badge'),
  finalScore: document.getElementById('final-score'),
  finalAccuracy: document.getElementById('final-accuracy'),
  finalHits: document.getElementById('final-hits'),
  finalCombo: document.getElementById('final-combo'),
  bdPerfect: document.getElementById('bd-perfect'),
  bdGood: document.getElementById('bd-good'),
  bdOk: document.getElementById('bd-ok'),
  bdBad: document.getElementById('bd-bad'),
  bdMiss: document.getElementById('bd-miss'),
  finalTiming: document.getElementById('final-timing'),
  bestScore: document.getElementById('best-score'),
  bestCombo: document.getElementById('best-combo'),
  bestScoreLabel: document.getElementById('best-score-label'),
  bestComboLabel: document.getElementById('best-combo-label'),
  noFailNote: document.getElementById('no-fail-note'),
  restartButton: document.getElementById('restart-btn'),
  overMenuButton: document.getElementById('over-menu-btn'),

  judgement: document.getElementById('judgement'),
  judgementText: document.getElementById('judgement-text'),
  judgementDetail: document.getElementById('judgement-detail'),
  countdown: document.getElementById('countdown'),
  countdownText: document.getElementById('countdown-text'),
  pauseButton: document.getElementById('pause-btn'),
  pauseScreen: document.getElementById('pause-screen'),
  resumeButton: document.getElementById('resume-btn'),
  quitButton: document.getElementById('quit-btn'),
  menuButton: document.getElementById('menu-btn'),

  touchZones: document.getElementById('touch-zones'),
  rotateOverlay: document.getElementById('rotate-overlay'),

  hideStartScreen() {
    this.startScreen.classList.add('hidden')
  },
}

export const laneKeyEls = Array.from(document.querySelectorAll('#lane-keys .lane-key'))
const laneKeyGroups = Array.from({ length: CONFIG.laneCount }, (_, lane) =>
  Array.from(
    document.querySelectorAll(
      `#lane-keys .lane-key[data-lane="${lane}"], #touch-zones .touch-zone[data-lane="${lane}"] .lane-key`,
    ),
  ),
)
const laneFlashTimers = new Array(CONFIG.laneCount).fill(0)

export function setLaneKeyActive(lane, active) {
  const els = laneKeyGroups[lane]
  if (!els) return
  for (const el of els) el.classList.toggle('active', active)
}

export function flashLaneKey(lane, kind) {
  const els = laneKeyGroups[lane]
  if (!els || !els.length) return

  const cls = kind === 'miss' ? 'miss' : kind === 'ok' ? 'ok' : 'hit'
  for (const el of els) {
    el.classList.remove('hit', 'miss', 'ok')
    void el.offsetWidth
    el.classList.add(cls)
  }

  clearTimeout(laneFlashTimers[lane])
  const timeout = kind === 'hit' ? 130 : kind === 'ok' ? 180 : 340
  laneFlashTimers[lane] = setTimeout(() => {
    for (const el of els) el.classList.remove(cls)
  }, timeout)
}

const JUDGEMENT_LABEL = {
  perfect: 'PERFECT',
  good: 'GOOD',
  ok: 'OK',
  bad: 'BAD',
  miss: 'MISS',
}

let judgementTimer = 0

export function showJudgement(grade, timing = 0) {
  const el = ui.judgement
  if (!el) return

  ui.judgementText.textContent = JUDGEMENT_LABEL[grade] ?? grade.toUpperCase()

  const isHit = grade === 'perfect' || grade === 'good' || grade === 'ok'
  if (isHit) {
    const ms = Math.round(timing * 1000)
    if (grade === 'perfect') {
      ui.judgementDetail.textContent =
        Math.abs(ms) <= 5
          ? 'ON BEAT'
          : ms > 0
            ? `EARLY ${ms} ms`
            : `LATE ${Math.abs(ms)} ms`
      delete el.dataset.bias
    } else {
      ui.judgementDetail.textContent =
        ms > 0 ? `EARLY ${ms} ms` : `LATE ${Math.abs(ms)} ms`
      el.dataset.bias = ms > 0 ? 'early' : 'late'
    }
  } else {
    ui.judgementDetail.textContent = ''
    delete el.dataset.bias
  }

  el.dataset.grade = grade

  el.classList.remove('show')
  void el.offsetWidth
  el.classList.add('show')

  clearTimeout(judgementTimer)
  judgementTimer = setTimeout(() => el.classList.remove('show'), 640)
}

export function clearJudgement() {
  if (!ui.judgement) return
  clearTimeout(judgementTimer)
  ui.judgement.classList.remove('show')
  delete ui.judgement.dataset.bias
  ui.judgementText.textContent = ''
  ui.judgementDetail.textContent = ''
}

export function showCountdownValue(value, isGo = false) {
  const el = ui.countdownText
  if (!el) return

  el.textContent = value
  el.classList.toggle('go', isGo)
  el.style.animation = 'none'
  void el.offsetWidth
  el.style.animation = ''
}

export function runCountdown() {
  return new Promise((resolve) => {
    const total = CONFIG.countdownSeconds
    ui.countdown.classList.remove('hidden')
    showCountdownValue(String(total))

    let remaining = total

    const tickDown = () => {
      remaining -= 1
      if (remaining > 0) {
        showCountdownValue(String(remaining))
        setTimeout(tickDown, 1000)
      } else {
        showCountdownValue('GO', true)
        setTimeout(() => {
          ui.countdown.classList.add('hidden')
          resolve()
        }, 550)
      }
    }

    setTimeout(tickDown, 1000)
  })
}
