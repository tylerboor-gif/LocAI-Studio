// ── pocket/files.tsx (v6.8.8.14 session 3, Gate A1) — the files on his Mac that he put on the Shelf ──
//
// The newest first, or what he looks for, by name. Only the Shelf's own folders are here, and the Mac gives names, never where a file lies. A tap opens it to look at (reader.tsx).
// v6.9 S1 (C2): two things more, each only while he has it on at his Mac: the pictures in those folders, and a search by what is in a file (macOS's Spotlight, in those folders only).
// Off, this screen is what it was, with one line that says where they are turned on. They are turned off here in Abilities.
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePocket, lineWords } from './app';
import { Icon, Row, Top, when, type IconName } from './parts';
import { Reader, sizeWords, type FileKind } from './reader';

export interface FoundFile { fileId: string; name: string; folder: string; size: number; modifiedAt: number; kind: FileKind; /** how his words found it */ matchedBy?: 'name' | 'spotlight' }
type Listed = { at: 'looking' } | { at: 'failed'; why: string } | { at: 'here'; files: FoundFile[]; folders: number; more: number; asked: string; missed: boolean };
type May = { pictures: boolean; spotlight: boolean };
const BY_NAME: May = { pictures: false, spotlight: false };
const ICON: Record<FileKind, IconName> = { text: 'note', markdown: 'note', word: 'note', pdf: 'today', image: 'photo', other: 'keep' }, KIND: Record<FileKind, string> = { text: 'Text', markdown: 'Markdown', word: 'Word', pdf: 'PDF', image: 'Picture', other: 'File' };
const LOOK_AFTER_MS = 250;
export function Files() {
  const p = usePocket(), l = lineWords(p.view), ready = p.view.line.state === 'ready', [query, setQuery] = useState(''), [list, setList] = useState<Listed>({ at: 'looking' }), [open, setOpen] = useState<FoundFile | null>(null), [may, setMay] = useState<May>(BY_NAME), turn = useRef(0);
  const look = useCallback(async (q: string) => { const mine = ++turn.current, a = await p.link.send('file.find', { query: q, limit: 40 }); if (mine !== turn.current) return; const r = a.result as { files?: FoundFile[]; folders?: number; more?: number; may?: May; spotlightMissed?: boolean } | undefined; if (a.ok) setMay(r?.may ?? BY_NAME); setList(a.ok && r?.files ? { at: 'here', files: r.files, folders: r.folders ?? 1, more: r.more ?? 0, asked: q, missed: r.spotlightMissed === true } : { at: 'failed', why: a.reason ?? 'Your Mac could not look.' }); }, [p.link]);
  useEffect(() => { if (!ready) return; const t = setTimeout(() => void look(query.trim()), query ? LOOK_AFTER_MS : 0); return () => clearTimeout(t); }, [query, ready, look]);
  if (open) return <Reader name={open.name} about={`${KIND[open.kind]} · ${sizeWords(open.size)} · ${open.folder} · ${when(open.modifiedAt)}`} open={() => p.link.send('file.open', { fileId: open.fileId })} onClose={() => { setOpen(null); void look(query.trim()); }} backTo="Files" />;
  return <section className="view list" data-view="files"><Top title="Files" back={p.back} backTo={p.backTo} />
    <label className="compose finder"><span className="sr">{may.spotlight ? 'Look for a file by its name or by what is in it' : 'Look for a file by its name'}</span><input type="search" value={query} maxLength={200} placeholder="Look for a file" enterKeyHint="search" autoComplete="off" autoCapitalize="off" onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>
    <div className="scroll">
      {!ready ? <p className="why" role="status">{l.why ?? 'Your files are on your Mac. They’re here when the line is.'}</p>
        : list.at === 'looking' ? <p className="none" role="status">Looking on your Mac…</p>
          : list.at === 'failed' ? <><p className="why" role="alert">{list.why}</p><button type="button" className="act alt" onClick={() => { setList({ at: 'looking' }); void look(query.trim()); }}>Look again</button></>
            : !list.folders ? <p className="why">There is no folder on your Shelf yet. Choose one on your Mac, in TIA › Abilities › Permissions &amp; Sources, under “Files she can read”; what is in it can be read here.</p>
              : <><h2>{list.asked ? `${list.files.length + list.more} found` : 'Newest'}</h2>{list.files.map((f, i) => <Row key={i /* its id is new at every look: a row must not be another one under his finger */} icon={ICON[f.kind]} title={f.name} sub={`${f.matchedBy === 'spotlight' ? 'Your words are in it · ' : ''}${KIND[f.kind]} · ${sizeWords(f.size)} · ${f.folder} · ${when(f.modifiedAt)}`} end={<Icon name="go" />} onClick={() => setOpen(f)} />)}
                {!list.files.length ? <p className="none">{list.asked ? may.spotlight && !list.missed ? `Nothing on your Shelf is called “${list.asked}” or has it inside.` : `Nothing on your Shelf is called “${list.asked}”.` : 'Your Shelf’s folders hold nothing I can read.'}</p> : null}
                {list.more ? <p className="none">{list.more} more. Say more of the name to find one.</p> : null}
                {list.missed ? <p className="none" role="status">Spotlight did not answer, so these are found by name only.</p> : null}
                <p className="fine left">{may.pictures ? 'Only the folders on your Mac’s Shelf: text, Markdown, PDF, Word and pictures.' : 'Only the folders on your Mac’s Shelf: text, Markdown, PDF and Word.'}</p>
                {may.pictures && may.spotlight ? null : <p className="fine left">{!may.pictures && !may.spotlight ? 'Pictures, and a search inside files, are' : !may.pictures ? 'Pictures are' : 'A search inside files is'} turned on at your Mac: TIA › Abilities › Permissions &amp; Sources.</p>}</>}
    </div></section>;
}
