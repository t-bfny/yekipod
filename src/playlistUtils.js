export const PLAYLIST_MAX = 10
export const SAMPLE_COVERS = [1, 2, 3, 4, 5].map(n => `sample:${n}`)

export function coverUrl(cover) {
  if (!cover) return `${import.meta.env.BASE_URL}playlist-covers/cover-1.jpg`
  if (cover.startsWith('sample:')) {
    return `${import.meta.env.BASE_URL}playlist-covers/cover-${cover.slice(7)}.jpg`
  }
  return cover // data URL of an uploaded cover
}

export function newPlaylistId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}
