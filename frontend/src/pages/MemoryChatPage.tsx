import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUp, Bot, Image, MessageSquarePlus, ShieldCheck, Sparkles, Trash2, X } from 'lucide-react';
import { archiveApi } from '../services/archiveApi';

type ChatMedia = { id: string; type: 'image' | 'video'; mime_type: string; media_url: string; filename: string; src?: string };
type ChatReference = { id: string; title: string; created_at?: string; similarity: number; media: ChatMedia[] };
type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string; created_at: string; references: ChatReference[]; optimistic?: boolean };
type Conversation = { id: string; title: string; created_at: string; updated_at: string };

const prompts = [
  'What did I say about my career goals?',
  'What made me feel hopeful recently?',
  'What moments keep appearing in my memories?',
];

const formatTime = (value: string) => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
};

const hydrateMessages = async (items: { id: string; role: 'user' | 'assistant'; content: string; created_at: string; references: ChatReference[] }[]): Promise<ChatMessage[]> => Promise.all(items.map(async (item) => ({
  ...item,
  references: await Promise.all((item.references ?? []).map(async (reference) => ({
    ...reference,
    media: await Promise.all((reference.media ?? []).map(async (media) => ({ ...media, src: await archiveApi.loadPrivateMedia(media.media_url) }))),
  }))),
})));

export function MemoryChatPage() {
  const [draft, setDraft] = useState('');
  const [conversationId, setConversationId] = useState('');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState('');
  const [error, setError] = useState('');
  const [lightbox, setLightbox] = useState<ChatMedia | null>(null);
  const [thinkingStep, setThinkingStep] = useState(0);
  const composer = useRef<HTMLTextAreaElement | null>(null);
  const endOfMessages = useRef<HTMLDivElement | null>(null);

  const openConversation = async (id: string) => {
    setLoadingHistory(true); setError('');
    try {
      const result = await archiveApi.getConversation(id);
      setConversationId(result.id);
      setMessages(await hydrateMessages(result.messages));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'This conversation could not be opened.'); }
    finally { setLoadingHistory(false); }
  };

  useEffect(() => {
    let active = true;
    void archiveApi.getConversations().then(async (items) => {
      if (!active) return;
      setConversations(items);
      if (!items.length) return;
      const result = await archiveApi.getConversation(items[0].id);
      if (!active) return;
      setConversationId(result.id);
      setMessages(await hydrateMessages(result.messages));
    }).catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : 'Your saved chats could not be loaded.'); })
      .finally(() => { if (active) setLoadingHistory(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => { endOfMessages.current?.scrollIntoView({ behavior: sending ? 'smooth' : 'auto', block: 'end' }); }, [messages, sending, loadingHistory]);
  useEffect(() => {
    if (!sending) { setThinkingStep(0); return; }
    const timer = window.setInterval(() => setThinkingStep((current) => (current + 1) % 3), 850);
    return () => window.clearInterval(timer);
  }, [sending]);

  const startFresh = () => {
    setConversationId(''); setMessages([]); setDraft(''); setError('');
    window.requestAnimationFrame(() => composer.current?.focus());
  };

  const removeConversation = async (id: string) => {
    if (!window.confirm('Delete this conversation? Its messages cannot be restored.')) return;
    setDeletingId(id); setError('');
    try {
      await archiveApi.deleteConversation(id);
      const remaining = conversations.filter((conversation) => conversation.id !== id);
      setConversations(remaining);
      if (conversationId === id) {
        if (remaining[0]) await openConversation(remaining[0].id);
        else startFresh();
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'This conversation could not be deleted.'); }
    finally { setDeletingId(''); }
  };

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const question = draft.trim();
    if (!question || sending) return;
    const optimisticId = `new-${Date.now()}`;
    const createdAt = new Date().toISOString();
    setDraft(''); setSending(true); setError('');
    setMessages((current) => [...current, { id: optimisticId, role: 'user', content: question, created_at: createdAt, references: [], optimistic: true }]);
    try {
      const result = await archiveApi.chatWithPast(question, conversationId || undefined);
      const references = await Promise.all(result.references.map(async (reference) => ({
        ...reference,
        media: await Promise.all(reference.media.map(async (media) => ({ ...media, src: await archiveApi.loadPrivateMedia(media.media_url) }))),
      })));
      setConversationId(result.conversation_id);
      setMessages((current) => [
        ...current.filter((message) => message.id !== optimisticId),
        { id: result.user_message.id, role: 'user', content: result.user_message.content, created_at: result.user_message.created_at, references: [] },
        { id: result.assistant_message.id, role: 'assistant', content: result.assistant_message.content, created_at: result.assistant_message.created_at, references },
      ]);
      setConversations((current) => [{ id: result.conversation_id, title: question.slice(0, 100), created_at: result.user_message.created_at, updated_at: result.assistant_message.created_at }, ...current.filter((item) => item.id !== result.conversation_id)]);
    } catch (reason) {
      setMessages((current) => current.filter((message) => message.id !== optimisticId));
      setDraft(question);
      setError(reason instanceof Error ? reason.message : 'Echo could not answer right now. Please try again.');
    } finally { setSending(false); }
  };

  return <div className="memoryChat">
    <aside className="memoryChatSidebar" aria-label="Saved conversations">
      <div className="memoryChatBrand"><span className="memoryChatBrandIcon"><Bot size={18} /></span><div><p>ECHOVAULT</p><b>Memory AI</b></div></div>
      <button type="button" className="memoryChatNew" onClick={startFresh} disabled={sending || loadingHistory}><MessageSquarePlus size={17} />New conversation</button>
      <div className="memoryChatSidebarHead"><span>RECENT CHATS</span><small>{conversations.length}</small></div>
      <div className="memoryChatThreads">{conversations.map((conversation) => <div key={conversation.id} className={`memoryChatThread ${conversation.id === conversationId ? 'active' : ''}`}>
        <button type="button" className="memoryChatThreadOpen" onClick={() => void openConversation(conversation.id)} disabled={sending || loadingHistory || deletingId === conversation.id}><b>{conversation.title || 'Untitled conversation'}</b><small>{formatTime(conversation.updated_at)}</small></button>
        <button type="button" className="memoryChatThreadDelete" disabled={sending || loadingHistory || deletingId === conversation.id} onClick={() => void removeConversation(conversation.id)} aria-label={`Delete ${conversation.title || 'conversation'}`} title="Delete conversation"><Trash2 size={14} /></button>
      </div>)}</div>
      {!loadingHistory && !conversations.length && <p className="memoryChatNoThreads">Your chats will appear here after the first message.</p>}
      <div className="memoryChatPrivacy"><ShieldCheck size={15} /><span>Only unlocked memories are searched.</span></div>
    </aside>

    <main className="memoryChatMain">
      <header className="memoryChatHeader"><div><p className="memoryChatEyebrow"><Sparkles size={13} />PRIVATE MEMORY COMPANION</p><h1>Ask what matters.<br /><em>Remember with context.</em></h1><p>Echo uses your saved, unlocked memories as context and names the sources behind every answer.</p></div><div className="memoryChatStatus"><i />Ready to reflect</div></header>
      <section className="memoryChatConversation" aria-live="polite" aria-relevant="additions">
        {loadingHistory && <div className="memoryChatLoading"><i />Loading your conversation…</div>}
        {!loadingHistory && !messages.length && <div className="memoryChatWelcome"><div className="memoryChatWelcomeIcon"><Bot size={26} /></div><p className="memoryChatEyebrow">START A NEW THREAD</p><h2>What would you like to revisit?</h2><p>Ask in your own words. Echo will look for related moments, notes, and media in your archive.</p><div className="memoryChatPrompts">{prompts.map((prompt) => <button type="button" key={prompt} onClick={() => { setDraft(prompt); window.requestAnimationFrame(() => composer.current?.focus()); }}>{prompt}</button>)}</div></div>}
        {messages.map((message) => <article key={message.id} className={`memoryChatMessage ${message.role}`}>
          <div className="memoryChatAvatar" aria-hidden="true">{message.role === 'assistant' ? <Bot size={17} /> : 'You'}</div><div className="memoryChatBubble">{message.role === 'assistant' && <div className="memoryChatReplyLabel"><Bot size={12} />ECHO <span>Grounded reply</span></div>}<p>{message.content}</p>
            {message.references.length > 0 && <div className="memoryChatSources"><div><b>Memory sources</b><span>{message.references.length} matched</span></div>{message.references.map((reference) => <section key={reference.id} className="memoryChatSource"><div><b>{reference.title}</b><small>{reference.created_at ? new Date(reference.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' }) : 'Saved memory'} · Semantic match</small></div>{reference.media.map((media) => media.src ? <button key={media.id} type="button" className="memoryChatMedia" onClick={() => setLightbox(media)}>{media.type === 'image' ? <img src={media.src} alt={media.filename || reference.title} /> : <video muted preload="metadata" src={media.src} />}<span>{media.filename || 'Open media'}</span></button> : null)}</section>)}</div>}
            {!message.optimistic && <time dateTime={message.created_at}>{formatTime(message.created_at)}</time>}
          </div>
        </article>)}
        {sending && <div className="memoryChatThinking"><span><i /><i /><i /></span>{['Searching your relevant memories…', 'Connecting the important details…', 'Writing a grounded reply…'][thinkingStep]}</div>}
        <div ref={endOfMessages} />
      </section>
      {error && <div className="memoryChatError" role="alert"><span>{error}</span><button type="button" onClick={() => setError('')} aria-label="Dismiss error"><X size={16} /></button></div>}
      <form className="memoryChatComposer" onSubmit={send}><textarea ref={composer} value={draft} rows={1} maxLength={4000} disabled={sending || loadingHistory} placeholder="Ask about a person, place, feeling, or moment…" onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} /><button type="submit" disabled={!draft.trim() || sending || loadingHistory} aria-label="Send message"><ArrowUp size={19} /></button><div><span>Enter to send · Shift + Enter for a new line</span><span>{draft.length}/4000</span></div></form>
    </main>
    {lightbox && <div className="memoryChatLightbox" role="dialog" aria-modal="true" aria-label="Memory media" onClick={() => setLightbox(null)}><button type="button" onClick={() => setLightbox(null)} aria-label="Close media"><X size={18} /></button>{lightbox.type === 'image' ? <img src={lightbox.src} alt={lightbox.filename} /> : <video controls autoPlay src={lightbox.src} />}</div>}
  </div>;
}
