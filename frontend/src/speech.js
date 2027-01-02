// The browser has one speech queue, shared by every Read aloud button.
let current;
let audio;
const synth = window.speechSynthesis;
function localVoices() {
  try {
    return synth?.getVoices().filter((voice) => voice.localService) || [];
  } catch {
    return [];
  }
}
localVoices(); // Start loading the voice list before the first click.

const hasKannada = (text) => /[\u0c80-\u0cff]/u.test(text);

export function* speechParts(text, preferred) {
  // A Kannada explanation may begin with an English term or contain acronyms.
  // Keep one speaker per sentence and use the answer's own language in history.
  const kannadaAnswer = preferred === "kn" && hasKannada(text);
  const clean = text.replace(/\*{2}|^#+\s+|^[•-]\s+/gm, "").trim();
  for (const sentence of clean.split(/(?<=[.!?।])\s+|\n\s*\n/u)) {
    const language = kannadaAnswer || hasKannada(sentence) ? "kn" : "en";
    let rest = sentence.replace(/\s+/g, " ").trim();
    while (rest) {
      // Keep the first request short and split long sentences at a clause.
      let end = rest.length;
      if (end > 160) {
        const prefix = rest.slice(0, 160);
        const comma = prefix.lastIndexOf(", ");
        end = comma > 80 ? comma + 1 : prefix.lastIndexOf(" ");
        if (end < 1) end = /[\uD800-\uDBFF]/.test(rest[159]) ? 159 : 160;
      }
      const part = rest.slice(0, end).trim();
      if (/[\p{L}\p{N}]/u.test(part)) yield { text: part, language };
      rest = rest.slice(end).trimStart();
    }
  }
}

export function stopReading() {
  const session = current;
  if (!session) return;
  current = null;
  clearTimeout(session.timeout);
  session.controller?.abort();
  if (session.utterance) synth.cancel();
  session.source?.stop();
  session.done();
}

export function pauseReading() {
  if (!current) return;
  current.paused = true;
  if (current.utterance) synth.pause();
  if (current.source) audio.suspend();
}

export function resumeReading() {
  if (!current?.paused) return;
  current.paused = false;
  if (current.utterance) synth.resume();
  else if (current.source) audio.resume();
  else current.next();
}

async function loadClip(session, { text, language }) {
  if (!audio) return null;
  const controller = new AbortController();
  session.controller = controller;
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch("/api/speech", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Study": "1" },
      body: JSON.stringify({ text, language, speed: session.speed }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const buffer = await audio.decodeAudioData(await response.arrayBuffer());
    if (!buffer.getChannelData(0).some((sample) => Math.abs(sample) > 0.001))
      return null;
    return buffer;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function playClip(session, part, following) {
  session.loading = true;
  const buffer = await (part.buffer || loadClip(session, part));
  if (session !== current) return;
  if (!buffer || (audio.state !== "running" && !session.paused))
    throw Error("Audio unavailable");
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.connect(audio.destination);
  session.loading = false;
  session.source = source;
  source.onended = () => {
    source.disconnect();
    session.source = null;
    session.next();
  };
  if (session.paused) audio.suspend();
  source.start();
  // Only prepare one more sentence, while the current one is audible.
  if (
    following &&
    !session.deviceVoice &&
    !session.failedClip.has(following.language)
  )
    following.buffer = loadClip(session, following);
}

export function speak(value, notify = () => {}, done = () => {}, language) {
  stopReading();
  const parts = speechParts(value || "", language);
  let queued = parts.next().value;
  const speed = Math.min(
    2,
    Math.max(0.5, Number(document.body.dataset.speed) || 1),
  );
  const session = {
    speed,
    done,
    next,
    failedNative: new Set(),
    failedClip: new Set(),
    deviceVoice: document.body.dataset.deviceVoice === "true",
  };
  current = session;
  // Unlock playback in the click handler, before any asynchronous requests.
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") audio.resume().catch(() => {});
  } catch {
    // Native speech can still work without Web Audio.
  }

  function next() {
    if (session !== current || session.paused || session.loading) return;
    const part = queued;
    if (!part) {
      stopReading();
      if (!session.started) notify("There is no readable text here.");
      return;
    }
    session.started = true;
    queued = parts.next().value;
    play(part);
  }

  function play(part) {
    const voices = localVoices().filter(
      (v) => v.lang.toLowerCase().split(/[-_]/)[0] === part.language,
    );
    const voice =
      voices.find((v) => /natural|neural|premium/i.test(v.name)) ||
      voices.find((v) => /^en[-_]US$/i.test(v.lang)) ||
      voices[0];
    const canSpeak =
      voice &&
      window.SpeechSynthesisUtterance &&
      !session.failedNative.has(part.language);
    const preferClip = !session.deviceVoice || !canSpeak;
    if (preferClip && !session.failedClip.has(part.language)) {
      playClip(session, part, queued).catch(() => {
        if (current !== session) return;
        clearTimeout(session.timeout);
        session.loading = false;
        session.failedClip.add(part.language);
        if (session.paused) {
          session.next = () => {
            session.next = next;
            play(part);
          };
          return;
        }
        play(part);
      });
      return;
    }
    if (!canSpeak) {
      stopReading();
      notify(
        "Couldn’t play speech. Allow sound for this site and check the local server.",
      );
      return;
    }

    const utterance = new SpeechSynthesisUtterance(part.text);
    session.utterance = utterance;
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = speed;
    const active = () => session === current && session.utterance === utterance;
    function retry() {
      if (!active()) return;
      clearTimeout(session.timeout);
      session.utterance = null;
      synth.cancel();
      session.failedNative.add(part.language);
      play(part);
    }
    utterance.onerror = retry;
    utterance.onstart = () => {
      if (active()) clearTimeout(session.timeout);
    };
    utterance.onend = () => {
      if (!active()) return;
      clearTimeout(session.timeout);
      session.utterance = null;
      next();
    };
    session.timeout = setTimeout(retry, 4000);
    try {
      if (synth.paused) synth.resume();
      synth.speak(utterance);
    } catch {
      retry();
    }
  }
  next();
  return () => {
    if (current === session) stopReading();
  };
}

window.addEventListener("pagehide", stopReading);
