import { useLiveQuery } from 'dexie-react-hooks'
import { getImages, type ImageMap } from '../db/db'
import type { Contact } from '../domain/schema'

export function useImages(ids: string[]): ImageMap {
  const key = ids.join('|')
  return useLiveQuery(() => getImages(ids), [key]) ?? {}
}

export function profileId(k: Contact): string | null {
  return k.profileImageId && k.imageIds.includes(k.profileImageId)
    ? k.profileImageId
    : (k.imageIds[0] ?? null)
}
