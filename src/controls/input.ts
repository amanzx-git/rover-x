import { useEffect } from 'react'

const bindings = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
} as const

export type Direction = typeof bindings[keyof typeof bindings]
const keys = new Set<keyof typeof bindings>()
const pointers = new Map<number, Direction>()

export function setTouchDirection(pointer: number, direction?: Direction) {
  if (direction) pointers.set(pointer, direction)
  else pointers.delete(pointer)
}

export function readDriveInput() {
  const active = new Set([...Array.from(keys, (key) => bindings[key]), ...pointers.values()])
  return {
    throttle: Number(active.has('up')) - Number(active.has('down')),
    steering: Number(active.has('right')) - Number(active.has('left')),
  }
}

export function clearDriveInput() {
  keys.clear()
  pointers.clear()
}

export function useDriveInput() {
  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (event.repeat || !Object.hasOwn(bindings, event.code) || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.target instanceof HTMLElement && event.target.matches('select, input, textarea, [contenteditable]')) return
      event.preventDefault()
      keys.add(event.code as keyof typeof bindings)
    }

    function keyup(event: KeyboardEvent) {
      keys.delete(event.code as keyof typeof bindings)
    }

    window.addEventListener('keydown', keydown)
    window.addEventListener('keyup', keyup)
    window.addEventListener('blur', clearDriveInput)
    document.addEventListener('visibilitychange', clearDriveInput)
    return () => {
      clearDriveInput()
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('keyup', keyup)
      window.removeEventListener('blur', clearDriveInput)
      document.removeEventListener('visibilitychange', clearDriveInput)
    }
  }, [])
}

