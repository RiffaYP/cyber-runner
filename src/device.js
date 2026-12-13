// Device detection for mobile quality presets + touch.

const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''

export const isIOS =
  /iPad|iPhone|iPod/.test(ua) ||
  (ua.includes('Mac') &&
    typeof document !== 'undefined' &&
    'ontouchend' in document)

export const isAndroid = /Android/i.test(ua)

const hasTouch =
  typeof window !== 'undefined' &&
  ('ontouchstart' in window ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0))

const isCoarsePointer =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(pointer: coarse)').matches

export const isMobile = isIOS || isAndroid || (hasTouch && isCoarsePointer)

export function prefersLandscape() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  )
}
