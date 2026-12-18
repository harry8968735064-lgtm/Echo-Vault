import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, FileText, Image, Mic, Save, Search, Square, Trash2, Upload, Video } from 'lucide-react';
import type { Capsule, Memory } from '../types';
import { archiveApi } from '../services/archiveApi';
import { PageHeader } from '../components/PageHeader';

type StudioProps = { memories: Memory[]; capsules: Capsule[]; onSaved: (memory: Memory) => void; notify: (message: string) => void; onDeleteMemory: (memory: Memory) => Promise<void> };

const stamp = () => new Date().toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const supportedMime = (kind: 'audio' | 'video') => {
  const candidates = kind === 'audio' ? ['audio/webm;codecs=opus', 'audio/webm'] : ['video/webm;codecs=vp8,opus', 'video/webm'];
  return candidates.find((mime) => !MediaRecorder.isTypeSupported || MediaRecorder.isTypeSupported(mime)) ?? '';
};

export function TextMemoriesPage({ memories, capsules, onDeleteMemory }: Pick<StudioProps, 'memories' | 'capsules' | 'onDeleteMemory'>) {
  const [query, setQuery] = useState('');
  const [capsuleId, setCapsuleId] = useState('all');
  const [deletingId, setDeletingId] = useState<string | number | null>(null);
  const written = useMemo(() => memories.filter((memory) => memory.kind === 'written' && (capsuleId === 'all' || String(memory.capsuleId) === capsuleId) && memory.title.toLowerCase().includes(query.trim().toLowerCase())), [memories, query, capsuleId]);
  const deleteMemory = async (memory: Memory) => { setDeletingId(memory.id); try { await onDeleteMemory(memory); } finally { setDeletingId(null); } };
  return <div className="content memoryLibrary">
    <PageHeader eyebrow="YOUR PRIVATE JOURNAL" title="Written memories" description="A quiet, readable shelf for every unlocked note." />
    <div className="libraryControls"><label className="librarySearch"><Search size={17} /><span className="visuallyHidden">Search written memories</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search your notes" /></label><label className="studioField">Capsule<select value={capsuleId} onChange={(event) => setCapsuleId(event.target.value)}><option value="all">All unlocked capsules</option>{capsules.filter((capsule) => !capsule.sealed).map((capsule) => <option key={capsule.id} value={String(capsule.id)}>{capsule.title}</option>)}</select></label></div>
    <div className="librarySummary"><FileText size={17} /><span>{written.length} {written.length === 1 ? 'note' : 'notes'} available</span></div>
    <section className="textShelf" aria-live="polite">{written.map((memory) => <article key={memory.id} className="textMemory"><div><span className="memoryMark">✦</span><time>{memory.date}</time></div><h2>{memory.title}</h2><div className="memoryCardMeta"><p>{memory.mood} moment</p><button type="button" className="memoryDelete" disabled={deletingId === memory.id} onClick={() => void deleteMemory(memory)} aria-label={`Delete ${memory.title}`}><Trash2 size={15} />{deletingId === memory.id ? 'Deleting' : 'Delete'}</button></div></article>)}{!written.length && <div className="studioEmpty"><FileText size={26} /><h2>{query ? 'No matching notes' : 'No unlocked notes yet'}</h2><p>{query ? 'Try a different word or clear your search.' : 'Written memories will appear here when their capsule opens.'}</p></div>}</section>
  </div>;
}

function CapsulePicker({ capsules, value, onChange }: { capsules: Capsule[]; value: string; onChange: (id: string) => void }) {
  return <label className="studioField">Save to an unlocked capsule<select value={value} onChange={(event) => onChange(event.target.value)}><option value="">Choose a capsule</option>{capsules.map((capsule) => <option key={capsule.id} value={String(capsule.id)}>{capsule.title}</option>)}</select></label>;
}

const useInitialCapsule = (capsules: Capsule[], capsuleId: string, setCapsuleId: (id: string) => void) => {
  useEffect(() => {
    if (capsuleId && capsules.some((capsule) => String(capsule.id) === capsuleId)) return;
    setCapsuleId(capsules[0] ? String(capsules[0].id) : '');
  }, [capsules, capsuleId, setCapsuleId]);
};

export function VoiceStudioPage({ memories, capsules, onSaved, notify, onDeleteMemory }: StudioProps) {
  const [recording, setRecording] = useState(false); const [clip, setClip] = useState<string>(); const [title, setTitle] = useState(''); const [capsuleId, setCapsuleId] = useState(''); const [saving, setSaving] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null); const stream = useRef<MediaStream | null>(null); const chunks = useRef<Blob[]>([]);
  useInitialCapsule(capsules, capsuleId, setCapsuleId);
  const stop = () => recorder.current?.state === 'recording' && recorder.current.stop();
  useEffect(() => () => { stop(); stream.current?.getTracks().forEach((track) => track.stop()); if (clip) URL.revokeObjectURL(clip); }, [clip]);
  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return notify('Voice recording is not supported in this browser.');
    try {
      setClip((current) => { if (current) URL.revokeObjectURL(current); return undefined; });
      const media = await navigator.mediaDevices.getUserMedia({ audio: true }); stream.current = media; chunks.current = [];
      const mimeType = supportedMime('audio'); const next = new MediaRecorder(media, mimeType ? { mimeType } : undefined); recorder.current = next;
      next.ondataavailable = (event) => { if (event.data.size) chunks.current.push(event.data); };
      next.onstop = () => { const objectUrl = URL.createObjectURL(new Blob(chunks.current, { type: next.mimeType || 'audio/webm' })); setClip((current) => { if (current) URL.revokeObjectURL(current); return objectUrl; }); media.getTracks().forEach((track) => track.stop()); setRecording(false); if (!title) setTitle(`Voice memory — ${stamp()}`); };
      next.start(); setRecording(true);
    } catch { notify('Microphone permission is needed to record a voice memory.'); }
  };
  const save = async () => { if (!clip || !title.trim() || !capsuleId) return notify('Record a clip, add a title, and choose an unlocked capsule.'); setSaving(true); try { const mediaUrl = await fetch(clip).then((response) => response.blob()).then((blob) => new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(blob); })); const saved = await archiveApi.createMemory(capsuleId, { kind: 'voice', title: title.trim(), mediaUrl, fileName: `${title.trim()}.webm` }); onSaved(saved); notify('Voice memory saved to your archive.'); } catch (error) { notify(error instanceof Error ? error.message : 'Could not save this voice memory.'); } finally { setSaving(false); } };
  const voice = memories.filter((memory) => memory.kind === 'voice' && String(memory.capsuleId) === capsuleId);
  return <div className="content studioPage"><PageHeader eyebrow="SOUND ARCHIVE" title="Voice studio" description="Record a thought, play it back, and keep it in an open capsule." /><section className="studioGrid"><div className="recorderPanel"><div className={`recordOrb${recording ? ' active' : ''}`}><Mic size={32} /></div><p className="overline">{recording ? 'RECORDING NOW' : clip ? 'READY TO SAVE' : 'MICROPHONE READY'}</p><h2>{recording ? 'Capture the moment.' : clip ? 'Listen before you save.' : 'Your voice belongs here.'}</h2>{clip && <audio className="studioPlayback" controls src={clip} />}<div className="recordActions"><button className={recording ? 'dangerButton' : 'gold'} onClick={recording ? stop : () => void start()}>{recording ? <><Square size={16} />Stop recording</> : <><Mic size={16} />Start recording</>}</button>{clip && <button className="quiet" onClick={() => { URL.revokeObjectURL(clip); setClip(undefined); }}>Discard</button>}</div></div><div className="savePanel"><label className="studioField">Memory title<input value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} placeholder="Name this recording" /></label><CapsulePicker capsules={capsules} value={capsuleId} onChange={setCapsuleId} /><button className="gold" disabled={saving || !clip || !capsules.length} onClick={() => void save()}><Save size={16} />{saving ? 'Saving…' : 'Save voice memory'}</button>{!capsules.length && <p className="muted">Open a capsule first to save a recording.</p>}</div></section><MemoryList memories={voice} kind="voice" onDeleteMemory={onDeleteMemory} /></div>;
}

export function VideoStudioPage({ memories, capsules, onSaved, notify, onDeleteMemory }: StudioProps) {
  const [recording, setRecording] = useState(false); const [clip, setClip] = useState<string>(); const [title, setTitle] = useState(''); const [capsuleId, setCapsuleId] = useState(''); const [saving, setSaving] = useState(false);
  const preview = useRef<HTMLVideoElement>(null); const recorder = useRef<MediaRecorder | null>(null); const stream = useRef<MediaStream | null>(null); const chunks = useRef<Blob[]>([]);
  useInitialCapsule(capsules, capsuleId, setCapsuleId);
  const stop = () => recorder.current?.state === 'recording' && recorder.current.stop();
  useEffect(() => () => { stop(); stream.current?.getTracks().forEach((track) => track.stop()); if (clip) URL.revokeObjectURL(clip); }, [clip]);
  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return notify('Video recording is not supported in this browser.');
    try { setClip((current) => { if (current) URL.revokeObjectURL(current); return undefined; }); const media = await navigator.mediaDevices.getUserMedia({ video: true, audio: true }); stream.current = media; if (preview.current) { preview.current.srcObject = media; await preview.current.play().catch(() => undefined); } chunks.current = []; const mimeType = supportedMime('video'); const next = new MediaRecorder(media, mimeType ? { mimeType } : undefined); recorder.current = next; next.ondataavailable = (event) => { if (event.data.size) chunks.current.push(event.data); }; next.onstop = () => { const objectUrl = URL.createObjectURL(new Blob(chunks.current, { type: next.mimeType || 'video/webm' })); setClip((current) => { if (current) URL.revokeObjectURL(current); return objectUrl; }); media.getTracks().forEach((track) => track.stop()); if (preview.current) preview.current.srcObject = null; setRecording(false); if (!title) setTitle(`Video memory — ${stamp()}`); }; next.start(); setRecording(true); } catch { notify('Camera and microphone permission are needed to record a video memory.'); }
  };
  const save = async () => { if (!clip || !title.trim() || !capsuleId) return notify('Record a video, add a title, and choose an unlocked capsule.'); setSaving(true); try { const mediaUrl = await fetch(clip).then((response) => response.blob()).then((blob) => new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(blob); })); const saved = await archiveApi.createMemory(capsuleId, { kind: 'video', title: title.trim(), mediaUrl, fileName: `${title.trim()}.webm` }); onSaved(saved); notify('Video memory saved to your archive.'); } catch (error) { notify(error instanceof Error ? error.message : 'Could not save this video memory.'); } finally { setSaving(false); } };
  const videos = memories.filter((memory) => memory.kind === 'video' && String(memory.capsuleId) === capsuleId);
  return <div className="content studioPage"><PageHeader eyebrow="MOTION ARCHIVE" title="Video studio" description="Record a living moment and preserve it with care." /><section className="studioGrid videoGrid"><div className="cameraPanel"><video ref={preview} className="cameraPreview" muted playsInline>{clip && <source src={clip} />}</video>{!recording && !clip && <div className="cameraPlaceholder"><Camera size={32} /><span>Your camera preview will appear here</span></div>}{!recording && clip && <video className="recordedVideo" controls src={clip} />}</div><div className="savePanel"><p className="overline">{recording ? 'RECORDING NOW' : clip ? 'READY TO SAVE' : 'CAMERA READY'}</p><label className="studioField">Memory title<input value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} placeholder="Name this video" /></label><CapsulePicker capsules={capsules} value={capsuleId} onChange={setCapsuleId} /><div className="recordActions"><button className={recording ? 'dangerButton' : 'gold'} onClick={recording ? stop : () => void start()}>{recording ? <><Square size={16} />Stop recording</> : <><Video size={16} />Start recording</>}</button>{clip && <button className="quiet" onClick={() => { URL.revokeObjectURL(clip); setClip(undefined); }}>Discard</button>}</div><button className="gold" disabled={saving || !clip || !capsules.length} onClick={() => void save()}><Save size={16} />{saving ? 'Saving…' : 'Save video memory'}</button>{!capsules.length && <p className="muted">Open a capsule first to save a recording.</p>}</div></section><MemoryList memories={videos} kind="video" onDeleteMemory={onDeleteMemory} /></div>;
}

function MemoryList({ memories, kind, onDeleteMemory }: { memories: Memory[]; kind: 'voice' | 'video'; onDeleteMemory: (memory: Memory) => Promise<void> }) {
  const [deletingId, setDeletingId] = useState<string | number | null>(null);
  const deleteMemory = async (memory: Memory) => { setDeletingId(memory.id); try { await onDeleteMemory(memory); } finally { setDeletingId(null); } };
  return <section className="studioArchive"><div><p className="overline">SAVED RECORDINGS</p><h2>{kind === 'voice' ? 'Voice memories' : 'Video memories'}</h2></div><div className="recordingList">{memories.map((memory) => <article key={memory.id}><div className="recordingIcon">{kind === 'voice' ? <Mic size={17} /> : <Video size={17} />}</div><div><h3>{memory.title}</h3><small>{memory.date}</small></div>{memory.mediaUrl && (kind === 'voice' ? <audio controls preload="metadata" src={memory.mediaUrl} /> : <video controls preload="metadata" src={memory.mediaUrl} />)}<button type="button" className="memoryDelete" disabled={deletingId === memory.id} onClick={() => void deleteMemory(memory)} aria-label={`Delete ${memory.title}`}><Trash2 size={15} />{deletingId === memory.id ? 'Deleting' : 'Delete'}</button></article>)}{!memories.length && <p className="muted">No saved {kind} recordings are available in unlocked capsules.</p>}</div></section>;
}

export function MediaUploadPage({ capsules, onSaved, notify }: Pick<StudioProps, 'capsules' | 'onSaved' | 'notify'>) {
  const [capsuleId, setCapsuleId] = useState('');
  const [file, setFile] = useState<File>();
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  useInitialCapsule(capsules, capsuleId, setCapsuleId);
  const selectFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    if (!selected) return;
    const kind = selected.type.startsWith('image/') ? 'photo' : selected.type.startsWith('video/') ? 'video' : null;
    if (!kind) return notify('Choose an image or video file.');
    const maximum = kind === 'photo' ? 10 : 50;
    if (selected.size > maximum * 1024 * 1024) return notify(`${kind === 'photo' ? 'Images' : 'Videos'} must be ${maximum} MB or smaller.`);
    setFile(selected); setTitle(selected.name.replace(/\.[^.]+$/, '') || `${kind === 'photo' ? 'Photo' : 'Video'} memory`);
  };
  const save = async () => {
    if (!file || !title.trim() || !capsuleId) return notify('Choose a file, title it, and select a capsule.');
    const kind = file.type.startsWith('image/') ? 'photo' : 'video';
    setSaving(true);
    try {
      const mediaUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('Could not read this file.')); reader.readAsDataURL(file); });
      const saved = await archiveApi.createMemory(capsuleId, { kind, title: title.trim(), mediaUrl, fileName: file.name });
      onSaved(saved); setFile(undefined); setTitle(''); notify(`${kind === 'photo' ? 'Image' : 'Video'} saved to this capsule.`);
    } catch (error) { notify(error instanceof Error ? error.message : 'Could not save this file.'); }
    finally { setSaving(false); }
  };
  return <div className="content studioPage"><PageHeader eyebrow="MEDIA ARCHIVE" title="Upload a memory" description="Save an image or video directly into one unlocked capsule." /><section className="studioGrid"><div className="recorderPanel"><div className="recordOrb"><Upload size={32} /></div><h2>Choose a photo or video.</h2><p className="muted">Images up to 10 MB and videos up to 50 MB are stored privately with the selected capsule.</p><label className="gold" htmlFor="memory-media-file"><Image size={16} />Choose file</label><input id="memory-media-file" className="visuallyHidden" type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm" onChange={selectFile} />{file && <p className="muted">Selected: {file.name}</p>}</div><div className="savePanel"><label className="studioField">Memory title<input value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} placeholder="Name this memory" /></label><CapsulePicker capsules={capsules} value={capsuleId} onChange={setCapsuleId} /><button className="gold" disabled={saving || !file || !capsuleId} onClick={() => void save()}><Save size={16} />{saving ? 'Saving…' : 'Save uploaded memory'}</button>{!capsules.length && <p className="muted">Unlock a capsule first to upload media.</p>}</div></section></div>;
}
