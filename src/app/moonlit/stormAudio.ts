import { beats } from "./stormPlan";

// Each cue starts from simulation time. Slow frames or a delayed launch can't
// fire the thunder, collision or landing before the corresponding movement.
const cues = [
  [0.49, 0.72, 2.23], // jets
  [2.27, 2.23, 5.1], // thunder
  [beats.clash, 5.39, 8.3],
  [beats.burst, 8.3, 9.6],
  [9.55, 9.6, 14.3], // sleigh bells
  [beats.touchdown - 0.64, 15.3, 17.55], // cape and touchdown
];

export function stormAudio() {
  let context: AudioContext | undefined, buffer: AudioBuffer | undefined;
  let pending: Promise<void> | undefined;
  let active: AudioBufferSourceNode | undefined,
    last = -1,
    muted = false,
    disposed = false,
    generation = 0;
  function stop() {
    generation++;
    active?.stop();
    active?.disconnect();
    active = undefined;
    last = -1;
  }
  function unlock() {
    if (disposed || muted || !window.AudioContext) return;
    const ctx = (context ??= new AudioContext());
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    pending ??= fetch("/sounds/winter-storm.mp3")
      .then((res) => res.arrayBuffer())
      .then((data) => ctx.decodeAudioData(data))
      .then((data) => {
        buffer = data;
      })
      .catch(() => {
        pending = undefined;
      });
  }
  function play(offset: number, duration: number) {
    if (!buffer || !context || duration < 0.02) return;
    const ctx = context,
      src = ctx.createBufferSource(),
      gain = ctx.createGain();
    src.buffer = buffer;
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.68, now + 0.008);
    gain.gain.setValueAtTime(0.68, now + duration - 0.01);
    gain.gain.linearRampToValueAtTime(0, now + duration);
    src.connect(gain).connect(ctx.destination);
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
    };
    src.start(now, offset, duration);
    active = src;
  }
  return {
    tap() {
      if (muted) return;
      stop();
      const token = generation,
        tapped = performance.now();
      unlock();
      if (buffer) play(0, 0.38);
      else
        void pending?.then(() => {
          if (token === generation && performance.now() - tapped < 220)
            play(0, 0.38);
        });
    },
    sync(age: number) {
      if (muted || !buffer) return;
      if (age < 0) {
        if (last !== -1) stop();
        return;
      }
      let index = cues.length - 1;
      while (index >= 0 && age < cues[index][0]) index--;
      if (index === last) return;
      stop();
      last = index;
      if (index < 0) return;
      const [start, offset, end] = cues[index];
      const position = offset + age - start;
      play(position, end - position);
    },
    mute(value: boolean) {
      muted = value;
      if (value) stop();
      else unlock();
    },
    stop,
    dispose() {
      disposed = true;
      stop();
      void context?.close();
    },
  };
}
