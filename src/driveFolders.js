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
