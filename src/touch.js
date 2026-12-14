// Bottom touch zones (one per lane). Taps call the game input API; the DOM
// mirrors the existing lane-key press/idle highlight + ripple feedback.

export function initTouch(
  root,
  { pressLane, releaseLane, isPlaying, isPaused, onGesture },
) {
  if (!root) return { reset() {} }

  const active = new Map() // pointerId -> lane
  const rippleTimers = new Map() // lane -> timeoutId

  function laneAt(target) {
    const zone = target?.closest?.('.touch-zone')
    if (!zone) return -1
    return Number(zone.dataset.lane)
  }

  function flash(lane, on) {
    const zone = root.querySelector(`.touch-zone[data-lane="${lane}"]`)
    if (!zone) return
    zone.classList.toggle('pressed', on)
    zone.querySelector('.lane-key')?.classList.toggle('active', on)
  }

  function triggerRipple(lane) {
    const zone = root.querySelector(`.touch-zone[data-lane="${lane}"]`)
    if (!zone) return
    clearTimeout(rippleTimers.get(lane))
    zone.classList.remove('tapped')
    void zone.offsetWidth
    zone.classList.add('tapped')
    rippleTimers.set(
      lane,
      setTimeout(() => {
        zone.classList.remove('tapped')
        rippleTimers.delete(lane)
      }, 180),
    )
  }

  function reset() {
    active.clear()
    for (const timerId of rippleTimers.values()) clearTimeout(timerId)
    rippleTimers.clear()
    for (const zone of root.querySelectorAll('.touch-zone')) {
      zone.classList.remove('pressed', 'tapped')
      zone.querySelector('.lane-key')?.classList.remove('active')
    }
  }

  function onDown(event) {
    const lane = laneAt(event.target)
    if (lane < 0) return
    event.preventDefault()
    onGesture?.()
    active.set(event.pointerId, lane)
    flash(lane, true)
    triggerRipple(lane)
    if (!isPlaying() || isPaused()) return
    pressLane(lane)
  }

  function onUp(event) {
    const lane = active.get(event.pointerId)
    if (lane === undefined) return
    active.delete(event.pointerId)
    for (const heldLane of active.values()) {
      if (heldLane === lane) return
    }
    flash(lane, false)
    releaseLane?.(lane)
  }

  root.addEventListener('pointerdown', onDown, { passive: false })
  root.addEventListener('pointerup', onUp)
  root.addEventListener('pointercancel', onUp)
  root.addEventListener('pointerleave', onUp)
  window.addEventListener('blur', reset)

  return { reset }
}
