// Per-user yekipod folders on Google Drive.
//
// Every user gets their own "yekipod" folder with music / artwork / config
// inside it. The folders are found again by their appProperties, so this works
// with the narrow drive.file scope (which only sees files yekipod created).

const API = 'https://www.googleapis.com/drive/v3'
const FOLDER = 'application/vnd.google-apps.folder'
const ROLES = ['music', 'artwork', 'config']

async function api(token, path, { method = 'GET', body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) {
    let msg = ''
    try { msg = (await res.json()).error?.message || '' } catch { /* not JSON */ }
    throw new Error(msg || `Drive error ${res.status}`)
  }
  return res.status === 204 ? null : res.json()
}

// All files matching a Drive query, following page tokens.
export async function listAll(token, query, fields = 'id,name,appProperties') {
  const out = []
  let pageToken = ''
  do {
    const params = new URLSearchParams({
      q: query,
      fields: `nextPageToken,files(${fields})`,
      pageSize: '1000',
      orderBy: 'createdTime',
    })
    if (pageToken) params.set('pageToken', pageToken)
    const data = await api(token, `/files?${params}`)
    out.push(...(data.files || []))
    pageToken = data.nextPageToken
  } while (pageToken)
  return out
}

const byRole = (role) =>
  `appProperties has { key='yekipod' and value='${role}' } and mimeType='${FOLDER}' and trashed=false`

const createFolder = (token, name, parents, appProperties) =>
  api(token, '/files?fields=id,name', {
    method: 'POST',
    body: { name, mimeType: FOLDER, ...(parents ? { parents } : {}), appProperties },
  })

// One lookup per token, so effects that run twice do not create two folders.
const pending = new Map()

// Find the user's yekipod folders, creating any that are missing.
// Resolves to { root, music, artwork, config } (folder ids).
export function ensureFolders(token) {
  if (!pending.has(token)) {
    const p = (async () => {
      const roots = await listAll(token, byRole('root'))
      const root = roots[0]?.id || (await createFolder(token, 'yekipod', null, { yekipod: 'root' })).id
      const folders = { root }
      for (const role of ROLES) {
        const found = await listAll(token, `'${root}' in parents and ${byRole(role)}`)
        folders[role] = found[0]?.id || (await createFolder(token, role, [root], { yekipod: role })).id
      }
      return folders
    })()
    pending.set(token, p)
    p.catch(() => pending.delete(token))
  }
  return pending.get(token)
}

// ----- JSON files in the config folder -----

export async function readJson(token, folderId, name) {
  const files = await listAll(token, `'${folderId}' in parents and name='${name}' and trashed=false`, 'id,name')
  if (!files.length) return { id: null, data: null }
  const res = await fetch(`${API}/files/${files[0].id}?alt=media`, { headers: { Authorization: `Bearer ${token}` } })
  if (!res.ok) throw new Error(`Could not read ${name} (${res.status})`)
  return { id: files[0].id, data: await res.json() }
}

export async function writeJson(token, folderId, name, data) {
  const body = JSON.stringify(data)
  const files = await listAll(token, `'${folderId}' in parents and name='${name}' and trashed=false`, 'id,name')
  if (files.length) {
    const res = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${files[0].id}?uploadType=media`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body,
    })
    if (!res.ok) throw new Error(`Could not save ${name} (${res.status})`)
    return files[0].id
  }
  const metadata = { name, parents: [folderId], mimeType: 'application/json' }
  const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/related; boundary=yekipod' },
    body: `--yekipod\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(metadata)}\r\n--yekipod\r\nContent-Type: application/json\r\n\r\n${body}\r\n--yekipod--`,
  })
  if (!res.ok) throw new Error(`Could not save ${name} (${res.status})`)
  return (await res.json()).id
}

// ----- One-time copy from the old hand-made folders -----
// Needs the full drive scope (to read files yekipod did not create).
// Safe to run again: every copy remembers its source in appProperties.legacyId,
// so a second run only copies what is still missing.

// Copy every file of one folder into another; returns { oldId: newId }.
async function copyFolderFiles(token, fromId, toId, onFile) {
  const map = {}
  const files = await listAll(token, `'${fromId}' in parents and mimeType!='${FOLDER}' and trashed=false`)
  const done = new Map(
    (await listAll(token, `'${toId}' in parents and trashed=false`))
      .filter(f => f.appProperties?.legacyId)
      .map(f => [f.appProperties.legacyId, f.id]))
  const todo = files.filter(f => !done.has(f.id))
  for (const f of files) if (done.has(f.id)) map[f.id] = done.get(f.id)
  // a few copies at a time: copying happens on Google's side, no download needed
  for (let i = 0; i < todo.length; i += 4) {
    await Promise.all(todo.slice(i, i + 4).map(async f => {
      const copy = await api(token, `/files/${f.id}/copy?fields=id`, {
        method: 'POST',
        body: { name: f.name, parents: [toId], appProperties: { legacyId: f.id } },
      })
      map[f.id] = copy.id
      onFile?.()
    }))
  }
  return map
}

export async function migrateLegacy(token, folders, legacy, onProgress) {
  const albumMap = {}
  const trackMap = {}

  // 1. albums (one folder per album) and their tracks
  const oldAlbums = (await listAll(token, `'${legacy.music}' in parents and mimeType='${FOLDER}' and trashed=false`))
    .filter(f => f.name !== 'artwork' && f.name !== 'config')
  const newAlbums = new Map(
    (await listAll(token, `'${folders.music}' in parents and mimeType='${FOLDER}' and trashed=false`))
      .filter(f => f.appProperties?.legacyId)
      .map(f => [f.appProperties.legacyId, f.id]))
  for (let i = 0; i < oldAlbums.length; i++) {
    const old = oldAlbums[i]
    onProgress({ step: 'albums', done: i, total: oldAlbums.length, name: old.name })
    const newId = newAlbums.get(old.id)
      || (await createFolder(token, old.name, [folders.music], { legacyId: old.id })).id
    albumMap[old.id] = newId
    Object.assign(trackMap, await copyFolderFiles(token, old.id, newId))
  }

  // 2. cover images (matched to albums by file name, so no ids to fix)
  onProgress({ step: 'artwork', done: oldAlbums.length, total: oldAlbums.length })
  await copyFolderFiles(token, legacy.artwork, folders.artwork)

  // 3. favorites, playlists and tags, with album/track ids pointed at the copies
  onProgress({ step: 'config', done: oldAlbums.length, total: oldAlbums.length })
  const album = (id) => albumMap[id] || id
  const track = (id) => trackMap[id] || id

  const fav = await readJson(token, legacy.config, 'favorites.json')
  if (Array.isArray(fav.data)) await writeJson(token, folders.config, 'favorites.json', fav.data.map(album))

  const pls = await readJson(token, legacy.config, 'playlists.json')
  if (Array.isArray(pls.data)) {
    await writeJson(token, folders.config, 'playlists.json', pls.data.map(p => ({
      ...p,
      tracks: (p.tracks || []).map(tr => ({ ...tr, id: track(tr.id), albumId: tr.albumId && album(tr.albumId) })),
    })))
  }

  const tags = await readJson(token, legacy.config, 'tags.json')
  if (tags.data) {
    const albums = {}
    for (const [id, list] of Object.entries(tags.data.albums || {})) albums[album(id)] = list
    await writeJson(token, folders.config, 'tags.json', { order: tags.data.order || [], albums })
  }

  return { albumMap, trackMap, albums: oldAlbums.length }
}
