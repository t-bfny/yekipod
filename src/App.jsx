import { useRef, useState, useEffect, Fragment } from "react"
import { createPortal } from "react-dom"
import './App.css'
import { PlaylistEditor } from './Playlists'
import { coverUrl, PLAYLIST_MAX } from './playlistUtils'
import { ArrowIcon } from './icons'
import { AlbumTagEditor, TagManager } from './Tags'
import { ensureFolders, migrateLegacy } from './driveFolders'
import { useGoogleLogin } from '@react-oauth/google'

// Favorite marker: a bookmark, outlined when off and filled white when on.
function BookmarkIcon({ filled }) {
  return (
    <svg width="14" height="17" viewBox="0 0 20 24" fill={filled ? "#fff" : "none"}
      stroke="#fff" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M4 2h12v20l-6-4.5L4 22z" />
    </svg>
  )
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

function BackIcon() {
  return (
    <svg width="10" height="13" viewBox="0 0 10 13" fill="currentColor" style={{ flexShrink: 0 }}>
      <path d="M10 0L0 6.5 10 13V0z" />
    </svg>
  )
}

function PlayIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" fill="currentColor">
      <path d="M4 2l12 7-12 7V2z" />
    </svg>
  )
}

function VideoPlayOverlay({ onClick }) {
  return (
    <div
      onClick={onClick}
      style={{
        position: "absolute", inset: 0,
        display: "flex", alignItems: "center", justifyContent: "center",
        background: "rgba(0,0,0,0.35)", cursor: "pointer",
      }}
    >
      <div style={{
        width: "68px", height: "68px", borderRadius: "50%",
        background: "rgba(255,255,255,0.92)",
        display: "flex", alignItems: "center", justifyContent: "center",
        boxShadow: "0 4px 16px rgba(0,0,0,0.5)",
      }}>
        <svg width="26" height="26" viewBox="0 0 18 18" fill="#111" style={{ marginLeft: "3px" }}>
          <path d="M4 2l12 7-12 7V2z" />
        </svg>
      </div>
    </div>
  )
}

function YoutubePlayerWithSidebar({ embedSrc, openHref, openLabel, videoStarted, onStart, items, selectedVideoId, onSelectVideo }) {
  const videoColRef = useRef(null)
  const [videoColHeight, setVideoColHeight] = useState(null)

  useEffect(() => {
    if (!videoColRef.current) return
    const el = videoColRef.current
    const observer = new ResizeObserver(entries => setVideoColHeight(entries[0].contentRect.height))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: "16px", flexWrap: "wrap", maxWidth: "1100px" }}>
      <div ref={videoColRef} style={{ flex: "1 1 600px", minWidth: 0 }}>
        <div style={{ aspectRatio: "16 / 9", position: "relative" }}>
          <iframe
            width="100%" height="100%" src={embedSrc} frameBorder="0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
          {!videoStarted && <VideoPlayOverlay onClick={onStart} />}
        </div>
        <a
          href={openHref}
          target="_blank"
          rel="noopener noreferrer"
          style={{ display: "inline-block", marginTop: "8px", fontSize: "13px", color: "#aaa" }}
        >
          {openLabel}
        </a>
      </div>
      {items.length > 0 && (
        <div className="h-scroll" style={{ width: "280px", flexShrink: 0, overflowY: "auto", maxHeight: videoColHeight || undefined }}>
          {items.map(item => {
            const videoId = item.snippet.resourceId.videoId
            const active = videoId === selectedVideoId
            return (
              <div
                key={item.id}
                onClick={() => onSelectVideo(videoId)}
                style={{
                  display: "flex", gap: "8px", padding: "6px", borderRadius: "4px",
                  cursor: "pointer", background: active ? "rgba(255,255,255,0.1)" : "transparent",
                }}
              >
                <img src={item.snippet.thumbnails?.default?.url} alt="" style={{ width: "72px", borderRadius: "4px", flexShrink: 0 }} />
                <span className="clamp-3" title={item.snippet.title} style={{ fontSize: "12px", color: active ? "#fff" : "#ccc" }}>{item.snippet.title}</span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// White play button that appears in the middle of a cover on hover; plays from the first track.
function HoverPlay({ onPlay, label }) {
  return (
    <button
      className="hover-play"
      aria-label={label}
      onClick={(e) => { e.stopPropagation(); onPlay() }}
    >
      <svg width="16" height="16" viewBox="0 0 18 18" fill="currentColor" style={{ marginLeft: "2px" }}>
        <path d="M4 2l12 7-12 7V2z" />
      </svg>
    </button>
  )
}

function PauseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" fill="currentColor">
      <rect x="3" y="2" width="4" height="14" rx="1" />
      <rect x="11" y="2" width="4" height="14" rx="1" />
    </svg>
  )
}

function PrevIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor">
      <rect x="2" y="2" width="2" height="14" rx="1" />
      <path d="M16 2L5 9l11 7V2z" />
    </svg>
  )
}

function NextIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor">
      <rect x="14" y="2" width="2" height="14" rx="1" />
      <path d="M2 2l11 7-11 7V2z" />
    </svg>
  )
}

function VolumeIcon({ muted }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 6.5h3l4-3.5v10l-4-3.5H2v-3z" fill="currentColor" stroke="none" />
      {muted
        ? <path d="M12 6l4 4M16 6l-4 4" />
        : <path d="M12.5 5.5a4 4 0 010 7" />}
    </svg>
  )
}

function MoreIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor">
      <circle cx="9" cy="3.5" r="1.6" />
      <circle cx="9" cy="9" r="1.6" />
      <circle cx="9" cy="14.5" r="1.6" />
    </svg>
  )
}

function formatTime(s) {
  if (!s || isNaN(s)) return "0:00"
  const m = Math.floor(s / 60)
  const sec = Math.floor(s % 60).toString().padStart(2, "0")
  return `${m}:${sec}`
}

const TOKEN_KEY = 'yekipod.googleToken'
const NO_ARTWORK = `${import.meta.env.BASE_URL}balcony.jpg`

// Background themes: name shown in the menu -> image in public/
const BACKGROUNDS = { mano: 'mano.png', balcony: 'balcony.jpg' }
const BG_KEY = 'yekipod.background'
const HISTORY_KEY = 'yekipod.history'
const YOUTUBE_KEY = 'yekipod.showYoutube'
const SHELVES_KEY = 'yekipod.showTagShelves'
const SECTIONS_KEY = 'yekipod.homeSections'
const SECTION_IDS = ['favorites', 'playlists', 'tags', 'allAlbums', 'youtube']
const HISTORY_LIMIT = 300

function formatPlayedAt(ms, lang) {
  const d = new Date(ms)
  const now = new Date()
  const hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
  const sameDay = (a, b) => a.toDateString() === b.toDateString()
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1)
  if (sameDay(d, now)) return (lang === 'ja' ? '今日 ' : 'Today ') + hm
  if (sameDay(d, yesterday)) return (lang === 'ja' ? '昨日 ' : 'Yesterday ') + hm
  return `${d.getMonth() + 1}/${d.getDate()} ${hm}`
}

// True when running as an installed app (Chrome "Install" / Add to Home Screen).
function useStandalone() {
  const query = '(display-mode: standalone), (display-mode: window-controls-overlay), (display-mode: minimal-ui)'
  const [standalone, setStandalone] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const onChange = () => setStandalone(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return standalone
}

// Portable-player style "now playing" device shown in app mode.
// Old builds remembered the dragged position; it now always starts bottom-right.
localStorage.removeItem('yekipod.walkmanPos')
const canPopOut = typeof window !== 'undefined' && 'documentPictureInPicture' in window

// Portable-player style "now playing" device shown in app mode.
// pip=true renders it inside the pop-out window (Document Picture-in-Picture).
function formatClock(d) {
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
}

const METER_BARS = 18

// Split the spectrum into log-spaced bands (about 40Hz to 16kHz) so each bar
// covers a musically even slice, then return the FFT bin range for each bar.
function meterRanges(sampleRate, fftSize, count) {
  const binHz = sampleRate / fftSize
  const lo = Math.log(40), hi = Math.log(16000)
  const ranges = []
  let prev = Math.max(1, Math.floor(40 / binHz))
  for (let i = 1; i <= count; i++) {
    const edge = Math.max(prev + 1, Math.round(Math.exp(lo + (hi - lo) * i / count) / binHz))
    ranges.push([prev, edge])
    prev = edge
  }
  return ranges
}

function Walkman({ track, album, isPlaying, currentTime, duration, volume,
  onPrev, onNext, onToggle, onSeek, onVolume, onMinimize, onClose, onPop, pip, analyser, labels }) {
  const progress = duration ? (currentTime / duration) * 100 : 0
  // shuffled tracks come from many albums: show each track's own album
  const art = (track.fromShuffle ? track.image : album?.image) || NO_ARTWORK
  const albumLabel = track.fromShuffle ? track.albumName : album?.name
  const nudgeVolume = (d) => onVolume(Math.round(Math.min(1, Math.max(0, volume + d)) * 100) / 100)
  const dockRef = useRef(null)
  const meterRef = useRef(null)

  // Real spectrum meter: bar heights are written straight to the DOM every frame
  // (no React re-render). The loop runs on the window that shows the gadget, so it
  // keeps going in the pop-out even when the main window is minimized.
  useEffect(() => {
    const meter = meterRef.current
    if (!analyser || !meter) return
    const bars = Array.from(meter.children)
    const win = meter.ownerDocument.defaultView || window
    if (!isPlaying) {
      bars.forEach(b => { b.style.height = '' })
      return
    }
    const data = new Uint8Array(analyser.frequencyBinCount)
    const ranges = meterRanges(analyser.context.sampleRate, analyser.fftSize, bars.length)
    let raf = 0
    const draw = () => {
      analyser.getByteFrequencyData(data)
      ranges.forEach(([from, to], i) => {
        let peak = 0
        for (let k = from; k < to; k++) if (data[k] > peak) peak = data[k]
        bars[i].style.height = `${Math.max(8, Math.round((peak / 255) ** 1.4 * 100))}%`
      })
      raf = win.requestAnimationFrame(draw)
    }
    draw()
    return () => win.cancelAnimationFrame(raf)
  }, [analyser, isPlaying, pip])

  // Clock on the screen's status bar
  const [clock, setClock] = useState(() => formatClock(new Date()))
  useEffect(() => {
    const id = setInterval(() => setClock(formatClock(new Date())), 10_000)
    return () => clearInterval(id)
  }, [])

  // In-page position (dragged by the body). null = default bottom-right corner,
  // which is where it starts every time the app opens.
  const [pos, setPos] = useState(null)

  const onPointerDown = (e) => {
    if (pip || e.button !== 0 || window.innerWidth <= 768) return
    if (e.target.closest('button, input')) return
    const rect = dockRef.current.getBoundingClientRect()
    const dx = e.clientX - rect.left
    const dy = e.clientY - rect.top
    const el = dockRef.current
    // Capture so we keep getting moves even when the cursor leaves the app window.
    el.setPointerCapture(e.pointerId)
    const end = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', end)
      el.removeEventListener('pointercancel', end)
    }
    const move = (ev) => {
      const outside = ev.clientX < 0 || ev.clientY < 0 ||
        ev.clientX > window.innerWidth || ev.clientY > window.innerHeight
      if (outside && onPop) {
        // Dragged past the app's edge: pop out into its own desktop window.
        end()
        try { el.releasePointerCapture(ev.pointerId) } catch { /* already released */ }
        onPop()
        return
      }
      setPos({
        left: Math.min(Math.max(0, ev.clientX - dx), window.innerWidth - rect.width),
        top: Math.min(Math.max(0, ev.clientY - dy), window.innerHeight - rect.height),
      })
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', end)
    el.addEventListener('pointercancel', end)
    e.preventDefault()
  }

  // Keep a dragged device on screen when the window shrinks.
  useEffect(() => {
    if (pip) return
    const onResize = () => setPos(p => p && dockRef.current ? {
      left: Math.min(p.left, Math.max(0, window.innerWidth - dockRef.current.offsetWidth)),
      top: Math.min(p.top, Math.max(0, window.innerHeight - dockRef.current.offsetHeight)),
    } : p)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [pip])

  // In the pop-out window, scale the device to fit whatever size the window is.
  const [scale, setScale] = useState(1)
  useEffect(() => {
    if (!pip || !dockRef.current) return
    const win = dockRef.current.ownerDocument.defaultView
    const body = dockRef.current.firstChild
    const fit = () => setScale(Math.min(
      (win.innerWidth - 16) / body.offsetWidth,
      (win.innerHeight - 16) / body.offsetHeight,
    ))
    fit()
    win.addEventListener('resize', fit)
    return () => win.removeEventListener('resize', fit)
  }, [pip])

  const dockStyle = pip
    ? { transform: `scale(${scale})` }
    : pos && window.innerWidth > 768
      ? { left: pos.left, top: pos.top, right: "auto", bottom: "auto" }
      : undefined

  return (
    <div
      ref={dockRef}
      className={`wm-dock${pip ? " is-pip" : ""}${pos && !pip ? " is-placed" : ""}`}
      style={dockStyle}
      onPointerDown={onPointerDown}
    >
      <div className={`wm-body${isPlaying ? " is-playing" : ""}`}>
        {/* side hardware: volume rocker + hold switch */}
        <div className="wm-side wm-side-right">
          <button className="wm-rocker" onClick={() => nudgeVolume(0.1)} aria-label="Volume up" />
          <button className="wm-rocker" onClick={() => nudgeVolume(-0.1)} aria-label="Volume down" />
        </div>
        <div className="wm-side wm-side-left"><span className="wm-hold" /></div>

        {/* window controls along the top edge */}
        <div className="wm-topbar">
          <div className="wm-footer-group">
            <button className="wm-mini" onClick={onMinimize}>{pip ? labels.dock : labels.minimize}</button>
          </div>
          <span className="wm-speaker" aria-hidden="true" />
          <button className="wm-mini" onClick={onClose}>{labels.close}</button>
        </div>

        {/* touch screen */}
        <div className="wm-screen">
          <div className="wm-ambient" style={{ backgroundImage: `url(${art})` }} />
          <div className="wm-statusbar">
            <span className="wm-clock">{clock}</span>
            <span>VOL {Math.round(volume * 30)}</span>
          </div>

          <div className="wm-card">
            <div className="wm-cover" style={{ backgroundImage: `url(${art})` }} />
            <div className="wm-title">{track.title}</div>
            <div className="wm-album">{albumLabel || ""}</div>
            <div className="wm-touch">
              <button onClick={onPrev} aria-label="Previous"><PrevIcon /></button>
              <button className="wm-touch-main" onClick={onToggle} aria-label="Play/Pause">
                {isPlaying ? <PauseIcon /> : <PlayIcon />}
              </button>
              <button onClick={onNext} aria-label="Next"><NextIcon /></button>
            </div>
          </div>

          <div className="wm-progress">
            <input
              type="range" min="0" max={duration || 0} step="0.1" value={currentTime}
              onChange={e => onSeek(parseFloat(e.target.value))}
              className="wm-seek"
              style={{ background: `linear-gradient(to right, #ffffff ${progress}%, rgba(255,255,255,0.2) ${progress}%)` }}
            />
            <div className="wm-times">
              <span>{formatTime(currentTime)}</span>
              <span>-{formatTime(Math.max(0, duration - currentTime))}</span>
            </div>
          </div>

          <div className={`wm-meter${analyser ? ' is-live' : ''}`} ref={meterRef} aria-hidden="true">
            {Array.from({ length: METER_BARS }).map((_, i) => (
              <i key={i} style={{ animationDelay: `${(i * 137) % 600}ms`, animationDuration: `${500 + (i * 71) % 400}ms` }} />
            ))}
          </div>

          <div className="wm-home" />
          <div className="wm-glare" />
        </div>

        {/* brand centered on the bottom bezel */}
        <div className="wm-chin">
          <span className="wm-brand">yekipod</span>
        </div>
      </div>
    </div>
  )
}

// The hand-made folders yekipod used before each user got their own folder.
// Only used by the one-time copy in the menu (Move to new folder).
const LEGACY_FOLDERS = {
  music: '1c1z8Wj7ld420FVUG__qGYNN9q9X310y1',
  artwork: '1tRI2Vb4DryCfrV9hPJN8IikNON2jPfRR',
  config: '1GSuRQ7pW0T-uR3kIuCbR8ZJQNym4oj1p',
}

// Sign-in asks for Drive only. YouTube is asked for later, only by people who
// show the YouTube section.
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive'
const YOUTUBE_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly'

// Upload names tracks "01 Title.ext" in the chosen order, so a file only needs its title.
// A number the file already starts with is replaced, not doubled.
function numberedTrackName(fileName, index, total) {
  const ext = (fileName.match(/\.[^/.]+$/) || [''])[0]
  const base = fileName.slice(0, fileName.length - ext.length)
  const title = base.replace(/^\d+[\s._-]*/, '') || base
  const width = Math.max(2, String(total).length)
  return `${String(index + 1).padStart(width, '0')} ${title}${ext}`
}

function uploadFileToDrive(accessToken, file, metadata, onProgress) {
  return new Promise((resolve, reject) => {
    const boundary = 'yekipod_' + Math.random().toString(36).slice(2)
    const metadataPart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${file.type || 'application/octet-stream'}\r\n\r\n`
    const closingPart = `\r\n--${boundary}--`
    const body = new Blob([metadataPart, file, closingPart])

    const xhr = new XMLHttpRequest()
    xhr.open('POST', 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart')
    xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`)
    xhr.setRequestHeader('Content-Type', `multipart/related; boundary=${boundary}`)
    xhr.upload.onprogress = (e) => {
      if (onProgress && e.lengthComputable) onProgress(e.loaded / e.total)
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(JSON.parse(xhr.responseText))
      else reject(new Error(`Upload failed (${xhr.status})`))
    }
    xhr.onerror = () => reject(new Error('Upload network error'))
    xhr.send(body)
  })
}

function Logo({ onClick }) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}yekipod_logo_header.png`}
      className="yekipod-logo"
      style={{ cursor: "pointer" }}
      onClick={onClick}
    />
  )
}

const i18n = {
  en: {
    login: "Login with Google",
    recentlyUsed: "Favorite Albums",
    allAlbums: "All Albums",
    youTubePlaylists: "YouTube Playlists",
    youtubeConnectText: "To show your YouTube playlists, connect yekipod to YouTube.",
    youtubeConnect: "Connect YouTube",
    migrate: "Move to new folder",
    migrateSteps: [
      "Copies your albums, cover images, favorites, playlists and tags from the old Drive folders into the yekipod folder.",
      "The old folders are not changed.",
      "Click Start copying. Keep this page open until it finishes.",
      "If it stops partway, click Start copying again to continue from where it stopped.",
    ],
    migrateStart: "Start copying",
    migrateRunning: "Copying…",
    migrateAlbums: "Albums",
    migrateArtwork: "Cover images…",
    migrateConfig: "Favorites, playlists and tags…",
    migrateDone: "Done. Reloading…",
    migrateFailed: "Stopped:",
    more: "more >>",
    back: "back",
    logout: "Logout",
    favorites: "Favorites",
    history: "History",
    playFromStart: "Play from the first track",
    tags: "Tags",
    homeLayout: "Home layout",
    homeLayoutHint: "Use the arrows to change the order. Click a name to show or hide it.",
    sectionNames: { favorites: "Favorite Albums", playlists: "Playlists", tags: "Tag shelves", allAlbums: "All Albums", youtube: "YouTube Playlists" },
    tagShelves: "Tag shelves",
    tagAll: "All",
    tagAdd: "+ Tag",
    tagRemove: "Remove",
    tagCreate: "Add",
    tagNewPlaceholder: "New tag",
    tagShuffle: "Shuffle",
    tagRename: "Click to rename",
    tagDelete: "Delete",
    tagNone: "No tags yet.",
    tagManagerHint: "Click a tag name to rename it. Renaming to an existing tag merges them.",
    tagSaveFailed: "Could not save the tags",
    tagConfirmDelete: (tag) => `Delete the tag "${tag}"? It is removed from every album.`,
    playlists: "Playlists",
    plNew: "New playlist",
    plAddToPlaylist: "Add to playlist",
    plAdded: (name) => `Added to "${name}"`,
    plEdit: "Edit playlist",
    plName: "Name",
    plCover: "Cover",
    plUploadCover: "Upload",
    plCropHint: "Drag to choose the part to use. Use the slider to zoom.",
    plUseCover: "Use this",
    plTracks: "Tracks",
    plNoTracks: "Add tracks from the albums below.",
    plAddTracks: "Add tracks",
    plFull: "(up to 10 tracks)",
    plSearchAlbums: "Search albums",
    plDelete: "Delete",
    plSongs: "tracks",
    plSaveFailed: "Could not save the playlist",
    plConfirmDelete: (name) => `Delete "${name}"?`,
    howTo: "How to",
    howToSections: [
      { title: "1. Sign in", items: [
        "Click the round Google button at the top right.",
        "Allow yekipod to access Google Drive. A yekipod folder is created in your Drive, and your albums are saved there.",
        "To show your YouTube playlists, click Connect YouTube in YouTube Playlists.",
      ] },
      { title: "2. Add albums", items: [
        "Click Upload Album in the menu.",
        "Enter the album name and choose a cover image (optional) and the audio files.",
        "Track numbers are added to the file names in the order shown. Use the arrows to change the order.",
        "Click Upload.",
        "Supported formats: mp3, m4a, flac, wav, mp4.",
      ] },
      { title: "3. Play", items: [
        "Click an album, then click a track. When an album ends, the next album starts.",
        "Click the bookmark on an album to add it to Favorite Albums.",
        "YouTube Playlists shows the playlists on your YouTube account.",
        "To rename tracks, click Edit titles under the track list and enter one title per line.",
        "To make a playlist, click New playlist under Playlists, enter a name, choose a cover and add up to 10 tracks.",
        "To tag an album, open it and click + Tag under the title. Tagged albums appear on tag shelves and can be filtered in All Albums.",
        "Click Shuffle on a tag shelf to play that tag's tracks in random order.",
      ] },
      { title: "4. Install as an app", items: [
        "In Chrome, click the install icon at the right end of the address bar.",
        "In the installed app, the player appears as a gadget. Turn it on or off with Gadget view in the menu.",
        "Drag the gadget to move it. Drag it out of the window to open it in its own window.",
        "BAR switches to the bar player, DOCK returns the window to the app, STOP ends playback.",
      ] },
      { title: "5. Other settings", items: [
        "Background: switches between mano and balcony.",
        "Tags: renames, deletes, reorders and adds tags.",
        "Home layout: changes the order of the sections on the home screen and shows or hides each one.",
        "History: tracks played on this device, newest first. Click one to play it again.",
        "日本語 / English: switches the language.",
      ] },
    ],
    noHistory: "Nothing played yet.",
    clearHistory: "Clear history",
    noFavorites: "No favorites yet. Click the bookmark on an album to add it here.",
    loading: "Loading…",
    openOnYoutube: "Open on YouTube ↗",
    closePlayer: "Close player",
    showWalkman: "Gadget view",
    language: "日本語",
    portfolio: "Links",
    rights: "© All rights reserved",
    upload: "Upload Album",
    uploadAlbumName: "Album name",
    uploadArtwork: "Artwork (optional)",
    uploadTracks: "Tracks",
    uploadTracksSelected: "file(s) selected",
    uploadSubmit: "Upload",
    uploadCreatingFolder: "Creating album folder…",
    uploadingArtwork: "Uploading artwork…",
    uploadingTracks: "Uploading tracks",
    uploadComplete: "Done!",
    uploadFailed: "Upload failed",
    close: "Close",
    background: "Background",
    editTitles: "Edit titles",
    editTitlesHint: "One title per line, in track order. Saving renames the files on Google Drive (track numbers and extensions are kept).",
    editTitlesSave: "Save",
    editTitlesSaving: "Saving…",
    editTitlesFailed: "Rename failed",
    editTitlesEmpty: "Some lines are empty.",
    editTitlesCountMismatch: (got, want) => `${got} lines for ${want} tracks. Make them match.`,
    walkman: "Gadget view",
    show: "Show",
    hide: "Hide",
    walkmanOn: "On",
    walkmanOff: "Off",
    minimize: "BAR",
    stop: "STOP",
    dock: "DOCK",
  },
  ja: {
    login: "Googleでログイン",
    recentlyUsed: "よく使うアルバム",
    allAlbums: "すべてのアルバム",
    youTubePlaylists: "YouTube再生リスト",
    youtubeConnectText: "YouTubeの再生リストを表示するには、YouTubeと連携します。",
    youtubeConnect: "YouTubeと連携",
    migrate: "新しいフォルダへ移行",
    migrateSteps: [
      "今までのDriveフォルダにあるアルバム、ジャケット画像、お気に入り、プレイリスト、タグを、yekipodフォルダにコピーします。",
      "元のフォルダは変更しません。",
      "「コピーを開始」をクリックします。終わるまでこの画面を開いたままにします。",
      "途中で止まった場合は、もう一度「コピーを開始」をクリックします。続きからコピーします。",
    ],
    migrateStart: "コピーを開始",
    migrateRunning: "コピー中…",
    migrateAlbums: "アルバム",
    migrateArtwork: "ジャケット画像…",
    migrateConfig: "お気に入り・プレイリスト・タグ…",
    migrateDone: "完了しました。再読み込みします…",
    migrateFailed: "停止しました:",
    more: "more >>",
    back: "戻る",
    logout: "ログアウト",
    favorites: "お気に入り",
    history: "再生履歴",
    playFromStart: "先頭から再生",
    tags: "タグ",
    homeLayout: "棚の並び",
    homeLayoutHint: "矢印で順番を入れ替えます。名前をクリックすると表示・非表示を切り替えます。",
    sectionNames: { favorites: "よく使うアルバム", playlists: "プレイリスト", tags: "タグの棚", allAlbums: "すべてのアルバム", youtube: "YouTube再生リスト" },
    tagShelves: "タグの棚",
    tagAll: "すべて",
    tagAdd: "＋ タグ",
    tagRemove: "外す",
    tagCreate: "追加",
    tagNewPlaceholder: "新しいタグ",
    tagShuffle: "シャッフル再生",
    tagRename: "クリックで名前を変更",
    tagDelete: "削除",
    tagNone: "まだタグがありません。",
    tagManagerHint: "タグ名をクリックすると名前を変更できます。既存のタグと同じ名前にすると1つにまとまります。",
    tagSaveFailed: "タグを保存できませんでした",
    tagConfirmDelete: (tag) => `タグ「${tag}」を削除しますか？すべてのアルバムから外れます。`,
    playlists: "プレイリスト",
    plNew: "新しいプレイリスト",
    plAddToPlaylist: "プレイリストに追加",
    plAdded: (name) => `「${name}」に追加しました`,
    plEdit: "プレイリストを編集",
    plName: "名前",
    plCover: "ジャケット",
    plUploadCover: "アップロード",
    plCropHint: "ドラッグで使う部分を選び、スライダーで拡大します。",
    plUseCover: "この範囲を使う",
    plTracks: "曲",
    plNoTracks: "下のアルバムから曲を追加します。",
    plAddTracks: "曲を追加",
    plFull: "（最大10曲）",
    plSearchAlbums: "アルバムを検索",
    plDelete: "削除",
    plSongs: "曲",
    plSaveFailed: "プレイリストを保存できませんでした",
    plConfirmDelete: (name) => `「${name}」を削除しますか？`,
    howTo: "使い方",
    howToSections: [
      { title: "1. ログイン", items: [
        "右上の丸いGoogleボタンをクリックします。",
        "yekipodがGoogle Driveにアクセスすることを許可します。Driveに「yekipod」フォルダが作られ、アルバムはそこに保存されます。",
        "YouTubeの再生リストを表示するには、「YouTube再生リスト」の「YouTubeと連携」をクリックします。",
      ] },
      { title: "2. アルバムを追加する", items: [
        "メニューの「アルバムをアップロード」をクリックします。",
        "アルバム名を入力し、ジャケット画像（任意）と音源ファイルを選びます。",
        "ファイル名には、表示された順に曲番号が付きます。順番は矢印で入れ替えられます。",
        "「アップロード」をクリックします。",
        "対応形式: mp3、m4a、flac、wav、mp4。",
      ] },
      { title: "3. 再生する", items: [
        "アルバムをクリックし、曲をクリックします。アルバムの最後まで再生すると、次のアルバムに進みます。",
        "アルバムのしおりマークをクリックすると「よく使うアルバム」に追加されます。",
        "「YouTube再生リスト」には、YouTubeアカウントの再生リストが表示されます。",
        "曲名を変えるときは、曲一覧の下の「曲名を編集」をクリックし、1行に1曲ずつ入力します。",
        "プレイリストを作るときは、「プレイリスト」の「新しいプレイリスト」をクリックし、名前・ジャケット・曲（最大10曲）を選びます。",
        "アルバムにタグを付けるときは、アルバムを開き、タイトルの下の「＋ タグ」をクリックします。タグを付けたアルバムは、タグの棚に並び、「すべてのアルバム」で絞り込めます。",
        "タグの棚の「シャッフル再生」をクリックすると、そのタグの曲をランダムに再生します。",
      ] },
      { title: "4. アプリとしてインストールする", items: [
        "Chromeのアドレスバー右端のインストールボタンをクリックします。",
        "インストールしたアプリでは、プレーヤーがガジェット表示になります。メニューの「ガジェット表示」でオン・オフを切り替えます。",
        "ガジェットはドラッグで移動します。ウィンドウの外へドラッグすると、別ウィンドウで開きます。",
        "BAR で再生バー表示、DOCK で別ウィンドウをアプリに戻し、STOP で再生を止めます。",
      ] },
      { title: "5. そのほかの設定", items: [
        "背景: mano と balcony を切り替えます。",
        "タグ: タグの名前の変更・削除・並べ替え・追加をします。",
        "棚の並び: トップ画面の各欄の順番と、表示・非表示を切り替えます。",
        "再生履歴: この端末で再生した曲が新しい順に表示されます。クリックすると再生します。",
        "English / 日本語: 表示言語を切り替えます。",
      ] },
    ],
    noHistory: "まだ再生した曲がありません。",
    clearHistory: "履歴を消す",
    noFavorites: "まだお気に入りがありません。アルバムのしおりマークをクリックすると追加されます。",
    loading: "読み込み中…",
    openOnYoutube: "YouTubeで開く ↗",
    closePlayer: "プレーヤーを閉じる",
    showWalkman: "ガジェット表示にする",
    language: "English",
    portfolio: "Links",
    rights: "© All rights reserved",
    upload: "アルバムをアップロード",
    uploadAlbumName: "アルバム名",
    uploadArtwork: "ジャケット(任意)",
    uploadTracks: "音源ファイル",
    uploadTracksSelected: "件選択中",
    uploadSubmit: "アップロード",
    uploadCreatingFolder: "アルバムフォルダを作成中…",
    uploadingArtwork: "ジャケットをアップロード中…",
    uploadingTracks: "曲をアップロード中",
    uploadComplete: "完了しました！",
    uploadFailed: "アップロードに失敗しました",
    close: "閉じる",
    background: "背景",
    editTitles: "曲名を編集",
    editTitlesHint: "1行に1曲、曲順どおりに書いてください。保存するとGoogle Drive上のファイル名が書き換わります(先頭の番号と拡張子はそのまま残ります)。",
    editTitlesSave: "保存",
    editTitlesSaving: "保存中…",
    editTitlesFailed: "書き換えに失敗しました",
    editTitlesEmpty: "空の行があります。",
    editTitlesCountMismatch: (got, want) => `${got}行ありますが曲は${want}曲です。数を合わせてください。`,
    walkman: "ガジェット表示",
    show: "表示",
    hide: "非表示",
    walkmanOn: "オン",
    walkmanOff: "オフ",
    minimize: "BAR",
    stop: "STOP",
    dock: "DOCK",
  }
}

export default function App() {
  // Google access tokens live ~1 hour; keep it across reloads until it expires.
  const readSavedToken = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(TOKEN_KEY))
      if (saved && saved.expiresAt > Date.now() + 60_000) return saved
    } catch { /* ignore broken value */ }
    localStorage.removeItem(TOKEN_KEY)
    return null
  }
  const [accessToken, setAccessToken] = useState(() => readSavedToken()?.token || null)
  // Scopes the user granted (space separated). Tokens saved before this was
  // stored were always granted Drive and YouTube.
  const [grantedScopes, setGrantedScopes] = useState(() => {
    const saved = readSavedToken()
    return saved ? (saved.scope ?? `${DRIVE_SCOPE} ${YOUTUBE_SCOPE}`) : ''
  })
  const saveToken = (token, expiresInSec, scope = '') => {
    if (token) {
      localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, scope, expiresAt: Date.now() + expiresInSec * 1000 }))
    } else {
      localStorage.removeItem(TOKEN_KEY)
    }
    setGrantedScopes(token ? scope : '')
    setAccessToken(token)
  }
  const hasYoutube = grantedScopes.split(' ').includes(YOUTUBE_SCOPE)
  // Log out by itself right when the token expires, instead of failing API calls.
  useEffect(() => {
    if (!accessToken) return
    let saved = null
    try { saved = JSON.parse(localStorage.getItem(TOKEN_KEY)) } catch { /* ignore */ }
    if (!saved) return
    const id = setTimeout(() => saveToken(null), Math.max(0, saved.expiresAt - Date.now()))
    return () => clearTimeout(id)
  }, [accessToken])
  const [lang, setLang] = useState("en")
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerView, setDrawerView] = useState("menu") // "menu" | "favorites"
  const t = i18n[lang]
  const standalone = useStandalone()
  // null = follow app/browser automatically (on when installed), true/false = user override
  const [walkmanPref, setWalkmanPref] = useState(() => {
    const v = localStorage.getItem('yekipod.walkman')
    return v === null ? null : v === '1'
  })
  const walkmanMode = walkmanPref === null ? standalone : walkmanPref
  // Pop-out window (Document Picture-in-Picture) holding the Walkman
  const [pipWin, setPipWin] = useState(null)
  const openPopOut = async () => {
    if (!canPopOut || pipWin) return
    let w
    try {
      w = await window.documentPictureInPicture.requestWindow({ width: 310, height: 540 })
    } catch (err) {
      console.warn('Pop-out window was refused:', err)
      return
    }
    for (const sheet of document.styleSheets) {
      try {
        const style = w.document.createElement('style')
        style.textContent = [...sheet.cssRules].map(r => r.cssText).join('\n')
        w.document.head.appendChild(style)
      } catch {
        // cross-origin sheet (Google Fonts): link it instead
        if (sheet.href) {
          const link = w.document.createElement('link')
          link.rel = 'stylesheet'
          link.href = sheet.href
          w.document.head.appendChild(link)
        }
      }
    }
    w.document.title = 'yekipod'
    w.document.documentElement.classList.add('wm-pip-doc')
    w.addEventListener('pagehide', () => setPipWin(null))
    setPipWin(w)
  }
  const closePopOut = () => pipWin?.close()

  const [background, setBackground] = useState(() => {
    const v = localStorage.getItem(BG_KEY)
    return v in BACKGROUNDS ? v : 'mano'
  })
  const cycleBackground = () => {
    const names = Object.keys(BACKGROUNDS)
    const next = names[(names.indexOf(background) + 1) % names.length]
    setBackground(next)
    localStorage.setItem(BG_KEY, next)
  }

  // Play history (kept on this device), newest first
  const [history, setHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [] } catch { return [] }
  })
  const updateHistory = (fn) => setHistory(prev => {
    const next = fn(prev)
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next))
    return next
  })

  // Whether the YouTube Playlists section is shown
  // Home sections: order and visibility, chosen in the menu. [{ id, visible }]
  const [sections, setSections] = useState(() => {
    let saved = null
    try { saved = JSON.parse(localStorage.getItem(SECTIONS_KEY)) } catch { /* ignore */ }
    const list = Array.isArray(saved)
      ? saved.filter(x => SECTION_IDS.includes(x?.id))
      : SECTION_IDS.map(id => ({
        id,
        // carry over the older separate switches
        visible: id === 'youtube' ? localStorage.getItem(YOUTUBE_KEY) !== '0'
          : id === 'tags' ? localStorage.getItem(SHELVES_KEY) !== '0'
            : true,
      }))
    for (const id of SECTION_IDS) if (!list.some(x => x.id === id)) list.push({ id, visible: true })
    return list
  })
  const saveSections = (next) => {
    setSections(next)
    localStorage.setItem(SECTIONS_KEY, JSON.stringify(next))
  }
  const visibleSections = sections.filter(x => x.visible).map(x => x.id)
  const showYoutube = visibleSections.includes('youtube')
  const toggleSection = (id) => {
    const next = sections.map(x => x.id === id ? { ...x, visible: !x.visible } : x)
    saveSections(next)
    if (id === 'youtube' && next.find(x => x.id === id).visible && accessToken && !hasYoutube) connectYoutube()
    if (id === 'youtube' && !next.find(x => x.id === id).visible) {
      setSelectedPlaylist(null)
      setSelectedVideoId(null)
      setVideoStarted(false)
      setListView(v => v === 'youtube' ? null : v)
    }
  }
  const moveSection = (i, d) => {
    const j = i + d
    if (j < 0 || j >= sections.length) return
    const next = [...sections]
    ;[next[i], next[j]] = [next[j], next[i]]
    saveSections(next)
  }

  const setWalkman = (on) => {
    setWalkmanPref(on)
    localStorage.setItem('yekipod.walkman', on ? '1' : '0')
  }

  const onToken = (response) =>
    saveToken(response.access_token, Number(response.expires_in) || 3600, response.scope || '')
  const login = useGoogleLogin({ onSuccess: onToken, scope: DRIVE_SCOPE })
  // Adds YouTube to the current sign-in (Google keeps the Drive permission too).
  const connectYoutube = useGoogleLogin({ onSuccess: onToken, scope: YOUTUBE_SCOPE, include_granted_scopes: true })

  // The signed-in user's own yekipod folders: { root, music, artwork, config }
  const [folders, setFolders] = useState(null)
  const [foldersError, setFoldersError] = useState('')
  useEffect(() => {
    setFolders(null)
    setFoldersError('')
    if (!accessToken) return
    let alive = true
    ensureFolders(accessToken)
      .then(f => { if (alive) setFolders(f) })
      .catch(err => { if (alive) setFoldersError(err.message) })
    return () => { alive = false }
  }, [accessToken])

  // One-time copy from the old hand-made folders into the user's yekipod folder.
  const [migration, setMigration] = useState(null) // null | { running, text, error }
  const runMigration = async () => {
    if (!folders || migration?.running) return
    setMigration({ running: true, text: '' })
    try {
      const res = await migrateLegacy(accessToken, folders, LEGACY_FOLDERS, p => setMigration({
        running: true,
        text: p.step === 'albums' ? `${t.migrateAlbums} ${p.done + 1}/${p.total} ${p.name}`
          : p.step === 'artwork' ? t.migrateArtwork : t.migrateConfig,
      }))
      // play history lives on this device: point it at the copies too
      updateHistory(prev => prev.map(e => ({
        ...e,
        trackId: res.trackMap[e.trackId] || e.trackId,
        albumId: res.albumMap[e.albumId] || e.albumId,
      })))
      setMigration({ running: false, done: true, text: t.migrateDone })
      setTimeout(() => window.location.reload(), 1500)
    } catch (err) {
      setMigration({ running: false, error: err.message })
    }
  }

  const [selectedAlbum, setSelectedAlbum] = useState(null)
  const favoriteSliderRef = useRef(null)
  const youtubeSliderRef = useRef(null)
  const [currentTrack, setCurrentTrack] = useState(null)
  const audioRef = useRef(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [volume, setVolume] = useState(1)
  const [prevVolume, setPrevVolume] = useState(1)
  const [showVolumeSlider, setShowVolumeSlider] = useState(false)
  const [showTrackMenu, setShowTrackMenu] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [currentAlbum, setCurrentAlbum] = useState(null)
  const [driveAlbums, setDriveAlbums] = useState([])
  const [favoritesFileId, setFavoritesFileId] = useState(null)
  const [favoriteIds, setFavoriteIds] = useState([])
  const [playlists, setPlaylists] = useState([])
  const [selectedPlaylist, setSelectedPlaylist] = useState(null)
  const [embedError, setEmbedError] = useState(false)
  const [listView, setListView] = useState(null) // null | 'recent' | 'all' | 'youtube'
  const [expandedAlbumIds, setExpandedAlbumIds] = useState(new Set())
  const [listTracksCache, setListTracksCache] = useState({})
  const [expandedPlaylistIds, setExpandedPlaylistIds] = useState(new Set())
  const [playlistItemsCache, setPlaylistItemsCache] = useState({})
  const [selectedVideoId, setSelectedVideoId] = useState(null)
  const [videoStarted, setVideoStarted] = useState(false)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploadAlbumName, setUploadAlbumName] = useState('')
  const [uploadArtworkFile, setUploadArtworkFile] = useState(null)
  const [uploadTrackFiles, setUploadTrackFiles] = useState([])
  const [uploading, setUploading] = useState(false)
  const [uploadStatus, setUploadStatus] = useState('')
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadErrorMsg, setUploadErrorMsg] = useState('')
  const [albumSortDesc, setAlbumSortDesc] = useState(false)

  // Logged out (button or token expiry): drop everything loaded with the old login.
  useEffect(() => {
    if (accessToken) return
    setDriveAlbums([])
    setFavoriteIds([])
    setFavoritesFileId(null)
    setPlaylists([])
    setPlaylistItemsCache({})
    setSelectedPlaylist(null)
    setSelectedVideoId(null)
    setVideoStarted(false)
    setListTracksCache({})
    setUserPlaylists([])
    setPlaylistsFileId(null)
    setTagsData({ order: [], albums: {} })
    setTagsFileId(null)
    setTagFilter(null)
    setOpenPlaylistId(null)
  }, [accessToken])

  const fetchAllPlaylists = async () => {
    let all = []
    let nextPageToken = ''
    do {
      const res = await fetch(
        `https://www.googleapis.com/youtube/v3/playlists?part=snippet&mine=true&maxResults=25&pageToken=${nextPageToken}`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`
          }
        }
      )
      const data = await res.json()
      all = [...all, ...(data.items || [])]
      nextPageToken = data.nextPageToken
    } while (nextPageToken)
    setPlaylists(all)
  }

  useEffect(() => {
    if (!accessToken || !showYoutube || !hasYoutube) return
    fetchAllPlaylists()
  }, [accessToken, showYoutube, hasYoutube])

  // Smartphone-style momentum scrolling for mouse wheel input: wheel ticks
  // build up velocity (acceleration while actively scrolling) which then
  // decays each frame after input stops (deceleration/glide).
  useEffect(() => {
    let velocity = 0
    let rafId = null

    const isInsideScrollable = (target) => {
      let el = target
      while (el && el !== document.body) {
        const style = getComputedStyle(el)
        if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && el.scrollHeight > el.clientHeight) return true
        if ((style.overflowX === 'auto' || style.overflowX === 'scroll') && el.scrollWidth > el.clientWidth) return true
        el = el.parentElement
      }
      return false
    }

    const step = () => {
      if (Math.abs(velocity) < 0.5) {
        velocity = 0
        rafId = null
        return
      }
      window.scrollBy(0, velocity)
      velocity *= 0.92
      rafId = requestAnimationFrame(step)
    }

    const onWheel = (e) => {
      if (e.target.tagName === 'IFRAME' || isInsideScrollable(e.target)) return
      e.preventDefault()
      velocity += e.deltaY
      velocity = Math.max(-100, Math.min(100, velocity))
      if (!rafId) rafId = requestAnimationFrame(step)
    }

    window.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      window.removeEventListener('wheel', onWheel)
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [])

  const fetchPlaylistItems = async (playlistId) => {
    let all = []
    let nextPageToken = ''
    do {
      const res = await fetch(
        `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${playlistId}&maxResults=50&pageToken=${nextPageToken}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      )
      const data = await res.json()
      all = [...all, ...(data.items || [])]
      nextPageToken = data.nextPageToken
    } while (nextPageToken)
    return all
  }

  const ensurePlaylistItemsLoaded = (playlistId) => {
    if (!playlistItemsCache[playlistId]) {
      fetchPlaylistItems(playlistId).then(items =>
        setPlaylistItemsCache(prev => ({ ...prev, [playlistId]: items }))
      )
    }
  }

  const toggleExpandPlaylist = (pl) => {
    setExpandedPlaylistIds(prev => {
      const next = new Set(prev)
      next.has(pl.id) ? next.delete(pl.id) : next.add(pl.id)
      return next
    })
    ensurePlaylistItemsLoaded(pl.id)
  }

  const playVideo = (playlistId, videoId) => {
    setSelectedPlaylist(playlistId)
    setSelectedVideoId(videoId)
    setEmbedError(false)
    setVideoStarted(false)
  }

  const fetchAlbumTracks = (albumId) =>
    fetch(`https://www.googleapis.com/drive/v3/files?q='${albumId}'+in+parents+and+trashed=false&fields=files(id,name)&orderBy=name`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    })
      .then(res => res.json())
      .then(data => data.files
        .filter(f => f.name.match(/\.(mp3|flac|m4a|wav|mp4)$/i))
        .map((f, i) => ({
          number: i + 1,
          title: f.name.replace(/^\d+[\s._-]*/, '').replace(/\.[^/.]+$/, ''),
          src: `https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`,
          id: f.id,
          fileName: f.name,
        })))

  // Rename track files on Drive from a pasted list (one title per line, in track order).
  // Keeps each file's leading track number and its extension.
  const [editTitlesOpen, setEditTitlesOpen] = useState(false)
  const [editTitlesText, setEditTitlesText] = useState('')
  const [savingTitles, setSavingTitles] = useState(false)
  const [editTitlesError, setEditTitlesError] = useState('')

  const openEditTitles = () => {
    setEditTitlesText((selectedAlbum.tracks || []).map(tr => tr.title).join('\n'))
    setEditTitlesError('')
    setEditTitlesOpen(true)
  }

  const saveTitles = async () => {
    const album = selectedAlbum
    const tracks = album.tracks || []
    const lines = editTitlesText.split(/\r?\n/).map(l => l.trim())
    while (lines.length && lines[lines.length - 1] === '') lines.pop()
    if (lines.length !== tracks.length) {
      setEditTitlesError(t.editTitlesCountMismatch(lines.length, tracks.length))
      return
    }
    if (lines.some(l => l === '')) {
      setEditTitlesError(t.editTitlesEmpty)
      return
    }
    setSavingTitles(true)
    setEditTitlesError('')
    try {
      for (let i = 0; i < tracks.length; i++) {
        const tr = tracks[i]
        if (lines[i] === tr.title) continue
        const prefix = (tr.fileName.match(/^\d+[\s._-]*/) || [''])[0]
        const ext = (tr.fileName.match(/\.[^/.]+$/) || [''])[0]
        const newName = `${prefix}${lines[i].replace(/[\\/]/g, '-')}${ext}`
        const res = await fetch(`https://www.googleapis.com/drive/v3/files/${tr.id}`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: newName }),
        })
        if (!res.ok) throw new Error(`${tr.title}: ${res.status}`)
      }
      const fresh = await fetchAlbumTracks(album.id)
      setSelectedAlbum(prev => prev && prev.id === album.id ? { ...prev, tracks: fresh } : prev)
      setCurrentAlbum(prev => prev && prev.id === album.id ? { ...prev, tracks: fresh } : prev)
      setListTracksCache(prev => prev[album.id] ? { ...prev, [album.id]: fresh } : prev)
      setCurrentTrack(prev => {
        const match = prev && fresh.find(tr => tr.id === prev.id)
        return match ? { ...prev, title: match.title } : prev
      })
      setEditTitlesOpen(false)
    } catch (err) {
      setEditTitlesError(`${t.editTitlesFailed}: ${err.message}`)
    } finally {
      setSavingTitles(false)
    }
  }

  const selectAlbum = (album) => {
    setSelectedAlbum(album)
    window.scrollTo(0, 0)
    fetchAlbumTracks(album.id).then(tracks => setSelectedAlbum(prev => ({ ...prev, tracks })))
  }

  const toggleExpandAlbum = (album) => {
    setExpandedAlbumIds(prev => {
      const next = new Set(prev)
      next.has(album.id) ? next.delete(album.id) : next.add(album.id)
      return next
    })
    if (!listTracksCache[album.id]) {
      fetchAlbumTracks(album.id).then(tracks =>
        setListTracksCache(prev => ({ ...prev, [album.id]: tracks }))
      )
    }
  }

  // ----- Playlists (saved as playlists.json in the Drive config folder) -----
  const [userPlaylists, setUserPlaylists] = useState([])
  const [playlistsFileId, setPlaylistsFileId] = useState(null)
  const [openPlaylistId, setOpenPlaylistId] = useState(null)
  const [playlistEditor, setPlaylistEditor] = useState(null) // null | { playlist: object|null }
  const [savingPlaylist, setSavingPlaylist] = useState(false)
  const openPlaylist = userPlaylists.find(p => p.id === openPlaylistId) || null

  useEffect(() => {
    if (!accessToken || !folders) return
    const headers = { Authorization: `Bearer ${accessToken}` }
    fetch(`https://www.googleapis.com/drive/v3/files?q='${folders.config}'+in+parents+and+name='playlists.json'+and+trashed=false&fields=files(id,name)`, { headers })
      .then(res => res.json())
      .then(async data => {
        if (data.files?.length) {
          setPlaylistsFileId(data.files[0].id)
          const list = await fetch(`https://www.googleapis.com/drive/v3/files/${data.files[0].id}?alt=media`, { headers }).then(r => r.json())
          setUserPlaylists(Array.isArray(list) ? list : [])
        } else {
          const file = await uploadFileToDrive(accessToken, new Blob(['[]'], { type: 'application/json' }),
            { name: 'playlists.json', parents: [folders.config], mimeType: 'application/json' })
          setPlaylistsFileId(file.id)
          setUserPlaylists([])
        }
      })
      .catch(err => console.warn('playlists load failed', err))
  }, [accessToken, folders])

  const persistPlaylists = async (list) => {
    if (!playlistsFileId) throw new Error('playlists.json is not loaded yet')
    const res = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${playlistsFileId}?uploadType=media`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(list),
    })
    if (!res.ok) throw new Error(`save failed (${res.status})`)
    setUserPlaylists(list)
  }

  const savePlaylist = async (pl) => {
    setSavingPlaylist(true)
    try {
      const exists = userPlaylists.some(p => p.id === pl.id)
      await persistPlaylists(exists ? userPlaylists.map(p => p.id === pl.id ? pl : p) : [...userPlaylists, pl])
      setPlaylistEditor(null)
      setOpenPlaylistId(pl.id)
      setSelectedAlbum(null)
      setListView(null)
      window.scrollTo(0, 0)
    } catch (err) {
      alert(`${t.plSaveFailed}: ${err.message}`)
    } finally {
      setSavingPlaylist(false)
    }
  }

  const deletePlaylist = async (pl) => {
    if (!window.confirm(t.plConfirmDelete(pl.name))) return
    setSavingPlaylist(true)
    try {
      await persistPlaylists(userPlaylists.filter(p => p.id !== pl.id))
      setPlaylistEditor(null)
      setOpenPlaylistId(null)
    } catch (err) {
      alert(`${t.plSaveFailed}: ${err.message}`)
    } finally {
      setSavingPlaylist(false)
    }
  }

  // Tracks of an album, cached for the playlist picker and the album lists.
  const loadTracksCached = (albumId) => listTracksCache[albumId]
    ? Promise.resolve(listTracksCache[albumId])
    : fetchAlbumTracks(albumId).then(list => {
      setListTracksCache(prev => ({ ...prev, [albumId]: list }))
      return list
    })

  // ----- "Add to playlist" from the bar's ⋮ menu -----
  const [trackMenuView, setTrackMenuView] = useState("main") // "main" | "playlists"
  const [toast, setToast] = useState('')
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(''), 2200)
    return () => clearTimeout(id)
  }, [toast])

  // The playing track as a playlist entry (its own album, not a playlist or shuffle).
  const currentTrackEntry = () => {
    const fromAlbum = currentAlbum && !currentAlbum.isPlaylist && !currentAlbum.isShuffle
    return {
      id: currentTrack.id,
      title: currentTrack.title,
      albumId: currentTrack.albumId || (fromAlbum ? currentAlbum.id : null),
      albumName: currentTrack.albumName || (fromAlbum ? currentAlbum.name : ''),
    }
  }

  const addCurrentTrackToPlaylist = async (pl) => {
    if (!currentTrack || pl.tracks.some(tr => tr.id === currentTrack.id) || pl.tracks.length >= PLAYLIST_MAX) return
    setShowTrackMenu(false)
    try {
      await persistPlaylists(userPlaylists.map(p => p.id === pl.id ? { ...p, tracks: [...p.tracks, currentTrackEntry()] } : p))
      setToast(t.plAdded(pl.name))
    } catch (err) {
      setToast(`${t.plSaveFailed}: ${err.message}`)
    }
  }

  // Play an album from its first track (cover hover button).
  const playAlbumFromStart = async (album) => {
    const tracks = await loadTracksCached(album.id).catch(() => [])
    if (!tracks.length) return
    setCurrentAlbum({ ...album, tracks })
    playTrack(tracks[0])
  }

  // A playlist plays like an album whose tracks come from several albums.
  const playPlaylist = (pl, index) => {
    const tracks = pl.tracks.map((tr, i) => ({
      number: i + 1,
      title: tr.title,
      src: `https://www.googleapis.com/drive/v3/files/${tr.id}?alt=media`,
      id: tr.id,
      albumId: tr.albumId,
      albumName: tr.albumName,
    }))
    setCurrentAlbum({ id: `playlist:${pl.id}`, name: pl.name, image: coverUrl(pl.cover), tracks, isPlaylist: true })
    playTrack(tracks[index])
  }

  // ----- Genre tags (tags.json in the Drive config folder) -----
  // { order: [tag, ...], albums: { albumId: [tag, ...] } }
  const [tagsData, setTagsData] = useState({ order: [], albums: {} })
  const [tagsFileId, setTagsFileId] = useState(null)
  const [tagFilter, setTagFilter] = useState(null)

  useEffect(() => {
    if (!accessToken || !folders) return
    const headers = { Authorization: `Bearer ${accessToken}` }
    fetch(`https://www.googleapis.com/drive/v3/files?q='${folders.config}'+in+parents+and+name='tags.json'+and+trashed=false&fields=files(id,name)`, { headers })
      .then(res => res.json())
      .then(async data => {
        if (data.files?.length) {
          setTagsFileId(data.files[0].id)
          const saved = await fetch(`https://www.googleapis.com/drive/v3/files/${data.files[0].id}?alt=media`, { headers }).then(r => r.json())
          setTagsData({ order: saved?.order || [], albums: saved?.albums || {} })
        } else {
          const empty = { order: [], albums: {} }
          const file = await uploadFileToDrive(accessToken, new Blob([JSON.stringify(empty)], { type: 'application/json' }),
            { name: 'tags.json', parents: [folders.config], mimeType: 'application/json' })
          setTagsFileId(file.id)
          setTagsData(empty)
        }
      })
      .catch(err => console.warn('tags load failed', err))
  }, [accessToken, folders])

  const persistTags = async (next) => {
    const prev = tagsData
    setTagsData(next) // show right away; roll back if Drive refuses
    try {
      if (!tagsFileId) throw new Error('tags.json is not loaded yet')
      const res = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${tagsFileId}?uploadType=media`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      })
      if (!res.ok) throw new Error(`save failed (${res.status})`)
    } catch (err) {
      setTagsData(prev)
      alert(`${t.tagSaveFailed}: ${err.message}`)
    }
  }

  const albumTags = (albumId) => tagsData.albums[albumId] || []
  const tagCounts = tagsData.order.reduce((acc, tag) => {
    acc[tag] = driveAlbums.filter(a => albumTags(a.id).includes(tag)).length
    return acc
  }, {})

  const setAlbumTags = (albumId, list) => {
    const order = [...tagsData.order, ...list.filter(tag => !tagsData.order.includes(tag))]
    const albums = { ...tagsData.albums }
    if (list.length) albums[albumId] = list
    else delete albums[albumId]
    persistTags({ order, albums })
  }

  const addTag = (name) => {
    if (tagsData.order.includes(name)) return
    persistTags({ ...tagsData, order: [...tagsData.order, name] })
  }

  const renameTag = (from, to) => {
    const order = tagsData.order.includes(to)
      ? tagsData.order.filter(tag => tag !== from) // merge into the existing tag
      : tagsData.order.map(tag => tag === from ? to : tag)
    const albums = {}
    for (const [id, list] of Object.entries(tagsData.albums)) {
      albums[id] = [...new Set(list.map(tag => tag === from ? to : tag))]
    }
    if (tagFilter === from) setTagFilter(to)
    persistTags({ order, albums })
  }

  const deleteTag = (tag) => {
    if (!window.confirm(t.tagConfirmDelete(tag))) return
    const albums = {}
    for (const [id, list] of Object.entries(tagsData.albums)) {
      const rest = list.filter(x => x !== tag)
      if (rest.length) albums[id] = rest
    }
    if (tagFilter === tag) setTagFilter(null)
    persistTags({ order: tagsData.order.filter(x => x !== tag), albums })
  }

  const moveTag = (i, d) => {
    const j = i + d
    if (j < 0 || j >= tagsData.order.length) return
    const order = [...tagsData.order]
    ;[order[i], order[j]] = [order[j], order[i]]
    persistTags({ ...tagsData, order })
  }

  // Shuffle every track of the albums that carry this tag.
  const shuffleTag = async (tag) => {
    const albums = driveAlbums.filter(a => albumTags(a.id).includes(tag))
    if (!albums.length) return
    const lists = await Promise.all(albums.map(a => loadTracksCached(a.id).catch(() => [])))
    const pool = lists.flatMap((list, k) => list.map(tr => ({
      ...tr, albumId: albums[k].id, albumName: albums[k].name, image: albums[k].image, fromShuffle: true,
    })))
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[pool[i], pool[j]] = [pool[j], pool[i]]
    }
    if (!pool.length) return
    const tracks = pool.map((tr, i) => ({ ...tr, number: i + 1 }))
    setCurrentAlbum({ id: `tag:${tag}`, name: `#${tag}`, image: null, tracks, isShuffle: true })
    playTrack(tracks[0])
  }

  const toggleFavorite = (albumId) => {
    const newIds = favoriteIds.includes(albumId)
      ? favoriteIds.filter(id => id !== albumId)
      : [...favoriteIds, albumId]
    setFavoriteIds(newIds)
    fetch(`https://www.googleapis.com/upload/drive/v3/files/${favoritesFileId}?uploadType=media`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(newIds)
    }).then(res => res.json()).then(data => console.log('favorites保存:', data))
  }

  const moveUploadTrack = (index, delta) => setUploadTrackFiles(prev => {
    const next = [...prev]
    const target = index + delta
    if (target < 0 || target >= next.length) return prev
    ;[next[index], next[target]] = [next[target], next[index]]
    return next
  })

  const uploadNewAlbum = async () => {
    const name = uploadAlbumName.trim()
    if (!name || uploadTrackFiles.length === 0 || !folders) return

    setUploading(true)
    setUploadErrorMsg('')
    try {
      setUploadStatus(t.uploadCreatingFolder)
      const folderRes = await fetch('https://www.googleapis.com/drive/v3/files', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name,
          mimeType: 'application/vnd.google-apps.folder',
          parents: [folders.music],
        }),
      })
      const folder = await folderRes.json()
      if (!folder.id) throw new Error(folder.error?.message || 'Folder creation failed')

      if (uploadArtworkFile) {
        setUploadStatus(t.uploadingArtwork)
        const ext = uploadArtworkFile.name.split('.').pop()
        await uploadFileToDrive(accessToken, uploadArtworkFile, {
          name: `${name}.${ext}`,
          parents: [folders.artwork],
        })
      }

      for (let i = 0; i < uploadTrackFiles.length; i++) {
        const file = uploadTrackFiles[i]
        setUploadStatus(`${t.uploadingTracks} (${i + 1}/${uploadTrackFiles.length})`)
        setUploadProgress(0)
        await uploadFileToDrive(accessToken, file, {
          name: numberedTrackName(file.name, i, uploadTrackFiles.length),
          parents: [folder.id],
        }, setUploadProgress)
      }

      setUploadStatus(t.uploadComplete)
      await loadAlbums()
      setTimeout(() => {
        setUploadOpen(false)
        setUploadAlbumName('')
        setUploadArtworkFile(null)
        setUploadTrackFiles([])
        setUploadStatus('')
        setUploadProgress(0)
      }, 1200)
    } catch (err) {
      setUploadErrorMsg(err.message)
    } finally {
      setUploading(false)
    }
  }

  const stopYoutube = () => {
    setSelectedPlaylist(null)
    setSelectedVideoId(null)
    setVideoStarted(false)
  }

  const startYoutube = () => {
    if (audioRef.current) audioRef.current.pause()
    setVideoStarted(true)
  }

  const playTrack = (track) => {
    stopYoutube()
    fetch(track.src, {
      headers: { Authorization: `Bearer ${accessToken}` }
    })
      .then(res => res.blob())
      .then(blob => {
        const url = URL.createObjectURL(blob)
        setCurrentTrack({ ...track, src: url })
        setCurrentTime(0)
        setDuration(0)
      })
  }

  // Record each newly started track in the play history.
  useEffect(() => {
    if (!currentTrack) return
    updateHistory(prev => {
      if (prev[0] && prev[0].trackId === currentTrack.id) {
        // same track (e.g. renamed): just refresh its title
        if (prev[0].title === currentTrack.title) return prev
        return [{ ...prev[0], title: currentTrack.title }, ...prev.slice(1)]
      }
      return [{
        trackId: currentTrack.id,
        title: currentTrack.title,
        number: currentTrack.number,
        albumId: currentTrack.albumId || currentAlbum?.id || null,
        albumName: currentTrack.albumName || currentAlbum?.name || '',
        playedAt: Date.now(),
      }, ...prev].slice(0, HISTORY_LIMIT)
    })
    // only when the track changes; the album is already set by then
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack])

  // Album of a history entry: by id, else by name (entries saved without an album id).
  const historyAlbum = (entry) =>
    driveAlbums.find(a => a.id === entry.albumId) ||
    driveAlbums.find(a => a.name === entry.albumName) ||
    (entry.albumId ? { id: entry.albumId, name: entry.albumName, image: null } : null)

  const playFromHistory = async (entry) => {
    const album = historyAlbum(entry)
    if (!album || !accessToken) return
    const tracks = await fetchAlbumTracks(album.id).catch(() => [])
    // track ids survive renames; fall back to the title, then the track number
    const track = tracks.find(tr => tr.id === entry.trackId) ||
      tracks.find(tr => tr.title === entry.title) ||
      tracks.find(tr => tr.number === entry.number)
    if (!track) return
    setCurrentAlbum({ ...album, tracks })
    playTrack(track)
    setDrawerOpen(false)
    setDrawerView("menu")
  }

  // Route the <audio> element through an AnalyserNode so the gadget's meter can
  // follow the real spectrum. Drive tracks play from blob URLs (same origin), so
  // the analyser can read them. A media element can be wired up only once, and the
  // element is re-created whenever the player is closed, so re-wire on change.
  const audioCtxRef = useRef(null)
  const wiredElRef = useRef(null)
  const [analyser, setAnalyser] = useState(null)
  const wireAnalyser = () => {
    const el = audioRef.current
    if (!el) return
    try {
      if (!audioCtxRef.current) {
        const Ctx = window.AudioContext || window.webkitAudioContext
        if (!Ctx) return
        audioCtxRef.current = new Ctx()
      }
      const ctx = audioCtxRef.current
      if (ctx.state === 'suspended') ctx.resume()
      if (wiredElRef.current === el) return
      const node = ctx.createAnalyser()
      node.fftSize = 2048
      node.smoothingTimeConstant = 0.75
      ctx.createMediaElementSource(el).connect(node)
      node.connect(ctx.destination)
      wiredElRef.current = el
      setAnalyser(node)
    } catch (err) {
      console.warn('meter disabled:', err)
    }
  }

  useEffect(() => {
    if (audioRef.current && currentTrack) {
      wireAnalyser()
      audioRef.current.src = currentTrack.src
      audioRef.current.volume = volume
      audioRef.current.play()
    }
  }, [currentTrack])

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [selectedAlbum]);

  const loadAlbums = () =>
    Promise.all([
      fetch(`https://www.googleapis.com/drive/v3/files?q='${folders.music}'+in+parents+and+mimeType='application/vnd.google-apps.folder'+and+trashed=false&fields=files(id,name)&orderBy=name&pageSize=1000`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      }).then(res => res.json()),
      fetch(`https://www.googleapis.com/drive/v3/files?q='${folders.artwork}'+in+parents+and+trashed=false&fields=files(id,name)&pageSize=1000`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      }).then(res => res.json())
    ]).then(([albumData, artworkData]) => {
      const artworkMap = {}
      for (const f of artworkData.files || []) {
        const name = f.name.replace(/\.[^/.]+$/, '')
        artworkMap[name] = `https://drive.google.com/thumbnail?id=${f.id}&sz=w400`
      }

      const albums = (albumData.files || [])
        .filter(f => f.name !== 'artwork' && f.name !== 'config')
        .map(f => ({ ...f, image: artworkMap[f.name] || null }))

      setDriveAlbums(albums)
    })

  useEffect(() => {
    if (!accessToken || !folders) return
    loadAlbums()

    fetch(`https://www.googleapis.com/drive/v3/files?q='${folders.config}'+in+parents+and+name='favorites.json'+and+trashed=false&fields=files(id,name)`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    }).then(res => res.json()).then(favData => {
      if (favData.files.length === 0) {
        const metadata = { name: 'favorites.json', parents: [folders.config], mimeType: 'application/json' }
        const body = JSON.stringify([])
        fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'multipart/related; boundary=boundary'
          },
          body: `--boundary\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(metadata)}\r\n--boundary\r\nContent-Type: application/json\r\n\r\n${body}\r\n--boundary--`
        }).then(res => res.json()).then(file => setFavoritesFileId(file.id))
      } else {
        setFavoritesFileId(favData.files[0].id)
        fetch(`https://www.googleapis.com/drive/v3/files/${favData.files[0].id}?alt=media`, {
          headers: { Authorization: `Bearer ${accessToken}` }
        }).then(res => res.json()).then(data => setFavoriteIds(Array.isArray(data) ? data : []))
      }
    })
  }, [accessToken, folders])

  const playNext = () => {
    if (!currentAlbum) return
    const tracks = currentAlbum.tracks || []
    const nextTrack = tracks.find(t => t.number === currentTrack.number + 1)
    if (nextTrack) {
      playTrack(nextTrack)
      return
    }

    // Last track of the album: jump to the first track of the next album.
    const albumIndex = driveAlbums.findIndex(a => a.id === currentAlbum.id)
    const nextAlbum = albumIndex === -1 ? null : driveAlbums[albumIndex + 1]
    if (!nextAlbum) return
    fetchAlbumTracks(nextAlbum.id).then(nextTracks => {
      const firstTrack = nextTracks[0]
      if (!firstTrack) return
      setCurrentAlbum({ ...nextAlbum, tracks: nextTracks })
      playTrack(firstTrack)
    })
  }

  const playPrev = () => {
    if (!currentAlbum) return
    const tracks = currentAlbum.tracks || []
    const prevTrack = tracks.find(t => t.number === currentTrack.number - 1)
    if (prevTrack) playTrack(prevTrack)
  }

  const togglePlay = () => {
    if (!audioRef.current) return
    if (audioRef.current.paused) {
      stopYoutube()
      audioRef.current.play()
    } else {
      audioRef.current.pause()
    }
  }

  const seekTo = (t) => {
    if (audioRef.current) audioRef.current.currentTime = t
    setCurrentTime(t)
  }

  const setVolumeLevel = (v) => {
    setVolume(v)
    if (audioRef.current) audioRef.current.volume = v
  }

  const toggleMute = () => {
    if (volume > 0) {
      setPrevVolume(volume)
      setVolumeLevel(0)
    } else {
      setVolumeLevel(prevVolume || 1)
    }
  }

  const closePlayer = () => {
    if (audioRef.current) audioRef.current.pause()
    setCurrentTrack(null)
    setShowTrackMenu(false)
    pipWin?.close()
  }

  const handleMouseMove = (ref) => (e) => {
    const slider = ref.current
    const rect = slider.getBoundingClientRect()
    const x = e.clientX - rect.left
    const width = rect.width
    const zone = width * 0.15
    if (x < zone) slider.scrollLeft -= 20
    else if (x > width - zone) slider.scrollLeft += 20
  }

  const favoriteAlbums = driveAlbums.filter(a => favoriteIds.includes(a.id))

  const fetchPlaylists = async () => {
    const res = await fetch(
      'https://www.googleapis.com/youtube/v3/playlists?part=snippet&mine=true&maxResults=10',
      {
        headers: {
          Authorization: `Bearer ${accessToken}`
        }
      }
    )
    const data = await res.json()
    return data.items
  }

  // Home screen sections, shown in the order (and visibility) chosen in the menu
  const homeSections = {
    favorites: (
      <>
            {/* Recently Used Albums */}
            <div style={{ padding: "24px 24px 0 24px", overflow: "hidden" }}>
              <div style={sectionHeaderRowStyle}>
                <h2 style={sectionHeadingStyle}>{t.recentlyUsed}</h2>
                <span onClick={() => setListView("recent")} style={{ fontSize: "13px", color: "#aaa", cursor: "pointer" }}>{t.more}</span>
              </div>
              <div ref={favoriteSliderRef} onMouseMove={handleMouseMove(favoriteSliderRef)} className="h-scroll" style={{ display: "flex", overflowX: "auto", overflowY: "hidden", gap: "16px", padding: "8px 0 20px", width: "100%" }}>
                {driveAlbums.filter(album => favoriteIds.includes(album.id)).map((album, i) => (
                  <div key={album.id} onClick={() => selectAlbum(album)} className="favorite-album card-enter" style={{
                    minWidth: "80px", height: "80px", borderRadius: "50%",
                    overflow: "hidden", flexShrink: 0, cursor: "pointer",
                    animationDelay: `${i * 40}ms`,
                  }}>
                    <div className="favorite-album-spin" style={{
                      width: "100%", height: "100%",
                      backgroundImage: `url(${album.image || NO_ARTWORK})`,
                      backgroundSize: "cover", backgroundPosition: "center",
                    }} />
                    <HoverPlay onPlay={() => playAlbumFromStart(album)} label={t.playFromStart} />
                  </div>
                ))}
              </div>
            </div>
      </>
    ),
    playlists: (
      <>
            {/* Playlists */}
            {accessToken && (
              <div style={{ padding: "24px 24px 0" }}>
                <div style={sectionHeaderRowStyle}>
                  <h2 style={sectionHeadingStyle}>{t.playlists}</h2>
                </div>
                <div className="pl-row h-scroll">
                  <button className="pl-card pl-card-new" onClick={() => setPlaylistEditor({ playlist: null })}>
                    <span className="pl-card-plus">+</span>
                    <span className="pl-card-name">{t.plNew}</span>
                  </button>
                  {userPlaylists.map(pl => (
                    <div key={pl.id} className="pl-card" onClick={() => { setOpenPlaylistId(pl.id); window.scrollTo(0, 0) }}>
                      <div className="pl-card-cover" style={{ backgroundImage: `url(${coverUrl(pl.cover)})` }}>
                        {pl.tracks.length > 0 && <HoverPlay onPlay={() => playPlaylist(pl, 0)} label={t.playFromStart} />}
                      </div>
                      <span className="pl-card-name">{pl.name}</span>
                      <span className="pl-card-count">{pl.tracks.length} {t.plSongs}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
      </>
    ),
    tags: (
      <>
            {/* Tag shelves (can be hidden from the menu) */}
            {tagsData.order.filter(tag => tagCounts[tag] > 0).map(tag => (
              <div key={tag} style={{ padding: "24px 24px 0" }}>
                <div style={sectionHeaderRowStyle}>
                  <h2 style={sectionHeadingStyle}>#{tag}</h2>
                  <button className="tag-shuffle" onClick={() => shuffleTag(tag)}>{t.tagShuffle}</button>
                </div>
                <div className="pl-row h-scroll">
                  {driveAlbums.filter(a => albumTags(a.id).includes(tag)).map(album => (
                    <div key={album.id} className="pl-card" onClick={() => selectAlbum(album)}>
                      <div className="pl-card-cover" style={{ backgroundImage: `url(${album.image || NO_ARTWORK})` }}>
                        <HoverPlay onPlay={() => playAlbumFromStart(album)} label={t.playFromStart} />
                      </div>
                      <span className="pl-card-name">{album.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
      </>
    ),
    allAlbums: (
      <>
            {/* All Albums */}
            <div style={{ padding: "24px" }}>
              <div style={sectionHeaderRowStyle}>
                <h2 style={sectionHeadingStyle}>{t.allAlbums}</h2>
                <span onClick={() => setListView("all")} style={{ fontSize: "13px", color: "#aaa", cursor: "pointer" }}>{t.more}</span>
              </div>
              {tagsData.order.some(tag => tagCounts[tag] > 0) && (
                <div className="tag-filter">
                  <button className={`tag-option${tagFilter === null ? " is-on" : ""}`} onClick={() => setTagFilter(null)}>{t.tagAll}</button>
                  {tagsData.order.filter(tag => tagCounts[tag] > 0).map(tag => (
                    <button key={tag} className={`tag-option${tagFilter === tag ? " is-on" : ""}`}
                      onClick={() => setTagFilter(tagFilter === tag ? null : tag)}>
                      {tag}
                    </button>
                  ))}
                </div>
              )}
              <div className="all-albums-grid">
                {(tagFilter ? driveAlbums.filter(a => albumTags(a.id).includes(tagFilter)) : driveAlbums).map((album, i) => (
                  <div key={album.id} className="card-enter" style={{ position: "relative", animationDelay: `${i * 25}ms` }}>
                    <button onClick={(e) => { e.stopPropagation(); toggleFavorite(album.id) }} style={{
                      position: "absolute", top: "4px", right: "4px",
                      background: "none", border: "none", padding: 0, cursor: "pointer", zIndex: 1,
                      lineHeight: 0, filter: "drop-shadow(0 1px 3px rgba(0,0,0,0.7))"
                    }}>
                      <BookmarkIcon filled={favoriteIds.includes(album.id)} />
                    </button>
                    <div onClick={() => selectAlbum(album)} className="cover-hover" style={{
                      aspectRatio: "1", borderRadius: "4px",
                      backgroundImage: `url(${album.image || NO_ARTWORK})`,
                      backgroundSize: "cover", backgroundPosition: "center", cursor: "pointer",
                    }}>
                      <HoverPlay onPlay={() => playAlbumFromStart(album)} label={t.playFromStart} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
      </>
    ),
    youtube: (
      <>
            {/* YouTube Playlists (can be hidden from the menu) */}
            <div style={{ padding: "24px" }}>
              <div style={sectionHeaderRowStyle}>
                <h2 style={sectionHeadingStyle}>{t.youTubePlaylists}</h2>
                <span onClick={() => setListView("youtube")} style={{ fontSize: "13px", color: "#aaa", cursor: "pointer" }}>{t.more}</span>
              </div>
              {accessToken && !hasYoutube && (
                <div className="connect-youtube">
                  <p>{t.youtubeConnectText}</p>
                  <button type="button" onClick={() => connectYoutube()}>{t.youtubeConnect}</button>
                </div>
              )}
              {/* Play Area */}
              {selectedPlaylist && (
                <div style={{ marginTop: "24px", marginBottom: "24px" }}>
                  <YoutubePlayerWithSidebar
                    embedSrc={(selectedVideoId
                      ? `https://www.youtube.com/embed/${selectedVideoId}?list=${selectedPlaylist}`
                      : `https://www.youtube.com/embed/videoseries?list=${selectedPlaylist}`)
                      + "&controls=1"
                      + (videoStarted ? "&autoplay=1" : "")}
                    openHref={selectedVideoId
                      ? `https://www.youtube.com/watch?v=${selectedVideoId}&list=${selectedPlaylist}`
                      : `https://www.youtube.com/playlist?list=${selectedPlaylist}`}
                    openLabel={t.openOnYoutube}
                    videoStarted={videoStarted}
                    onStart={startYoutube}
                    items={playlistItemsCache[selectedPlaylist] || []}
                    selectedVideoId={selectedVideoId}
                    onSelectVideo={videoId => playVideo(selectedPlaylist, videoId)}
                  />
                </div>
              )}
              {/* Playlist Grid */}
              <div ref={youtubeSliderRef}
                onMouseMove={handleMouseMove(youtubeSliderRef)}
                className="youtube-playlists-grid h-scroll">
                {playlists.map((pl) => (
                  <div
                    key={pl.id}
                    className="playlist-card"
                    onClick={() => {
                      setSelectedPlaylist(pl.id);
                      setSelectedVideoId(null);
                      setEmbedError(false);
                      setVideoStarted(false);
                      ensurePlaylistItemsLoaded(pl.id);
                    }}
                  >
                    <img
                      src={pl.snippet.thumbnails.medium.url}
                      alt={pl.snippet.title}
                      style={{ width: "100%", borderRadius: "8px" }}
                    />
                    <div style={{ fontSize: "12px", marginTop: "6px" }}>
                      {pl.snippet.title}
                    </div>
                  </div>
                ))}
              </div>
            </div>
      </>
    ),
  }
  return (
    <div style={{
      backgroundImage: `linear-gradient(to bottom, rgba(0,0,0,0.55), rgba(0,0,0,0)), linear-gradient(rgba(0,0,0,0.6), rgba(0,0,0,0.6)), url(${import.meta.env.BASE_URL}${BACKGROUNDS[background]})`,
      backgroundSize: "100% 65vh, cover, cover",
      backgroundPosition: "top, center, center",
      backgroundAttachment: "fixed, fixed, fixed",
      backgroundRepeat: "no-repeat, no-repeat, no-repeat",
      minHeight: "100vh", color: "white", fontFamily: "sans-serif", paddingBottom: currentTrack && !walkmanMode ? "70px" : "0px"
    }} className={currentTrack && walkmanMode && !pipWin ? "has-walkman" : undefined}>

      {/* Drawer Overlay */}
      {drawerOpen && (
        <div
          onClick={() => { setDrawerOpen(false); setDrawerView("menu") }}
          style={{
            position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)",
            zIndex: 200,
          }}
        />
      )}

      {/* Drawer */}
      <div style={{
        position: "fixed", top: 0, right: 0, height: "100%",
        width: "280px",
        background: "#1a1a1a",
        zIndex: 201,
        transform: drawerOpen ? "translateX(0)" : "translateX(100%)",
        transition: "transform 0.25s ease",
        display: "flex", flexDirection: "column",
        borderLeft: "1px solid #333",
      }}>
        {/* Drawer Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid #333" }}>
          {drawerView !== "menu" ? (
            <button onClick={() => setDrawerView("menu")} style={{ background: "none", border: "none", color: "#aaa", fontSize: "14px", cursor: "pointer", padding: 0 }}>← {lang === "en" ? "Menu" : "メニュー"}</button>
          ) : (
            <span style={{ color: "#aaa", fontSize: "14px" }}>Menu</span>
          )}
          <button onClick={() => { setDrawerOpen(false); setDrawerView("menu") }} style={{ background: "none", border: "none", color: "white", fontSize: "22px", cursor: "pointer", lineHeight: 1 }}>✕</button>
        </div>

        {/* Menu View */}
        {drawerView === "menu" && (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "8px 0" }}>
            {/* Switch Language */}
            <button onClick={() => setLang(lang === "en" ? "ja" : "en")} style={menuItemStyle}>
              {t.language}
            </button>

            {/* Background theme */}
            <button onClick={cycleBackground} style={{ ...menuItemStyle, display: "flex", justifyContent: "space-between" }}>
              <span>{t.background}</span>
              <span style={{ color: "#9fd3ff" }}>{background}</span>
            </button>

            {/* Home layout: order and visibility of the sections */}
            <button onClick={() => setDrawerView("sections")} style={menuItemStyle}>
              {t.homeLayout}
            </button>

            {/* Walkman view toggle */}
            <button onClick={() => setWalkman(!walkmanMode)} style={{ ...menuItemStyle, display: "flex", justifyContent: "space-between" }}>
              <span>{t.walkman}</span>
              <span style={{ color: walkmanMode ? "#9fd3ff" : "#777" }}>{walkmanMode ? t.walkmanOn : t.walkmanOff}</span>
            </button>

            {/* Favorites */}
            <button onClick={() => setDrawerView("favorites")} style={menuItemStyle}>
              {t.favorites}
            </button>

            {/* How to */}
            <button onClick={() => setDrawerView("howto")} style={menuItemStyle}>
              {t.howTo}
            </button>

            {/* Tags */}
            {accessToken && (
              <button onClick={() => setDrawerView("tags")} style={menuItemStyle}>
                {t.tags}
              </button>
            )}

            {/* One-time copy from the old folders */}
            {accessToken && (
              <button onClick={() => setDrawerView("migrate")} style={menuItemStyle}>
                {t.migrate}
              </button>
            )}

            {/* History */}
            <button onClick={() => setDrawerView("history")} style={menuItemStyle}>
              {t.history}
            </button>

            {/* Upload */}
            {accessToken && (
              <button onClick={() => { setUploadOpen(true); setDrawerOpen(false) }} style={menuItemStyle}>
                {t.upload}
              </button>
            )}

            {/* Spacer */}
            <div style={{ height: "1px", background: "#333", margin: "8px 20px" }} />

            {/* Portfolio */}
            <a
              href="https://yekipo.tech"
              target="_blank"
              rel="noopener noreferrer"
              style={{ ...menuItemStyle, textDecoration: "none", display: "block" }}
            >
              {t.portfolio}
            </a>

            {/* Spacer */}
            <div style={{ flex: 1 }} />

            {/* Logout */}
            {accessToken && (
              <button onClick={() => {
                saveToken(null)
                setDriveAlbums([])
                setFavoriteIds([])
                setSelectedAlbum(null)
                setCurrentTrack(null)
                setDrawerOpen(false)
              }} style={{ ...menuItemStyle, color: "#ff6b6b" }}>
                {t.logout}
              </button>
            )}

            {/* All rights reserved */}
            <div style={{ padding: "16px 20px", color: "#555", fontSize: "11px", textAlign: "center" }}>
              {t.rights}
            </div>
          </div>
        )}

        {/* Home Layout View */}
        {drawerView === "sections" && (
          <div style={{ flex: 1, overflowY: "auto", padding: "8px 0 20px" }}>
            {sections.map((sec, i) => (
              <div key={sec.id} className="tag-row">
                <button className={`tag-row-name section-row-name${sec.visible ? "" : " is-hidden"}`} onClick={() => toggleSection(sec.id)}>
                  {t.sectionNames[sec.id]}
                  <small>{sec.visible ? t.show : t.hide}</small>
                </button>
                <button onClick={() => moveSection(i, -1)} disabled={i === 0} aria-label="Move up"><ArrowIcon up /></button>
                <button onClick={() => moveSection(i, 1)} disabled={i === sections.length - 1} aria-label="Move down"><ArrowIcon /></button>
              </div>
            ))}
            <p className="tag-empty">{t.homeLayoutHint}</p>
          </div>
        )}

        {/* Tags View */}
        {drawerView === "tags" && (
          <div style={{ flex: 1, overflowY: "auto" }}>
            <TagManager
              tags={tagsData.order}
              counts={tagCounts}
              onRename={renameTag}
              onDelete={deleteTag}
              onMove={moveTag}
              onAdd={addTag}
              t={t}
            />
          </div>
        )}

        {/* How-to View */}
        {drawerView === "howto" && (
          <div className="howto" style={{ flex: 1, overflowY: "auto", padding: "8px 20px 24px" }}>
            {t.howToSections.map(sec => (
              <section key={sec.title}>
                <h3>{sec.title}</h3>
                <ul>
                  {sec.items.map(item => <li key={item}>{item}</li>)}
                </ul>
              </section>
            ))}
          </div>
        )}

        {/* Migrate View */}
        {drawerView === "migrate" && (
          <div className="howto migrate" style={{ flex: 1, overflowY: "auto", padding: "8px 20px 24px" }}>
            <ul>
              {t.migrateSteps.map(item => <li key={item}>{item}</li>)}
            </ul>
            <button type="button" className="migrate-start" onClick={runMigration}
              disabled={!folders || migration?.running || migration?.done}>
              {migration?.running ? t.migrateRunning : t.migrateStart}
            </button>
            {migration?.text && <p className="migrate-status">{migration.text}</p>}
            {migration?.error && <p className="migrate-error">{t.migrateFailed} {migration.error}</p>}
            {foldersError && <p className="migrate-error">{foldersError}</p>}
          </div>
        )}

        {/* History View */}
        {drawerView === "history" && (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
            <div style={{ flex: 1, overflowY: "auto", padding: "8px 0" }}>
              {history.length === 0 ? (
                <p style={{ color: "#666", fontSize: "13px", padding: "20px", textAlign: "center" }}>{t.noHistory}</p>
              ) : (
                history.map(entry => {
                  const album = historyAlbum(entry)
                  const playable = !!album && !!accessToken
                  return (
                    <div key={`${entry.trackId}-${entry.playedAt}`}
                      onClick={() => playable && playFromHistory(entry)}
                      className={playable ? "history-row is-playable" : "history-row"}
                    >
                      <div style={{
                        width: "40px", height: "40px", borderRadius: "4px", flexShrink: 0,
                        backgroundImage: `url(${album?.image || NO_ARTWORK})`,
                        backgroundSize: "cover", backgroundPosition: "center",
                      }} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="history-title">{entry.title}</div>
                        <div className="history-sub">{entry.albumName}</div>
                      </div>
                      <span className="history-time">{formatPlayedAt(entry.playedAt, lang)}</span>
                    </div>
                  )
                })
              )}
            </div>
            {history.length > 0 && (
              <button onClick={() => updateHistory(() => [])} style={{ ...menuItemStyle, fontSize: "13px", color: "#888", borderTop: "1px solid #333" }}>
                {t.clearHistory}
              </button>
            )}
          </div>
        )}

        {/* Favorites View */}
        {drawerView === "favorites" && (
          <div style={{ flex: 1, overflowY: "auto", padding: "8px 0" }}>
            {favoriteAlbums.length === 0 ? (
              <p style={{ color: "#666", fontSize: "13px", padding: "20px", textAlign: "center" }}>{t.noFavorites}</p>
            ) : (
              favoriteAlbums.map(album => (
                <div key={album.id} onClick={() => {
                  selectAlbum(album)
                  setDrawerOpen(false)
                  setDrawerView("menu")
                }} style={{
                  display: "flex", alignItems: "center", gap: "12px",
                  padding: "10px 20px", cursor: "pointer",
                  borderBottom: "1px solid #222",
                  transition: "background 0.15s",
                }}
                  onMouseEnter={e => e.currentTarget.style.background = "#2a2a2a"}
                  onMouseLeave={e => e.currentTarget.style.background = "transparent"}
                >
                  <div style={{
                    width: "44px", height: "44px", borderRadius: "6px", flexShrink: 0,
                    backgroundImage: `url(${album.image || NO_ARTWORK})`,
                    backgroundSize: "cover", backgroundPosition: "center",
                  }} />
                  <span style={{ fontSize: "13px", color: "#eee", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{album.name}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Upload Album Modal */}
      {uploadOpen && (
        <div
          onClick={() => { if (!uploading) setUploadOpen(false) }}
          style={{
            position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)",
            zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center",
            padding: "24px",
          }}
        >
          <div onClick={e => e.stopPropagation()} style={{
            background: "#181818", border: "1px solid #333", borderRadius: "10px",
            width: "100%", maxWidth: "420px", padding: "24px",
          }}>
            <h2 style={{ margin: "0 0 20px", fontSize: "22px" }}>{t.upload}</h2>

            <label style={{ display: "block", fontSize: "13px", color: "#aaa", marginBottom: "6px" }}>{t.uploadAlbumName}</label>
            <input
              type="text"
              value={uploadAlbumName}
              onChange={e => setUploadAlbumName(e.target.value)}
              disabled={uploading}
              style={{
                width: "100%", padding: "8px 10px", marginBottom: "16px", boxSizing: "border-box",
                background: "#111", border: "1px solid #333", borderRadius: "6px", color: "white", fontSize: "14px",
              }}
            />

            <label style={{ display: "block", fontSize: "13px", color: "#aaa", marginBottom: "6px" }}>{t.uploadArtwork}</label>
            <input
              type="file"
              accept="image/*"
              disabled={uploading}
              onChange={e => setUploadArtworkFile(e.target.files[0] || null)}
              style={{ marginBottom: "16px", fontSize: "13px", color: "#ccc" }}
            />

            <label style={{ display: "block", fontSize: "13px", color: "#aaa", marginBottom: "6px" }}>{t.uploadTracks}</label>
            <input
              type="file"
              accept="audio/*"
              multiple
              disabled={uploading}
              onChange={e => setUploadTrackFiles([...e.target.files])}
              style={{ marginBottom: "6px", fontSize: "13px", color: "#ccc" }}
            />
            {uploadTrackFiles.length > 0 && (
              <div style={{ marginBottom: "16px" }}>
                <div style={{ fontSize: "12px", color: "#888", marginBottom: "6px" }}>
                  {uploadTrackFiles.length} {t.uploadTracksSelected}
                </div>
                <div className="upload-order">
                  {uploadTrackFiles.map((file, i) => (
                    <div key={`${file.name}-${file.size}-${file.lastModified}`} className="upload-order-row">
                      <span className="upload-order-name">{numberedTrackName(file.name, i, uploadTrackFiles.length)}</span>
                      <button
                        onClick={() => moveUploadTrack(i, -1)} disabled={uploading || i === 0}
                        aria-label="Move up"
                      ><ArrowIcon up /></button>
                      <button
                        onClick={() => moveUploadTrack(i, 1)} disabled={uploading || i === uploadTrackFiles.length - 1}
                        aria-label="Move down"
                      ><ArrowIcon /></button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {uploadStatus && (
              <div style={{ fontSize: "13px", color: "#ccc", marginBottom: "8px" }}>
                {uploadStatus}
                {uploading && uploadStatus.includes(t.uploadingTracks) && ` ${Math.round(uploadProgress * 100)}%`}
              </div>
            )}
            {uploading && (
              <div style={{ height: "4px", borderRadius: "2px", background: "rgba(255,255,255,0.15)", marginBottom: "16px", overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${uploadProgress * 100}%`, background: "#fff" }} />
              </div>
            )}
            {uploadErrorMsg && (
              <div style={{ fontSize: "13px", color: "#ff6b6b", marginBottom: "16px" }}>
                {t.uploadFailed}: {uploadErrorMsg}
              </div>
            )}

            <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
              <button
                onClick={() => setUploadOpen(false)}
                disabled={uploading}
                style={{ ...menuItemStyle, width: "auto", padding: "8px 16px", color: "#aaa" }}
              >
                {t.close}
              </button>
              <button
                onClick={uploadNewAlbum}
                disabled={uploading || !uploadAlbumName.trim() || uploadTrackFiles.length === 0}
                style={{
                  color: "white", cursor: "pointer", fontSize: "14px",
                  fontFamily: "'Rajdhani', system-ui, Avenir, Helvetica, Arial, sans-serif",
                  fontWeight: 600, letterSpacing: "0.03em",
                  padding: "8px 20px", borderRadius: "6px",
                  background: "linear-gradient(135deg, rgba(96,138,180,0.85), rgba(32,58,90,0.85))",
                  border: "1px solid rgba(255,255,255,0.15)",
                  opacity: (uploading || !uploadAlbumName.trim() || uploadTrackFiles.length === 0) ? 0.5 : 1,
                }}
              >
                {t.uploadSubmit}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Track Titles Modal */}
      {editTitlesOpen && selectedAlbum && (
        <div
          onClick={() => { if (!savingTitles) setEditTitlesOpen(false) }}
          style={{
            position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)",
            zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center",
            padding: "24px",
          }}
        >
          <div onClick={e => e.stopPropagation()} style={{
            background: "#181818", border: "1px solid #333", borderRadius: "10px",
            width: "100%", maxWidth: "520px", padding: "24px",
          }}>
            <h2 style={{ margin: "0 0 8px", fontSize: "22px", border: "none", padding: 0 }}>{t.editTitles}</h2>
            <p style={{ margin: "0 0 12px", fontSize: "13px", color: "#999" }}>{t.editTitlesHint}</p>
            <textarea
              value={editTitlesText}
              onChange={e => setEditTitlesText(e.target.value)}
              disabled={savingTitles}
              rows={Math.min(18, Math.max(6, (selectedAlbum.tracks || []).length + 1))}
              spellCheck={false}
              style={{
                width: "100%", boxSizing: "border-box", padding: "10px",
                background: "#111", border: "1px solid #333", borderRadius: "6px",
                color: "white", fontSize: "14px", lineHeight: 1.6, resize: "vertical",
                fontFamily: "system-ui, sans-serif",
              }}
            />
            {editTitlesError && (
              <div style={{ fontSize: "13px", color: "#ff6b6b", marginTop: "10px" }}>{editTitlesError}</div>
            )}
            <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end", marginTop: "16px" }}>
              <button
                onClick={() => setEditTitlesOpen(false)}
                disabled={savingTitles}
                style={{ ...menuItemStyle, width: "auto", padding: "8px 16px", color: "#aaa" }}
              >
                {t.close}
              </button>
              <button
                onClick={saveTitles}
                disabled={savingTitles}
                style={{
                  color: "white", cursor: "pointer", fontSize: "14px",
                  fontFamily: "'Rajdhani', system-ui, Avenir, Helvetica, Arial, sans-serif",
                  fontWeight: 600, letterSpacing: "0.03em",
                  padding: "8px 20px", borderRadius: "6px",
                  background: "linear-gradient(135deg, rgba(96,138,180,0.85), rgba(32,58,90,0.85))",
                  border: "1px solid rgba(255,255,255,0.15)",
                  opacity: savingTitles ? 0.5 : 1,
                }}
              >
                {savingTitles ? t.editTitlesSaving : t.editTitlesSave}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Playlist Editor */}
      {playlistEditor && (
        <PlaylistEditor
          playlist={playlistEditor.playlist}
          initialTracks={playlistEditor.initialTracks}
          albums={driveAlbums}
          loadTracks={loadTracksCached}
          t={t}
          saving={savingPlaylist}
          onSave={savePlaylist}
          onDelete={() => deletePlaylist(playlistEditor.playlist)}
          onClose={() => setPlaylistEditor(null)}
        />
      )}

      {/* Playlist Detail, Album Detail or Home */}
      {openPlaylist ? (
        <div style={{ padding: "24px", textAlign: "left" }} className="album-detail">
          <button onClick={() => { setOpenPlaylistId(null); window.scrollTo(0, 0) }} style={backButtonStyle}>
            <BackIcon /> {t.back}
          </button>
          <div style={{ display: "flex", gap: "24px", alignItems: "flex-start" }} className="album-detail-inner">
            <div style={{
              borderRadius: "4px", backgroundImage: `url(${coverUrl(openPlaylist.cover)})`,
              backgroundSize: "cover", backgroundPosition: "center", flexShrink: 0,
            }} className="album-jacket" />
            <div style={{ minWidth: 0, width: "100%" }}>
              <h2>{openPlaylist.name}</h2>
              <div style={{ marginTop: "8px" }}>
                {openPlaylist.tracks.map((track, i) => (
                  <div key={track.id} style={{
                    display: "flex", alignItems: "center", gap: "16px",
                    padding: "10px 0", borderBottom: "1px solid #222", cursor: "pointer",
                  }} onClick={() => playPlaylist(openPlaylist, i)}>
                    <span style={{ color: "#aaa", width: "20px", textAlign: "right" }}>{i + 1}</span>
                    <span className="track-title">{track.title}</span>
                    <span className="pl-track-album">{track.albumName}</span>
                  </div>
                ))}
              </div>
              <button onClick={() => setPlaylistEditor({ playlist: openPlaylist })} className="edit-titles-link">{t.plEdit}</button>
            </div>
          </div>
        </div>
      ) : selectedAlbum ? (
        <div style={{ padding: "24px", textAlign: "left" }} className="album-detail">
          <button onClick={() => {
            setSelectedAlbum(null)
            window.scrollTo(0, 0)
            setTimeout(() => window.scrollTo(0, 0), 200)
          }} style={backButtonStyle}>
<BackIcon /> {t.back}
          </button>
          <div style={{ display: "flex", gap: "24px", alignItems: "flex-start" }} className="album-detail-inner">
            <div style={{
              borderRadius: "4px",
              backgroundImage: `url(${selectedAlbum.image || NO_ARTWORK})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
              flexShrink: 0,
            }} className="album-jacket" />
            <div style={{ minWidth: 0, width: "100%" }}>
              <h2>{selectedAlbum.name}</h2>
              {accessToken && (
                <AlbumTagEditor
                  allTags={tagsData.order}
                  selected={albumTags(selectedAlbum.id)}
                  onChange={list => setAlbumTags(selectedAlbum.id, list)}
                  t={t}
                />
              )}
              <div style={{ marginTop: "8px" }}>
                {(selectedAlbum.tracks || []).map((track) => (
                  <div key={track.number} style={{
                    display: "flex", alignItems: "center", gap: "16px",
                    padding: "10px 0", borderBottom: "1px solid #222", cursor: "pointer",
                  }} onClick={() => { playTrack(track); setCurrentAlbum(selectedAlbum) }}>
                    <span style={{ color: "#aaa", width: "20px", textAlign: "right" }}>{track.number}</span>
                    <span className="track-title">{track.title}</span>
                  </div>
                ))}
              </div>
              {accessToken && (selectedAlbum.tracks || []).length > 0 && (
                <button onClick={openEditTitles} className="edit-titles-link">{t.editTitles}</button>
              )}
            </div>
          </div>
        </div>
      ) : listView ? (
        <div style={{ padding: "24px", textAlign: "left" }}>
          <div style={{ ...sectionHeaderRowStyle, marginBottom: "20px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8ch" }}>
              <h2 style={sectionHeadingStyle}>
                {listView === "recent" ? t.recentlyUsed : listView === "all" ? t.allAlbums : t.youTubePlaylists}
              </h2>
              <button onClick={() => setListView(null)} style={{ ...backButtonStyle, marginBottom: 0 }}>
                <BackIcon /> {t.back}
              </button>
            </div>
            {listView === "all" && (
              <button
                onClick={() => setAlbumSortDesc(v => !v)}
                style={{
                  background: "none", border: "1px solid #444", borderRadius: "4px",
                  color: "#ccc", fontSize: "12px", padding: "4px 10px", cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                A–Z {albumSortDesc ? "↓" : "↑"}
              </button>
            )}
          </div>

          {listView === "youtube" ? (
            <>
              {selectedPlaylist && (
                <div style={{ marginBottom: "24px" }}>
                  <YoutubePlayerWithSidebar
                    embedSrc={(selectedVideoId
                      ? `https://www.youtube.com/embed/${selectedVideoId}?list=${selectedPlaylist}`
                      : `https://www.youtube.com/embed/videoseries?list=${selectedPlaylist}`)
                      + "&controls=1"
                      + (videoStarted ? "&autoplay=1" : "")}
                    openHref={selectedVideoId
                      ? `https://www.youtube.com/watch?v=${selectedVideoId}&list=${selectedPlaylist}`
                      : `https://www.youtube.com/playlist?list=${selectedPlaylist}`}
                    openLabel={t.openOnYoutube}
                    videoStarted={videoStarted}
                    onStart={startYoutube}
                    items={playlistItemsCache[selectedPlaylist] || []}
                    selectedVideoId={selectedVideoId}
                    onSelectVideo={videoId => playVideo(selectedPlaylist, videoId)}
                  />
                </div>
              )}
              {playlists.map(pl => (
                <div key={pl.id} style={{ borderBottom: "1px solid #222" }}>
                  <div onClick={() => toggleExpandPlaylist(pl)} style={{
                    display: "flex", alignItems: "center", gap: "16px",
                    padding: "12px 0", cursor: "pointer",
                  }}>
                    <img src={pl.snippet.thumbnails.medium.url} alt={pl.snippet.title} style={{ width: "96px", borderRadius: "8px", flexShrink: 0 }} />
                    <span style={{ fontSize: "15px" }}>{pl.snippet.title}</span>
                  </div>
                  {expandedPlaylistIds.has(pl.id) && (
                    <div style={{ paddingLeft: "16px", paddingBottom: "12px" }}>
                      {playlistItemsCache[pl.id]
                        ? playlistItemsCache[pl.id].map(item => (
                          <div key={item.id} onClick={() => playVideo(pl.id, item.snippet.resourceId.videoId)} style={{
                            display: "flex", alignItems: "center", gap: "12px",
                            padding: "6px 0", cursor: "pointer", color: "#ccc",
                          }}>
                            <img src={item.snippet.thumbnails?.default?.url} alt="" style={{ width: "48px", borderRadius: "4px", flexShrink: 0 }} />
                            <span style={{ fontSize: "13px" }}>{item.snippet.title}</span>
                          </div>
                        ))
                        : <span style={{ color: "#666", fontSize: "13px" }}>{t.loading}</span>}
                    </div>
                  )}
                </div>
              ))}
            </>
          ) : (
            (listView === "recent"
              ? driveAlbums.filter(a => favoriteIds.includes(a.id))
              : albumSortDesc ? [...driveAlbums].sort((a, b) => b.name.localeCompare(a.name)) : driveAlbums
            ).map(album => (
              <div key={album.id} style={{ borderBottom: "1px solid #222" }}>
                <div onClick={() => toggleExpandAlbum(album)} style={{ display: "flex", alignItems: "center", gap: "16px", padding: "12px 0", cursor: "pointer" }}>
                  <div style={{
                    width: "64px", height: "64px", borderRadius: "4px", flexShrink: 0,
                    backgroundImage: `url(${album.image || NO_ARTWORK})`,
                    backgroundSize: "cover", backgroundPosition: "center",
                  }} />
                  <span style={{ fontSize: "15px" }}>{album.name}</span>
                </div>
                {expandedAlbumIds.has(album.id) && (
                  <div style={{ paddingLeft: "80px", paddingBottom: "12px" }}>
                    {listTracksCache[album.id]
                      ? listTracksCache[album.id].map(track => (
                        <div key={track.number} onClick={() => { playTrack(track); setCurrentAlbum(album) }} style={{
                          display: "flex", alignItems: "center", gap: "12px",
                          padding: "6px 0", cursor: "pointer", color: "#ccc", fontSize: "13px",
                        }}>
                          <span style={{ color: "#888", width: "20px", textAlign: "right" }}>{track.number}</span>
                          <span>{track.title}</span>
                        </div>
                      ))
                      : <span style={{ color: "#666", fontSize: "13px" }}>{t.loading}</span>}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      ) : (
        <>
          {/* Header */}
          <div className="app-header" style={{
            display: "flex", justifyContent: "space-between", alignItems: "center",
            padding: "16px 24px", borderBottom: "1px solid #333",
            position: "sticky", top: 0, background: "#111", zIndex: 10,
          }}>
            <Logo onClick={() => { setSelectedAlbum(null); window.scrollTo(0, 0) }} />
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              {!accessToken && (
                <button onClick={login} className="google-login" aria-label={t.login} title={t.login}>
                  <GoogleIcon />
                </button>
              )}
              <div onClick={() => { setDrawerOpen(true); setDrawerView("menu") }} style={{ cursor: "pointer", fontSize: "24px" }}>☰</div>
            </div>
          </div>

          {visibleSections.map(id => <Fragment key={id}>{homeSections[id]}</Fragment>)}
        </>
      )
      }

      {/* 再生バー */}
      {
        currentTrack && (walkmanMode || pipWin) && (() => {
          const walkman = (
            <Walkman
              track={currentTrack}
              album={currentAlbum}
              isPlaying={isPlaying}
              currentTime={currentTime}
              duration={duration}
              volume={volume}
              onPrev={playPrev}
              onNext={playNext}
              onToggle={togglePlay}
              onSeek={seekTo}
              onVolume={setVolumeLevel}
              onMinimize={pipWin ? closePopOut : () => setWalkman(false)}
              onClose={closePlayer}
              onPop={canPopOut ? openPopOut : null}
              pip={!!pipWin}
              analyser={analyser}
              labels={{ minimize: t.minimize, close: t.stop, dock: t.dock }}
            />
          )
          return pipWin ? createPortal(walkman, pipWin.document.body) : walkman
        })()
      }
      {
        currentTrack && !walkmanMode && !pipWin && (
          <div className="player-bar" style={{
            position: "fixed", bottom: 0, left: 0, right: 0,
            background: "rgba(8, 8, 8, 0.72)", backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)",
            display: "flex", flexDirection: "column",
            borderTop: "1px solid rgba(255, 255, 255, 0.08)", zIndex: 100,
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 24px 0" }}>
              <span style={{ fontSize: "11px", color: "#999", minWidth: "32px", textAlign: "right" }}>{formatTime(currentTime)}</span>
              <input
                type="range" min="0" max={duration || 0} step="0.1" value={currentTime}
                onChange={e => seekTo(parseFloat(e.target.value))}
                className="seek-bar"
                style={{
                  flex: 1,
                  background: `linear-gradient(to right, #fff ${duration ? (currentTime / duration) * 100 : 0}%, rgba(255,255,255,0.25) ${duration ? (currentTime / duration) * 100 : 0}%)`,
                }}
              />
              <span style={{ fontSize: "11px", color: "#999", minWidth: "32px" }}>{formatTime(duration)}</span>
            </div>

            <div style={{ padding: "6px 24px 10px", display: "flex", alignItems: "center", justifyContent: "center", gap: "20px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px", flexShrink: 0 }}>
                <button onClick={playPrev} style={playerIconButtonStyle} aria-label="Previous"><PrevIcon /></button>
                <button onClick={togglePlay} style={playerPlayButtonStyle} aria-label="Play/Pause">
                  {isPlaying ? <PauseIcon /> : <PlayIcon />}
                </button>
                <button onClick={playNext} style={playerIconButtonStyle} aria-label="Next"><NextIcon /></button>
              </div>

              <span style={{
                color: "white", maxWidth: "min(320px, 40vw)", fontSize: "14px",
                overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
              }}>{currentTrack.title}</span>

              <div
                style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}
                onMouseEnter={() => setShowVolumeSlider(true)}
                onMouseLeave={() => setShowVolumeSlider(false)}
              >
                <button onClick={toggleMute} style={playerIconButtonStyle} aria-label="Volume"><VolumeIcon muted={volume === 0} /></button>
                {showVolumeSlider && (
                  <input
                    type="range" min="0" max="1" step="0.05" value={volume}
                    onChange={e => setVolumeLevel(parseFloat(e.target.value))}
                    style={{ width: "80px", accentColor: "#fff" }}
                  />
                )}
              </div>

              <div style={{ position: "relative", flexShrink: 0 }}>
                <button onClick={() => { setTrackMenuView("main"); setShowTrackMenu(v => !v) }} style={playerIconButtonStyle} aria-label="More"><MoreIcon /></button>
                {showTrackMenu && (
                  <>
                    <div onClick={() => setShowTrackMenu(false)} style={{ position: "fixed", inset: 0, zIndex: 100 }} />
                    <div style={{
                      position: "absolute", bottom: "36px", right: 0,
                      background: "#222", border: "1px solid #333", borderRadius: "8px",
                      minWidth: "170px", overflow: "hidden", zIndex: 101,
                    }}>
                      {trackMenuView === "playlists" ? (
                        <>
                          <button onClick={() => setTrackMenuView("main")} style={{ ...menuItemStyle, fontSize: "12px", padding: "8px 16px", color: "#999" }}>
                            ← {t.plAddToPlaylist}
                          </button>
                          <div style={{ maxHeight: "240px", overflowY: "auto" }}>
                            {userPlaylists.map(pl => {
                              const has = pl.tracks.some(tr => tr.id === currentTrack.id)
                              const full = pl.tracks.length >= PLAYLIST_MAX
                              return (
                                <button key={pl.id} disabled={has || full}
                                  onClick={() => addCurrentTrackToPlaylist(pl)}
                                  style={{ ...menuItemStyle, fontSize: "13px", padding: "8px 16px", display: "flex", justifyContent: "space-between", gap: "12px", opacity: has || full ? 0.45 : 1, cursor: has || full ? "default" : "pointer" }}>
                                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pl.name}</span>
                                  <span style={{ color: "#888", flexShrink: 0 }}>{has ? "✓" : `${pl.tracks.length}/${PLAYLIST_MAX}`}</span>
                                </button>
                              )
                            })}
                          </div>
                          <button onClick={() => {
                            setShowTrackMenu(false)
                            setPlaylistEditor({ playlist: null, initialTracks: [currentTrackEntry()] })
                          }} style={{ ...menuItemStyle, fontSize: "13px", padding: "10px 16px", borderTop: "1px solid #333" }}>
                            + {t.plNew}
                          </button>
                        </>
                      ) : (
                        <>
                          {accessToken && (
                            <button onClick={() => setTrackMenuView("playlists")} style={{ ...menuItemStyle, fontSize: "13px", padding: "10px 16px" }}>
                              {t.plAddToPlaylist}
                            </button>
                          )}
                          <button onClick={() => { setShowTrackMenu(false); setWalkman(true) }} style={{ ...menuItemStyle, fontSize: "13px", padding: "10px 16px" }}>
                            {t.showWalkman}
                          </button>
                          <button onClick={closePlayer} style={{ ...menuItemStyle, fontSize: "13px", padding: "10px 16px" }}>
                            {t.closePlayer}
                          </button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )
      }
      {toast && <div className="toast" role="status">{toast}</div>}
      {currentTrack && (
        <audio
          ref={audioRef}
          onEnded={playNext}
          onPlay={() => { wireAnalyser(); setIsPlaying(true) }}
          onPause={() => setIsPlaying(false)}
          onTimeUpdate={() => setCurrentTime(audioRef.current.currentTime)}
          onLoadedMetadata={() => setDuration(audioRef.current.duration)}
          style={{ display: "none" }}
        />
      )}
    </div >
  )
}

const menuItemStyle = {
  display: "block", width: "100%", textAlign: "left",
  padding: "14px 20px", background: "none", border: "none",
  color: "white", fontSize: "15px", cursor: "pointer",
  transition: "background 0.15s",
}

const sectionHeaderRowStyle = {
  display: "flex", justifyContent: "space-between", alignItems: "center",
  gap: "16px", marginBottom: "16px", paddingBottom: "8px",
  borderBottom: "1px solid rgba(255, 255, 255, 0.35)",
}

const sectionHeadingStyle = { margin: 0, border: "none", padding: 0 }

const backButtonStyle = {
  background: "none", border: "none", color: "white", fontSize: "16px",
  cursor: "pointer", marginBottom: "24px",
  display: "inline-flex", alignItems: "center", gap: "8px",
  fontFamily: "'Rajdhani', system-ui, Avenir, Helvetica, Arial, sans-serif",
  fontWeight: 600, letterSpacing: "0.03em",
}

const playerIconButtonStyle = {
  background: "none", border: "none", color: "white",
  cursor: "pointer", padding: "4px",
  display: "flex", alignItems: "center", justifyContent: "center",
}

const playerPlayButtonStyle = {
  ...playerIconButtonStyle,
  width: "34px", height: "34px", borderRadius: "50%",
  background: "#fff", color: "#111",
}
