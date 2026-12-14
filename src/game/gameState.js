import { CONFIG, MODIFIERS } from '../config.js'
import { isMobile } from '../device.js'
import { ui, clearJudgement, showJudgement, runCountdown } from '../ui/dom.js'
import { highScores } from '../storage.js'
import { rhythm } from './rhythmEngine.js'
import { audio } from '../audio/audioEngine.js'
import { playHit } from '../audio/sfx.js'
import { beatDetector } from '../chart/beatDetector.js'
import { createLaneMapper } from './laneMapper.js'
import {
  getMultiplier,
  calculateAccuracy,
  calculateGrade,
  getRunBadge,
  calculateAvgTimingMs,
  formatTimingBias,
  formatTime,
} from './runStats.js'
import {
  obstacleManager,
  obstacles,
} from '../render/obstacles.js'
import {
  flashPaddle,
  setShakeAmount,
  setPaddlePulse,
} from '../render/playerMesh.js'

export const game = {
  isPlaying: false,
  isStarting: false,
  isPaused: false,
  score: 0,
  missCount: 0,
  hits: 0,
  badCount: 0,
  combo: 0,
  maxCombo: 0,
  counts: { perfect: 0, good: 0, ok: 0, bad: 0, miss: 0 },
  timingSum: 0,
  chartDuration: 0,
  _lastTimeText: '',
  lastGrade: null,
  lastTiming: 0,
  targetLane: 1,
  recentLanes: [],
  currentSong: null,
  difficulty: CONFIG.defaultDifficulty,
  _popTimer: null,
  _comboTimer: null,
  inputRef: null,
  touchRef: null,
  songLibraryRef: null,
  laneMapper: createLaneMapper(),

  reset() {
    obstacleManager.clear()
    rhythm.stop()
    rhythm.reset()
    this.laneMapper.reset()
    if (this.inputRef) this.inputRef.reset()
    this.touchRef?.reset()
    document.body.classList.remove('is-paused')
    document.body.classList.remove('is-danger')
    ui.hideStartScreen()

    this.score = 0
    this.missCount = 0
    this.hits = 0
    this.badCount = 0
    this.combo = 0
    this.maxCombo = 0
    this.counts = { perfect: 0, good: 0, ok: 0, bad: 0, miss: 0 }
    this.timingSum = 0
    this._lastTimeText = ''
    this.lastGrade = null
    this.lastTiming = 0
    this.targetLane = 1
    this.recentLanes = []
    this.isPaused = false

    ui.beat.textContent = '--'
    if (ui.songProgressFill) ui.songProgressFill.style.width = '0%'
    if (ui.hudTime) ui.hudTime.textContent = `00:00 / ${formatTime(this.chartDuration)}`
    this.updateHud()
    setPaddlePulse(0)
    setShakeAmount(0)
    clearJudgement()
  },

  async start(song) {
    if (this.isStarting) return
    this.isStarting = true

    const target = song ?? this.currentSong ?? (this.songLibraryRef ? this.songLibraryRef.first() : null)
    this.currentSong = target
    if (!target) {
      this.isStarting = false
      return
    }

    try {
      this.isPlaying = false
      this.isPaused = false
      rhythm.stop()
      obstacleManager.clear()
      if (this.inputRef) this.inputRef.releaseAll()
      this.touchRef?.reset()
      document.body.classList.remove('is-paused')

      const primePromise = audio.prime(target.url)

      const mode = beatDetector.resolveMode(this.difficulty)
      const beatPromise = beatDetector.detect(target.url, { chartUrl: target.chartUrl })
      const chartPromise = beatDetector.buildChart(target.url, {
        difficulty: mode,
        chartUrl: target.chartUrl,
      })

      const [, beat, chart] = await Promise.all([
        primePromise,
        beatPromise,
        chartPromise,
      ])

      ui.startScreen.classList.add('hidden')
      ui.gameOver.classList.add('hidden')
      ui.pauseScreen.classList.add('hidden')
      ui.hud.classList.remove('hidden')
      ui.songProgress?.classList.remove('hidden')
      ui.laneKeys.classList.remove('hidden')
      document.body.classList.add('is-playing')
      document.body.classList.remove('is-paused')

      this.chartDuration = chart?.duration || 0
      if (ui.hudSong) {
        ui.hudSong.textContent = `${target.title} · ${mode.toUpperCase()}`
      }

      rhythm.configure(beat)
      rhythm.setChart(chart)

      this.reset()

      audio.seekZero(target.url)

      await runCountdown()

      rhythm.reset()
      this.isPlaying = true

      const hiddenOrPortrait =
        (typeof document !== 'undefined' && document.hidden) ||
        (isMobile && window.innerHeight > window.innerWidth)
      if (hiddenOrPortrait) {
        this.pause()
        return
      }

      ui.pauseButton.classList.remove('hidden')
      const started = await audio.resume()
      if (!started && this.isPlaying) {
        this.pause()
      }
    } finally {
      this.isStarting = false
    }
  },

  requestLane(lane) {
    this.targetLane = lane
    setPaddlePulse(1)
  },

  addJudgement(grade, lane, timing = 0, noteType = null) {
    this.lastGrade = grade
    this.lastTiming = timing

    const isHit = grade === 'perfect' || grade === 'good' || grade === 'ok'

    if (Object.prototype.hasOwnProperty.call(this.counts, grade)) {
      this.counts[grade] += 1
    }

    playHit(grade, noteType)

    if (isHit) {
      this.hits += 1
      this.combo += 1
      this.maxCombo = Math.max(this.maxCombo, this.combo)
      this.timingSum += timing

      const base = CONFIG.judgeScore[grade]
      const multiplier = getMultiplier(this.combo)
      this.score += Math.round(base * multiplier)

      flashPaddle(lane, 'hit', noteType === 'crash')
      this.popScore()
      if (this.combo === 20 || (this.combo >= 25 && this.combo % 25 === 0)) {
        this.popCombo()
      }
    } else {
      this.combo = 0
      if (grade === 'bad') this.badCount += 1
      flashPaddle(lane, 'miss')
    }

    if (grade === 'miss') {
      this.missCount += 1
      if (!MODIFIERS.noFail && this.missCount >= CONFIG.maxMisses) {
        this.updateHud()
        showJudgement('miss', 0)
        this.gameOver(false)
        return
      }
    }

    this.updateHud()
    showJudgement(grade, timing)
  },

  addMiss(lane) {
    this.addJudgement('miss', lane)
  },

  gameOver(completed = false) {
    if (!this.isPlaying) return
    this.isPlaying = false
    this.isPaused = false
    document.body.classList.remove('is-playing')
    document.body.classList.remove('is-paused')
    document.body.classList.remove('is-danger')
    ui.countdown.classList.add('hidden')
    ui.songProgress?.classList.add('hidden')
    if (this.songLibraryRef) this.songLibraryRef.stopPreview()

    rhythm.stop()
    audio.pause()
    if (this.inputRef) this.inputRef.releaseAll()
    this.touchRef?.reset()

    for (const note of obstacles) note.userData.fading = true

    const accuracy = calculateAccuracy(this.counts, 0)
    const grade = calculateGrade(accuracy, this.counts, completed)
    const badge = getRunBadge(this.counts, completed)
    const avgMs = calculateAvgTimingMs(this.timingSum, this.hits)

    ui.gameOver.classList.toggle('is-cleared', completed)
    if (ui.overTitle) {
      ui.overTitle.textContent = completed ? 'TRACK CLEARED' : 'SIGNAL LOST'
    }
    if (ui.overReason) {
      ui.overReason.textContent = completed ? 'SONG COMPLETE' : 'TOO MANY MISSED NOTES'
    }
    if (ui.finalGrade) {
      ui.finalGrade.textContent = grade
      ui.finalGrade.dataset.grade = grade
    }
    if (ui.finalBadge) {
      if (badge) {
        ui.finalBadge.textContent = badge
        ui.finalBadge.dataset.badge = badge
        ui.finalBadge.classList.remove('hidden')
      } else {
        ui.finalBadge.classList.add('hidden')
      }
    }
    ui.finalScore.textContent = String(this.score)
    if (ui.finalAccuracy) ui.finalAccuracy.textContent = `${accuracy.toFixed(1)}%`
    ui.finalHits.textContent = String(this.hits)
    if (ui.bdPerfect) ui.bdPerfect.textContent = String(this.counts.perfect)
    if (ui.bdGood) ui.bdGood.textContent = String(this.counts.good)
    if (ui.bdOk) ui.bdOk.textContent = String(this.counts.ok)
    if (ui.bdBad) ui.bdBad.textContent = String(this.counts.bad)
    if (ui.bdMiss) ui.bdMiss.textContent = String(this.counts.miss)
    if (ui.finalTiming) ui.finalTiming.textContent = `AVG TIMING · ${formatTimingBias(avgMs)}`

    this.renderGameOverRecords({
      score: this.score,
      maxCombo: this.maxCombo,
      accuracy,
      grade,
    })
    ui.laneKeys.classList.add('hidden')
    ui.pauseButton.classList.add('hidden')
    ui.pauseScreen.classList.add('hidden')
    ui.gameOver.classList.remove('hidden')
    if (!completed) setShakeAmount(0.18)
  },

  renderGameOverRecords(runStats = { score: this.score, maxCombo: this.maxCombo }) {
    const mode = beatDetector.resolveMode(this.difficulty)
    const song = this.currentSong

    const result = MODIFIERS.noFail ? null : highScores.submit(song, mode, runStats)
    const best = highScores.get(song, mode)

    const scoreLabel = ui.bestScoreLabel
    const comboLabel = ui.bestComboLabel
    if (scoreLabel && comboLabel) {
      scoreLabel.classList.toggle('is-record', !!result?.isScore)
      comboLabel.classList.toggle('is-record', !!result?.isCombo)
    }

    ui.finalCombo.textContent = String(this.maxCombo)
    ui.bestScore.textContent = best ? String(best.score) : '—'
    ui.bestCombo.textContent = best ? String(best.combo) : '—'

    ui.noFailNote.classList.toggle('hidden', !MODIFIERS.noFail)
  },

  pause() {
    if (!this.isPlaying || this.isPaused) return
    this.isPaused = true

    audio.pause()
    rhythm.stop()
    if (this.inputRef) this.inputRef.releaseAll()
    this.touchRef?.reset()

    document.body.classList.add('is-paused')
    this.syncDanger()
    ui.pauseScreen.classList.remove('hidden')
    ui.pauseButton.classList.add('hidden')
    ui.hud.classList.add('hidden')
    ui.songProgress?.classList.add('hidden')
    ui.laneKeys.classList.add('hidden')
  },

  resume() {
    if (!this.isPlaying || !this.isPaused) return
    this.isPaused = false

    this.rebaseRhythm()
    audio.resume()

    document.body.classList.remove('is-paused')
    this.syncDanger()
    ui.pauseScreen.classList.add('hidden')
    ui.pauseButton.classList.remove('hidden')
    ui.hud.classList.remove('hidden')
    ui.songProgress?.classList.remove('hidden')
    ui.laneKeys.classList.remove('hidden')
  },

  togglePause() {
    if (this.isPaused) this.resume()
    else this.pause()
  },

  rebaseRhythm() {
    rhythm.startTime = performance.now() / 1000
    rhythm.isRunning = true
  },

  syncDanger() {
    const danger =
      this.isPlaying &&
      !this.isPaused &&
      !MODIFIERS.noFail &&
      this.missCount >= CONFIG.maxMisses - 3
    document.body.classList.toggle('is-danger', danger)
  },

  updateProgress(currentTime, duration) {
    const dur =
      Number.isFinite(duration) && duration > 0 ? duration : this.chartDuration
    if (ui.songProgressFill && dur > 0) {
      const pct = Math.min(100, Math.max(0, (currentTime / dur) * 100))
      ui.songProgressFill.style.width = `${pct.toFixed(2)}%`
    }
    if (ui.hudTime) {
      const nextText = `${formatTime(currentTime)} / ${formatTime(dur)}`
      if (nextText !== this._lastTimeText) {
        this._lastTimeText = nextText
        ui.hudTime.textContent = nextText
      }
    }
  },

  updateHud() {
    ui.score.textContent = String(this.score)
    if (ui.accuracy) {
      ui.accuracy.textContent = `${calculateAccuracy(this.counts, 100).toFixed(1)}%`
    }
    ui.misses.textContent = `${this.missCount} / ${CONFIG.maxMisses}`
    ui.combo.textContent = this.combo > 0 ? `x${this.combo}` : '0'
    if (ui.multiplier) {
      const mult = getMultiplier(this.combo)
      ui.multiplier.textContent =
        mult >= 2 ? 'MAX 2.0x' : `${mult.toFixed(2).replace(/0$/, '')}x`
      ui.multiplier.classList.toggle('is-max', mult >= 2)
    }
    ui.misses.classList.toggle('danger', this.missCount >= CONFIG.maxMisses - 3)
    this.syncDanger()
  },

  popScore() {
    ui.score.classList.remove('hud-pop')
    void ui.score.offsetWidth
    ui.score.classList.add('hud-pop')
    clearTimeout(this._popTimer)
    this._popTimer = setTimeout(() => ui.score.classList.remove('hud-pop'), 160)
  },

  popCombo() {
    ui.combo.classList.remove('combo-milestone')
    void ui.combo.offsetWidth
    ui.combo.classList.add('combo-milestone')
    clearTimeout(this._comboTimer)
    this._comboTimer = setTimeout(
      () => ui.combo.classList.remove('combo-milestone'),
      260,
    )
  },
}

audio.onEnded = () => {
  if (game.isPlaying) game.gameOver(true)
}
