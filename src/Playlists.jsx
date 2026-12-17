import { useEffect, useRef, useState } from "react"
import { PLAYLIST_MAX, SAMPLE_COVERS, coverUrl, newPlaylistId } from "./playlistUtils"
import { ArrowIcon, CrossIcon } from "./icons"

const COVER_SIZE = 400 // px, custom covers are saved at this size
const CROP_VIEW = 260 // px, size of the crop window on screen

// Draw (part of) an image onto a square canvas and return it as a JPEG data URL.
function squareDataUrl(img, sx, sy, size) {
  const canvas = document.createElement('canvas')
  canvas.width = COVER_SIZE
  canvas.height = COVER_SIZE
  canvas.getContext('2d').drawImage(img, sx, sy, size, size, 0, 0, COVER_SIZE, COVER_SIZE)
  return canvas.toDataURL('image/jpeg', 0.86)
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('image load failed'))
    img.src = url
  })
}

// Choose the square part of a non-square image: drag to move, slider to zoom.
function CoverCropper({ img, t, onDone, onCancel }) {
  const base = CROP_VIEW / Math.min(img.naturalWidth, img.naturalHeight)
  const [zoom, setZoom] = useState(1)
  const scale = base * zoom
  const w = img.naturalWidth * scale
  const h = img.naturalHeight * scale
  const clamp = (o, size) => Math.min(0, Math.max(CROP_VIEW - size, o))
  const [offset, setOffset] = useState({ x: (CROP_VIEW - w) / 2, y: (CROP_VIEW - h) / 2 })
  const pos = { x: clamp(offset.x, w), y: clamp(offset.y, h) }

  const onZoom = (z) => {
    // zoom around the center of the crop window
    const c = CROP_VIEW / 2
    const k = z / zoom
    setOffset({ x: c - (c - pos.x) * k, y: c - (c - pos.y) * k })
    setZoom(z)
  }

  const onPointerDown = (e) => {
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const start = { x: e.clientX, y: e.clientY, ox: pos.x, oy: pos.y }
    const move = (ev) => setOffset({ x: start.ox + ev.clientX - start.x, y: start.oy + ev.clientY - start.y })
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
  }

  const done = () => onDone(squareDataUrl(img, -pos.x / scale, -pos.y / scale, CROP_VIEW / scale))

  return (
    <div className="pl-cropper">
      <p className="pl-hint">{t.plCropHint}</p>
      <div className="pl-crop-view" style={{ width: CROP_VIEW, height: CROP_VIEW }} onPointerDown={onPointerDown}>
        <img src={img.src} alt="" draggable={false}
          style={{ width: w, height: h, transform: `translate(${pos.x}px, ${pos.y}px)` }} />
      </div>
      <input type="range" min="1" max="3" step="0.01" value={zoom}
        onChange={e => onZoom(parseFloat(e.target.value))} className="pl-zoom" />
      <div className="pl-actions">
        <button className="pl-btn" onClick={onCancel}>{t.close}</button>
        <button className="pl-btn pl-btn-primary" onClick={done}>{t.plUseCover}</button>
      </div>
    </div>
  )
}

// Create / edit a playlist: name, cover, up to PLAYLIST_MAX tracks picked from the albums.
export function PlaylistEditor({ playlist, initialTracks, albums, loadTracks, t, onSave, onDelete, onClose, saving }) {
  const [name, setName] = useState(playlist?.name || '')
  const [cover, setCover] = useState(playlist?.cover || SAMPLE_COVERS[0])
  const [tracks, setTracks] = useState(playlist?.tracks || initialTracks || [])
  const [query, setQuery] = useState('')
  const [openAlbumId, setOpenAlbumId] = useState(null)
  const [albumTracks, setAlbumTracks] = useState({})
  const [cropImg, setCropImg] = useState(null)
  const fileRef = useRef(null)

  const full = tracks.length >= PLAYLIST_MAX
  const visibleAlbums = albums.filter(a => a.name.toLowerCase().includes(query.trim().toLowerCase()))

  const toggleAlbum = (album) => {
    if (openAlbumId === album.id) { setOpenAlbumId(null); return }
    setOpenAlbumId(album.id)
    if (!albumTracks[album.id]) {
      loadTracks(album.id).then(list => setAlbumTracks(prev => ({ ...prev, [album.id]: list })))
    }
  }

  const addTrack = (album, tr) => {
    if (full || tracks.some(x => x.id === tr.id)) return
    setTracks(prev => [...prev, { id: tr.id, title: tr.title, albumId: album.id, albumName: album.name }])
  }
  const removeTrack = (i) => setTracks(prev => prev.filter((_, j) => j !== i))
  const moveTrack = (i, d) => setTracks(prev => {
    const j = i + d
    if (j < 0 || j >= prev.length) return prev
    const next = [...prev]
    ;[next[i], next[j]] = [next[j], next[i]]
    return next
  })

  const onFile = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    const img = await loadImage(file)
    if (img.naturalWidth === img.naturalHeight) {
      setCover(squareDataUrl(img, 0, 0, img.naturalWidth))
    } else {
      setCropImg(img)
    }
  }

  // free the object URL of an image we no longer show
  useEffect(() => () => { if (cropImg) URL.revokeObjectURL(cropImg.src) }, [cropImg])

  const canSave = name.trim() && tracks.length > 0 && !saving

  return (
    <div className="pl-overlay" onClick={() => { if (!saving) onClose() }}>
      <div className="pl-dialog" onClick={e => e.stopPropagation()}>
        <h2 className="pl-dialog-title">{playlist ? t.plEdit : t.plNew}</h2>

        {cropImg ? (
          <CoverCropper img={cropImg} t={t}
            onDone={(url) => { setCover(url); setCropImg(null) }}
            onCancel={() => setCropImg(null)} />
        ) : (
          <>
            <label className="pl-label">{t.plName}</label>
            <input className="pl-input" value={name} onChange={e => setName(e.target.value)} disabled={saving} />

            <label className="pl-label">{t.plCover}</label>
            <div className="pl-covers">
              {SAMPLE_COVERS.map(c => (
                <button key={c} className={`pl-cover-choice${cover === c ? " is-on" : ""}`}
                  style={{ backgroundImage: `url(${coverUrl(c)})` }} onClick={() => setCover(c)}
                  aria-label={c} />
              ))}
              {!cover.startsWith('sample:') && (
                <button className="pl-cover-choice is-on" style={{ backgroundImage: `url(${cover})` }} aria-label="custom" />
              )}
              <button className="pl-cover-upload" onClick={() => fileRef.current.click()}>{t.plUploadCover}</button>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
            </div>

            <label className="pl-label">{t.plTracks} ({tracks.length}/{PLAYLIST_MAX})</label>
            {tracks.length === 0 ? (
              <p className="pl-hint">{t.plNoTracks}</p>
            ) : (
              <div className="pl-selected">
                {tracks.map((tr, i) => (
                  <div key={tr.id} className="pl-selected-row">
                    <span className="pl-num">{i + 1}</span>
                    <span className="pl-track-name">{tr.title}<small>{tr.albumName}</small></span>
                    <button onClick={() => moveTrack(i, -1)} disabled={i === 0} aria-label="Move up"><ArrowIcon up /></button>
                    <button onClick={() => moveTrack(i, 1)} disabled={i === tracks.length - 1} aria-label="Move down"><ArrowIcon /></button>
                    <button onClick={() => removeTrack(i)} aria-label="Remove"><CrossIcon /></button>
                  </div>
                ))}
              </div>
            )}

            <label className="pl-label">{t.plAddTracks}{full && <span className="pl-full"> {t.plFull}</span>}</label>
            <input className="pl-input" placeholder={t.plSearchAlbums} value={query} onChange={e => setQuery(e.target.value)} />
            <div className="pl-picker">
              {visibleAlbums.map(album => (
                <div key={album.id}>
                  <button className="pl-picker-album" onClick={() => toggleAlbum(album)}>
                    <span>{openAlbumId === album.id ? "▾" : "▸"}</span> {album.name}
                  </button>
                  {openAlbumId === album.id && (
                    <div className="pl-picker-tracks">
                      {albumTracks[album.id] ? albumTracks[album.id].map(tr => {
                        const added = tracks.some(x => x.id === tr.id)
                        return (
                          <button key={tr.id} className={`pl-picker-track${added ? " is-added" : ""}`}
                            onClick={() => addTrack(album, tr)} disabled={added || full}>
                            <span>{added ? "✓" : "+"}</span> {tr.title}
                          </button>
                        )
                      }) : <span className="pl-hint">{t.loading}</span>}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="pl-actions">
              {playlist && <button className="pl-btn pl-btn-danger" onClick={onDelete} disabled={saving}>{t.plDelete}</button>}
              <span style={{ flex: 1 }} />
              <button className="pl-btn" onClick={onClose} disabled={saving}>{t.close}</button>
              <button className="pl-btn pl-btn-primary" disabled={!canSave}
                onClick={() => onSave({ ...(playlist || { id: newPlaylistId() }), name: name.trim(), cover, tracks })}>
                {saving ? t.editTitlesSaving : t.editTitlesSave}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
