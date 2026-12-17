import { useState } from "react"
import { ArrowIcon, CrossIcon } from "./icons"

// Tags of one album: chips with ×, plus a picker to add existing or new tags.
export function AlbumTagEditor({ allTags, selected, onChange, t }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')

  const toggle = (tag) => onChange(selected.includes(tag) ? selected.filter(x => x !== tag) : [...selected, tag])
  const addDraft = () => {
    const name = draft.trim()
    if (!name) return
    if (!selected.includes(name)) onChange([...selected, name])
    setDraft('')
  }

  return (
    <div className="tag-editor">
      <div className="tag-chips">
        {selected.map(tag => (
          <span key={tag} className="tag-chip">
            {tag}
            <button onClick={() => toggle(tag)} aria-label={`${t.tagRemove} ${tag}`}><CrossIcon /></button>
          </span>
        ))}
        <button className="tag-add" onClick={() => setOpen(v => !v)}>{open ? t.close : t.tagAdd}</button>
      </div>
      {open && (
        <div className="tag-picker">
          {allTags.length > 0 && (
            <div className="tag-chips">
              {allTags.map(tag => (
                <button key={tag} className={`tag-option${selected.includes(tag) ? " is-on" : ""}`} onClick={() => toggle(tag)}>
                  {tag}
                </button>
              ))}
            </div>
          )}
          <div className="tag-new">
            <input
              value={draft}
              placeholder={t.tagNewPlaceholder}
              onChange={e => setDraft(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) addDraft() }}
            />
            <button onClick={addDraft} disabled={!draft.trim()}>{t.tagCreate}</button>
          </div>
        </div>
      )}
    </div>
  )
}

// Drawer view: rename, delete, reorder and add tags.
export function TagManager({ tags, counts, onRename, onDelete, onMove, onAdd, t }) {
  const [editing, setEditing] = useState(null) // tag being renamed
  const [name, setName] = useState('')
  const [draft, setDraft] = useState('')

  const startRename = (tag) => { setEditing(tag); setName(tag) }
  const commitRename = () => {
    const next = name.trim()
    if (next && next !== editing) onRename(editing, next)
    setEditing(null)
  }
  const add = () => {
    const next = draft.trim()
    if (next) onAdd(next)
    setDraft('')
  }

  return (
    <div className="tag-manager">
      {tags.length === 0 && <p className="tag-empty">{t.tagNone}</p>}
      {tags.map((tag, i) => (
        <div key={tag} className="tag-row">
          {editing === tag ? (
            <input
              autoFocus value={name}
              onChange={e => setName(e.target.value)}
              onBlur={commitRename}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) commitRename()
                if (e.key === 'Escape') setEditing(null)
              }}
            />
          ) : (
            <button className="tag-row-name" onClick={() => startRename(tag)} title={t.tagRename}>
              {tag}<small>{counts[tag] || 0}</small>
            </button>
          )}
          <button onClick={() => onMove(i, -1)} disabled={i === 0} aria-label="Move up"><ArrowIcon up /></button>
          <button onClick={() => onMove(i, 1)} disabled={i === tags.length - 1} aria-label="Move down"><ArrowIcon /></button>
          <button onClick={() => onDelete(tag)} aria-label={`${t.tagDelete} ${tag}`}><CrossIcon /></button>
        </div>
      ))}
      <div className="tag-new tag-new-manager">
        <input
          value={draft}
          placeholder={t.tagNewPlaceholder}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) add() }}
        />
        <button onClick={add} disabled={!draft.trim()}>{t.tagCreate}</button>
      </div>
      <p className="tag-empty">{t.tagManagerHint}</p>
    </div>
  )
}
