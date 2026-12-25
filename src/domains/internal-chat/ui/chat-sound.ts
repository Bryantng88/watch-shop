"use client";

import type { ChatBootstrap, ChatConversation } from "../shared/chat.types";
import { ChatSoundTracker, chatSequence, type ChatSoundEvent } from "../shared/chat-sound-policy";

/** A short, quiet UI chirp. No audio download or media permission is needed. */
export function playChatChirp(context: BaseAudioContext): boolean {
  try {
    const oscillator = context.createOscillator(), gain = context.createGain(), now = context.currentTime;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, now);
    oscillator.frequency.exponentialRampToValueAtTime(660, now + 0.12);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    oscillator.connect(gain); gain.connect(context.destination);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    oscillator.start(now); oscillator.stop(now + 0.2);
    return true;
  } catch { return false; }
}

type Ledger = { lastPlayedAt: number; rooms: Array<ChatSoundEvent & { at: number }>; messages: Array<{ id: string; at: number }> };

/** One controller per shared chat store, including dock and full-page consumers. */
export function createChatSound(userId: string, readingRoom: () => string | null) {
  const preferenceKey = `watchshop:internal-chat:sound:v1:${userId}`;
  const ledgerKey = `watchshop:internal-chat:sound-ledger:v1:${userId}`;
  const tracker = new ChatSoundTracker(), listeners = new Set<() => void>();
  let enabled = false, connected = false, audio: AudioContext | undefined, intent = 0, sessionPreference: boolean | undefined;
  let ledger: Ledger = { lastPlayedAt: 0, rooms: [], messages: [] };
  const emit = (value: boolean) => { if (enabled !== value) { enabled = value; listeners.forEach(fn => fn()); } };
  function storedPreference() { if (sessionPreference !== undefined) return sessionPreference; try { return localStorage.getItem(preferenceKey) === "on"; } catch { return enabled; } }
  function readLedger() {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(ledgerKey) || "null");
      if (stored && typeof stored === "object" && "rooms" in stored && Array.isArray(stored.rooms)) {
        const value = stored as Ledger;
        ledger = { lastPlayedAt: Number.isFinite(value.lastPlayedAt) ? value.lastPlayedAt : 0, rooms: value.rooms.filter(room => room && typeof room.id === "string" && typeof room.sequence === "string" && Number.isFinite(room.at)).slice(0, 100), messages: Array.isArray(value.messages) ? value.messages.filter(message => message && typeof message.id === "string" && Number.isFinite(message.at)).slice(0,100) : [] };
      }
    } catch { /* Keep the in-memory watermark when storage is unavailable. */ }
    return ledger;
  }
  function remember(events: ChatSoundEvent[], played: boolean, now: number) {
    const rooms = new Map(ledger.rooms.map(room => [room.id, room]));
    const messages = new Map(ledger.messages.map(message => [message.id, message]));
    for (const event of events) {
      if (chatSequence(event.sequence) > chatSequence(rooms.get(event.id)?.sequence || "0")) rooms.set(event.id, { ...event, at: now });
      if (event.messageId) messages.set(event.messageId, { id: event.messageId, at: now });
    }
    ledger = { lastPlayedAt: played ? now : ledger.lastPlayedAt, rooms: [...rooms.values()].sort((a, b) => b.at - a.at).slice(0, 100), messages: [...messages.values()].sort((a,b)=>b.at-a.at).slice(0,100) };
    try { localStorage.setItem(ledgerKey, JSON.stringify(ledger)); } catch { /* In-memory deduplication still works. */ }
  }
  async function unlock() {
    if (!connected) return false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const Audio = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Audio) return false;
      if (!audio || audio.state === "closed") audio = new Audio();
      const current = audio;
      if (current.state !== "running") {
        const resumed = await Promise.race([current.resume().then(()=>true), new Promise<boolean>(resolve=>{timeout=setTimeout(()=>resolve(false),2000);})]);
        if (!resumed) { if (audio === current) closeAudio(); return false; }
      }
      return connected && audio === current && current.state === "running";
    } catch { return false; }
    finally { if (timeout) clearTimeout(timeout); }
  }
  const gesture = () => { if (enabled) void unlock(); };
  function closeAudio() {
    const previous = audio; audio = undefined;
    if (previous && previous.state !== "closed") void previous.close().catch(() => {});
  }
  const storage = (event: StorageEvent) => { if (event.key === preferenceKey || event.key === null) { intent++; sessionPreference = undefined; emit(storedPreference()); if (!enabled) closeAudio(); } };
  function stop() {
    connected = false; intent++;
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", storage);
      window.removeEventListener("pointerdown", gesture, true);
      window.removeEventListener("keydown", gesture, true);
    }
    closeAudio();
  }
  return {
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    getSnapshot: () => enabled,
    getServerSnapshot: () => false,
    start() {
      if (connected || typeof window === "undefined") return;
      connected = true; emit(storedPreference());
      window.addEventListener("storage", storage);
      window.addEventListener("pointerdown", gesture, true);
      window.addEventListener("keydown", gesture, true);
    },
    stop,
    reset() { stop(); tracker.reset(); emit(false); },
    async setEnabled(value: boolean) {
      const request = ++intent;
      if (value && !await unlock()) return false;
      if (!connected || request !== intent) return false;
      emit(value);
      if (!value) closeAudio();
      try { localStorage.setItem(preferenceKey, value ? "on" : "off"); sessionPreference = undefined; } catch { sessionPreference = value; }
      return true;
    },
    async preview() { return enabled && await unlock() && !!audio && playChatChirp(audio); },
    handlePush(id: string, messageId: string, allowSound: boolean, room?: ChatConversation) {
      if (!id || !messageId || !connected || !enabled || !storedPreference()) return false;
      const saved = readLedger(), now = Date.now();
      if (saved.messages.some(message => message.id === messageId)) return true;
      if (document.visibilityState !== "visible" || !document.hasFocus()) return false;
      const event = { id, sequence: "0", messageId };
      // Older workers and late handshakes keep their OS sound; suppress the later poll's chirp.
      if (!allowSound || !room) { remember([event], false, now); return false; }
      if (room.muted) { remember([event], false, now); return true; }
      if (room.isVault) { remember([event], false, now); return false; }
      if (readingRoom() === id) { remember([event], false, now); return true; }
      if (audio?.state !== "running") return false;
      const play = now - saved.lastPlayedAt >= 1500;
      if (play && !playChatChirp(audio)) return false;
      remember([event], play, now);
      return true;
    },
    observe(bootstrap: ChatBootstrap) {
      const now = Date.now(), events = tracker.observe(bootstrap.conversations, userId, now);
      // Background delivery keeps the existing browser-push behavior and its OS sound.
      // Only the focused web tab may play a custom sound. Push uses the same message ledger.
      if (!events.length || !connected || !enabled || !storedPreference() || document.visibilityState !== "visible" || !document.hasFocus()) return;
      const saved = readLedger();
      const candidates = events.filter(event => chatSequence(event.sequence) > chatSequence(saved.rooms.find(room => room.id === event.id)?.sequence || "0"));
      const seen = (event: ChatSoundEvent) => !!event.messageId && saved.messages.some(message => message.id === event.messageId);
      const duplicates = candidates.filter(seen);
      if (duplicates.length) remember(duplicates, false, now);
      const fresh = candidates.filter(event => !seen(event));
      if (!fresh.length) return;
      const reading = readingRoom(), quiet = fresh.filter(event => event.id === reading), audible = fresh.filter(event => event.id !== reading);
      const ready = audio?.state === "running";
      if (audible.length && ready) {
        const play = now - saved.lastPlayedAt >= 1500;
        remember(fresh, play, now);
        if (play && audio && document.hasFocus()) playChatChirp(audio);
      } else if (quiet.length) remember(quiet, false, now);
    },
  };
}
