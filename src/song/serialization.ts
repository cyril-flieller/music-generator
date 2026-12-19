import { migrate, type Migration } from './migrate'
import { validateSong, type ValidateResult } from './validate'
import { MAX_FILE_CHARS, type Song } from './types'

export const serializeSong = (song: Song): string => JSON.stringify(song, null, 2)

export type ParseResult = ValidateResult

export function parseSong(
  json: string,
  options: { table?: Record<number, Migration>; target?: number } = {},
): ParseResult {
  if (json.length > MAX_FILE_CHARS) return { ok: false, error: 'This file is too large to be a song.' }
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' }
  }
  const migrated = migrate(raw, options)
  return migrated.ok ? validateSong(migrated.data) : migrated
}
