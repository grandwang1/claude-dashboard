// The character registry. To add a character, import it and list it below
// (and add its id to `userConfig.character.options` and `.subagent.options` in plugin.json).
import { castorice } from './castorice'
import { clawd } from './clawd'
import { cyrene } from './cyrene'
import { ezreal } from './ezreal'
import { firefly } from './firefly'
import { jhin } from './jhin'
import { stick } from './stick'
import { teemo } from './teemo'
import type { ActionData, CharacterData, CharacterSpec, FrameSpec, ScaleSpec, Size } from './types'

export const CHARACTERS: readonly CharacterSpec[] = [clawd, stick, castorice, cyrene, firefly, jhin, ezreal, teemo]

export const DEFAULT_CHARACTER = 'clawd'

/** The `character` option's value that gives each agent its own character. */
export const MIX = 'mix'

/** A pixel that is not drawn. */
export const CLEAR = '.'

const cache = new Map<string, CharacterData>()

const cells = (text: string): number => Array.from(text).length

function padTo(text: string, width: number, fill = ' '): string {
  const chars = Array.from(text)
  return chars.length >= width ? chars.slice(0, width).join('') : text + fill.repeat(width - chars.length)
}

/** The drawing a character uses at a size: its `small` one where it has one. */
export function scaleOf(spec: CharacterSpec, size: Size): ScaleSpec {
  return size === 'small' && spec.small !== undefined ? spec.small : spec
}

function frameOf(
  scale: ScaleSpec,
  frame: FrameSpec,
  markWidth: number,
  ticksPerFrame: number,
): ActionData['frames'][number] {
  const mark = Array.from(frame.mark ?? '').slice(0, markWidth).join('')
  const ticks = Math.max(1, Math.round(frame.ticks ?? ticksPerFrame))
  if (frame.pixels !== undefined) {
    // No `lines`: the player draws a pixel frame's silhouette itself, which
    // keeps the props a surface is sent small for many-framed pixel art.
    const pixels = Array.from({ length: scale.height * 2 }, (_, i) =>
      padTo(frame.pixels?.[i] ?? '', scale.width, CLEAR),
    )
    return { lines: [], mark, pixels, ticks }
  }
  const lines = Array.from({ length: scale.height }, (_, i) => padTo(frame.lines?.[i] ?? '', scale.width))
  return { lines, mark, pixels: [], ticks }
}

/** Fills every default and pads every row, so the player never measures. */
export function normalize(spec: CharacterSpec, size: Size = 'large'): CharacterData {
  const scale = scaleOf(spec, size)
  const markWidth = scale.markWidth ?? 3
  const actions: Record<string, ActionData> = {}
  for (const [name, action] of Object.entries(scale.actions)) {
    const ticksPerFrame = Math.max(1, Math.round(action.ticksPerFrame ?? 4))
    actions[name] = {
      ticksPerFrame,
      color: action.color ?? '',
      frames: action.frames.map(frame => frameOf(scale, frame, markWidth, ticksPerFrame)),
    }
  }
  return {
    id: spec.id,
    name: spec.name,
    width: scale.width,
    height: scale.height,
    markWidth,
    palette: { ...(scale.palette ?? {}) },
    actions,
    asleep: [...(scale.asleep ?? [])],
  }
}

/** The character of that id at a size, or the default one. */
export function characterById(id: string, size: Size = 'large'): CharacterData {
  const key = `${id}@${size}`
  const cached = cache.get(key)
  if (cached !== undefined) return cached
  const spec =
    CHARACTERS.find(one => one.id === id) ??
    CHARACTERS.find(one => one.id === DEFAULT_CHARACTER) ??
    clawd
  const data = normalize(spec, size)
  cache.set(key, data)
  return data
}

function scaleProblems(scale: ScaleSpec, where: string): string[] {
  const problems: string[] = []
  ;(scale.asleep ?? []).forEach((row, y) => {
    if (cells(row) > 19 || y >= 15) problems.push(`${where}asleep row ${y}: over 19x15`)
    for (const letter of row) {
      if (letter !== CLEAR && scale.palette?.[letter] === undefined) problems.push(`${where}asleep row ${y}: "${letter}" is not in the palette`)
    }
  })
  if (scale.actions.idle === undefined) problems.push(`${where}no idle action`)
  for (const [name, action] of Object.entries(scale.actions)) {
    if (action.frames.length === 0) problems.push(`${where}${name}: no frames`)
    action.frames.forEach((frame, i) => {
      const at = `${where}${name}[${i}]`
      if (frame.pixels !== undefined) {
        if (frame.pixels.length > scale.height * 2) {
          problems.push(`${at}: ${frame.pixels.length} pixel rows, room for ${scale.height * 2}`)
        }
        frame.pixels.forEach((row, y) => {
          if (cells(row) > scale.width) problems.push(`${at} pixel row ${y}: wider than ${scale.width}`)
          for (const letter of row) {
            if (letter !== CLEAR && scale.palette?.[letter] === undefined) {
              problems.push(`${at} pixel row ${y}: "${letter}" is not in the palette`)
              break
            }
          }
        })
      } else {
        const lines = frame.lines ?? []
        if (lines.length !== scale.height) problems.push(`${at}: ${lines.length} rows, height is ${scale.height}`)
        lines.forEach((line, row) => {
          if (cells(line) > scale.width) problems.push(`${at} row ${row}: wider than ${scale.width}`)
        })
      }
      if (cells(frame.mark ?? '') > (scale.markWidth ?? 3)) problems.push(`${at}: mark too wide`)
    })
  }
  return problems
}

/** What a character's shape breaks, at both sizes, for the tests: empty when it is well formed. */
export function problemsOf(spec: CharacterSpec): string[] {
  const problems: string[] = []
  if (!/^[a-z0-9-]+$/.test(spec.id)) problems.push(`id "${spec.id}" is not lowercase letters, digits, hyphens`)
  problems.push(...scaleProblems(spec, ''))
  if (spec.small !== undefined) {
    problems.push(...scaleProblems(spec.small, 'small: '))
    for (const name of Object.keys(spec.actions)) {
      if (spec.small.actions[name] === undefined) problems.push(`small: lacks ${name}, which the large size has`)
    }
  }
  return problems
}
