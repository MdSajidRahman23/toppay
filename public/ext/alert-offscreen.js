// Plays the alert beep. Different patterns so you can tell New vs Return data by ear:
//   new    -> 2 high beeps         (Pending Check)
//   return -> 3 rising lower beeps (Pending Review)
//   both   -> high pair, then the rising triple
let ctx = null, beepTimer = null, stopTimer = null;

const PATTERNS = {
  new:    { gap: 900,  type: "square",   notes: [[880, 0], [880, 0.25]] },
  return: { gap: 1300, type: "triangle", notes: [[523, 0], [659, 0.22], [784, 0.44]] },
  both:   { gap: 1700, type: "square",   notes: [[880, 0], [880, 0.25], [523, 0.7], [659, 0.92], [784, 1.14]] },
  stale:  { gap: 2200, type: "sawtooth", notes: [[660, 0], [440, 0.32], [660, 0.64]] }
};

function beepOnce(kind) {
  const p = PATTERNS[kind] || PATTERNS.new;
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") ctx.resume();
  const t = ctx.currentTime;
  p.notes.forEach(([freq, off]) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = p.type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t + off);
    g.gain.exponentialRampToValueAtTime(0.3, t + off + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + off + 0.18);
    o.connect(g).connect(ctx.destination);
    o.start(t + off);
    o.stop(t + off + 0.2);
  });
}

function stop() {
  clearInterval(beepTimer);
  clearTimeout(stopTimer);
  beepTimer = stopTimer = null;
}

chrome.runtime.onMessage.addListener(msg => {
  if (msg.target !== "offscreen") return;
  if (msg.type === "start") {
    stop();
    const kind = PATTERNS[msg.kind] ? msg.kind : "new";
    beepOnce(kind);
    beepTimer = setInterval(() => beepOnce(kind), PATTERNS[kind].gap);
    const seconds = Number(msg.seconds);
    // seconds <= 0 means persistent alarm; it stops only on an explicit stop message.
    if (Number.isFinite(seconds) && seconds > 0) stopTimer = setTimeout(stop, seconds * 1000);
  } else if (msg.type === "stop") {
    stop();
  }
});
