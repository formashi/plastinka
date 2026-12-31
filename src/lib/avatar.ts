import type { Profile } from './types'

export interface AvatarVariant {
  label: string
  light: string
}

export const AVATAR_VARIANTS: AvatarVariant[] = [
  { label: '#e0a05c', light: '#f3c98f' }, // amber
  { label: '#e6d6bd', light: '#f7ecd9' }, // cream
  { label: '#cf7354', light: '#eda183' }, // terracotta
  { label: '#9aa35a', light: '#c3c98a' }, // olive
  { label: '#a56a8b', light: '#cf9bb8' }, // plum
  { label: '#5a9b96', light: '#93c8c3' }, // teal
  { label: '#d98a8a', light: '#f0b6b6' }, // rose
  { label: '#7f93a8', light: '#b4c3d2' }, // slate
  { label: '#c9a66b', light: '#e8d0a0' }, // sand
  { label: '#9a86c9', light: '#c3b5e6' }, // lilac
]

export function avatarSeed(profile: Pick<Profile, 'id' | 'tgId'>): string {
  return profile.tgId != null ? `tg-${profile.tgId}` : profile.id
}

export function avatarVariant(seed: string): number {
  let hash = 0x811c9dc5
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0) % AVATAR_VARIANTS.length
}
