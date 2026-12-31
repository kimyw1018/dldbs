(() => {
  "use strict";

  window.OpArt = window.OpArt || {};

  // Demo synth scheduler constants
  const BPM = 124;
  const STEP_DUR = 60 / BPM / 4; // 16th note

  // Patterns (16 steps)
  const KICK_PATTERN =  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,1,0];
  const CLAP_PATTERN =  [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0];
  const CHH_PATTERN =   [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,1];
  const OHH_PATTERN =   [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,0,0,0];
  // Bassline MIDI notes (0 = rest) - dark hypnotic minor groove
  const BASS_PATTERN =  [
    36, 0, 36, 39,
    0, 36, 43, 0,
    36, 0, 41, 0,
    39, 0, 34, 39
  ];
  // Subtle mid synth pluck to excite mid/high bands
  const PLUCK_PATTERN = [
    0, 0, 0, 63,
    0, 0, 60, 0,
    0, 0, 67, 0,
    0, 62, 0, 60
  ];

  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function bandAverage(arr, startHz, endHz, sampleRate, fftSize) {
    const binHz = sampleRate / fftSize;
    const start = Math.max(0, Math.floor(startHz / binHz));
    const end = Math.min(arr.length - 1, Math.ceil(endHz / binHz));
    if (end < start) return 0;
    let sum = 0;
    for (let i = start; i <= end; i++) sum += arr[i];
    return sum / ((end - start + 1) * 255);
  }

  function createAudioEngine(callbacks = {}) {
    let sensitivity = 1.0;
    let volume = 0.85;
    let isMuted = false;
    let activeSource = "none"; // "none" | "demo" | "file"
    let isDemoPlaying = false;
    let isFilePlaying = false;
    let fileLoaded = false;
    let fileName = "";
    let objectUrl = null;

    // Audio graph:
    //   masterGain -> analyser (always active for visuals)
    //   masterGain -> outputGain -> destination (controls speaker volume & mute)
    let audioCtx = null;
    let analyser = null;
    let masterGain = null;
    let outputGain = null;
    let freqData = null;
    let timeData = null;
    let mediaEl = null;
    let mediaSource = null;
    let noiseBuffer = null;

    // Demo synth scheduler state
    let schedulerTimer = null;
    let nextStepTime = 0;
    let currentStep = 0;

    // Audio energy metrics (smoothed + beat impulse)
    const metrics = {
      bass: 0,
      mid: 0,
      high: 0,
      bassRaw: 0,
      prevBass: 0,
      beat: 0,
      energy: 0
    };

    function notifyState() {
      if (callbacks.onStateChange) {
        callbacks.onStateChange(getState());
      }
    }

    function notifyError(message) {
      if (callbacks.onError) {
        callbacks.onError(message);
      }
    }

    function getState() {
      return {
        activeSource,
        isDemoPlaying,
        isFilePlaying,
        fileLoaded,
        fileName,
        volume,
        isMuted
      };
    }

    function getTargetGain() {
      // Quadratic curve matches human loudness perception much better than linear gain.
      return isMuted ? 0 : volume * volume;
    }

    function applyOutputGain() {
      if (!outputGain || !audioCtx) return;
      const target = getTargetGain();
      if (audioCtx.state !== "running") {
        outputGain.gain.value = target;
        return;
      }
      const now = audioCtx.currentTime;
      outputGain.gain.cancelScheduledValues(now);
      outputGain.gain.setValueAtTime(outputGain.gain.value, now);
      outputGain.gain.linearRampToValueAtTime(target, now + 0.012);
    }

    function setVolume(val) {
      const clamped = Math.max(0, Math.min(1, Number(val)));
      if (!Number.isFinite(clamped)) return;
      volume = clamped;
      if (volume > 0 && isMuted) {
        isMuted = false;
      }
      applyOutputGain();
      notifyState();
    }

    function toggleMute() {
      isMuted = !isMuted;
      applyOutputGain();
      notifyState();
    }

    function mapPlayError(err) {
      if (!err) return "오디오를 재생할 수 없습니다.";
      if (err.name === "AbortError") return null;
      if (err.name === "NotAllowedError") return "자동 재생이 차단되었습니다. 재생 버튼을 눌러주세요.";
      if (err.name === "NotSupportedError") return "지원되지 않는 오디오 형식입니다.";
      return "오디오를 재생할 수 없습니다.";
    }

    function ensureAudio() {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AC();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.85;

        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.78;
        analyser.minDecibels = -88;
        analyser.maxDecibels = -12;

        // Parallel routing: analyser taps raw mix while outputGain independently controls speaker volume/mute.
        outputGain = audioCtx.createGain();
        outputGain.gain.value = getTargetGain();

        masterGain.connect(analyser);
        masterGain.connect(outputGain);
        outputGain.connect(audioCtx.destination);

        freqData = new Uint8Array(analyser.frequencyBinCount);
        timeData = new Uint8Array(analyser.fftSize);

        // Create reusable white noise buffer for hi-hats & clap
        const length = audioCtx.sampleRate * 0.6;
        noiseBuffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume();
      }
    }

    function triggerKick(time, accent) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(148, time);
      osc.frequency.exponentialRampToValueAtTime(52, time + 0.055);
      osc.frequency.exponentialRampToValueAtTime(36, time + 0.28);

      const peak = accent ? 0.95 : 0.72;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(peak, time + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.34);

      // Subtle click transient for punch
      const clickOsc = audioCtx.createOscillator();
      const clickGain = audioCtx.createGain();
      clickOsc.type = "triangle";
      clickOsc.frequency.setValueAtTime(320, time);
      clickOsc.frequency.exponentialRampToValueAtTime(80, time + 0.018);
      clickGain.gain.setValueAtTime(0.24 * peak, time);
      clickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.02);

      osc.connect(gain);
      gain.connect(masterGain);
      clickOsc.connect(clickGain);
      clickGain.connect(masterGain);

      osc.start(time);
      osc.stop(time + 0.36);
      clickOsc.start(time);
      clickOsc.stop(time + 0.025);
    }

    function triggerBass(time, midi, step) {
      const osc = audioCtx.createOscillator();
      const sub = audioCtx.createOscillator();
      const filter = audioCtx.createBiquadFilter();
      const gain = audioCtx.createGain();

      const freq = midiToFreq(midi);
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, time);
      sub.type = "triangle";
      sub.frequency.setValueAtTime(freq * 0.5, time);

      const modCutoff = 260 + (step % 4 === 2 ? 320 : 120) + Math.sin(step * 0.7) * 140;
      filter.type = "lowpass";
      filter.Q.setValueAtTime(5.2, time);
      filter.frequency.setValueAtTime(modCutoff * 1.9, time);
      filter.frequency.exponentialRampToValueAtTime(Math.max(120, modCutoff * 0.45), time + 0.16);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.32, time + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.19);

      osc.connect(filter);
      sub.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);

      osc.start(time);
      sub.start(time);
      osc.stop(time + 0.21);
      sub.stop(time + 0.21);
    }

    function triggerHiHat(time, open) {
      const src = audioCtx.createBufferSource();
      src.buffer = noiseBuffer;

      const hp = audioCtx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(open ? 6200 : 8400, time);

      const gain = audioCtx.createGain();
      const decay = open ? 0.22 : 0.045;
      const level = open ? 0.24 : 0.18;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(level, time + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.001, time + decay);

      src.connect(hp);
      hp.connect(gain);
      gain.connect(masterGain);

      src.start(time);
      src.stop(time + decay + 0.02);
    }

    function triggerClap(time) {
      const src = audioCtx.createBufferSource();
      src.buffer = noiseBuffer;

      const bp = audioCtx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1450, time);
      bp.Q.setValueAtTime(1.1, time);

      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.28, time + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.06, time + 0.022);
      gain.gain.linearRampToValueAtTime(0.22, time + 0.028);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(masterGain);

      src.start(time);
      src.stop(time + 0.18);
    }

    function triggerPluck(time, midi) {
      const osc = audioCtx.createOscillator();
      const filter = audioCtx.createBiquadFilter();
      const gain = audioCtx.createGain();

      osc.type = "square";
      osc.frequency.setValueAtTime(midiToFreq(midi), time);

      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1900, time);
      filter.Q.setValueAtTime(2.6, time);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.11, time + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);

      osc.start(time);
      osc.stop(time + 0.16);
    }

    function scheduler() {
      if (!isDemoPlaying || !audioCtx) return;
      const lookAhead = 0.12;
      while (nextStepTime < audioCtx.currentTime + lookAhead) {
        const step = currentStep % 16;
        if (KICK_PATTERN[step]) {
          triggerKick(nextStepTime, step % 4 === 0);
        }
        if (CLAP_PATTERN[step]) {
          triggerClap(nextStepTime);
        }
        if (OHH_PATTERN[step]) {
          triggerHiHat(nextStepTime, true);
        } else if (CHH_PATTERN[step]) {
          triggerHiHat(nextStepTime, false);
        }
        if (BASS_PATTERN[step]) {
          triggerBass(nextStepTime, BASS_PATTERN[step], step);
        }
        if (PLUCK_PATTERN[step]) {
          triggerPluck(nextStepTime, PLUCK_PATTERN[step]);
        }
        nextStepTime += STEP_DUR;
        currentStep = (currentStep + 1) % 16;
      }
    }

    function stopFilePlayback() {
      if (mediaEl && !mediaEl.paused) {
        mediaEl.pause();
      }
      isFilePlaying = false;
    }

    function startDemo() {
      ensureAudio();
      stopFilePlayback();
      if (isDemoPlaying) return;
      isDemoPlaying = true;
      activeSource = "demo";
      currentStep = 0;
      nextStepTime = audioCtx.currentTime + 0.04;
      schedulerTimer = window.setInterval(scheduler, 25);
      scheduler();
      notifyState();
    }

    function stopDemo() {
      if (!isDemoPlaying) return;
      isDemoPlaying = false;
      if (schedulerTimer !== null) {
        clearInterval(schedulerTimer);
        schedulerTimer = null;
      }
      if (activeSource === "demo") {
        activeSource = fileLoaded ? "file" : "none";
      }
      notifyState();
    }

    function toggleDemo() {
      if (isDemoPlaying) {
        stopDemo();
      } else {
        startDemo();
      }
    }

    function ensureMediaElement() {
      if (!mediaEl) {
        mediaEl = new Audio();
        mediaEl.crossOrigin = "anonymous";
        mediaEl.preload = "auto";
        mediaEl.addEventListener("ended", () => {
          isFilePlaying = false;
          notifyState();
        });
        mediaEl.addEventListener("error", () => {
          if (!mediaEl.getAttribute("src")) return;
          isFilePlaying = false;
          fileLoaded = false;
          fileName = "";
          if (activeSource === "file") {
            activeSource = isDemoPlaying ? "demo" : "none";
          }
          notifyError("지원되지 않거나 손상된 오디오 파일입니다.");
          notifyState();
        });
        mediaEl.addEventListener("loadedmetadata", () => {
          if (callbacks.onMetadata) {
            callbacks.onMetadata(mediaEl.duration);
          }
        });
        mediaEl.addEventListener("timeupdate", () => {
          if (callbacks.onTimeUpdate && mediaEl.duration > 0) {
            callbacks.onTimeUpdate(mediaEl.currentTime, mediaEl.duration);
          }
        });
        mediaSource = audioCtx.createMediaElementSource(mediaEl);
        mediaSource.connect(masterGain);
      }
    }

    function loadAudioFile(file) {
      if (!file) return;
      ensureAudio();
      stopDemo();
      ensureMediaElement();

      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
      objectUrl = URL.createObjectURL(file);
      fileName = file.name.replace(/\.[^/.]+$/, "");
      mediaEl.src = objectUrl;
      mediaEl.load();
      fileLoaded = true;
      activeSource = "file";

      mediaEl.play().then(() => {
        isFilePlaying = true;
        notifyState();
      }).catch((err) => {
        isFilePlaying = false;
        const msg = mapPlayError(err);
        if (msg) notifyError(msg);
        notifyState();
      });
      notifyState();
    }

    function toggleFilePlayback() {
      if (!fileLoaded || !mediaEl) return;
      ensureAudio();
      stopDemo();
      if (mediaEl.paused) {
        activeSource = "file";
        mediaEl.play().then(() => {
          isFilePlaying = true;
          notifyState();
        }).catch((err) => {
          isFilePlaying = false;
          const msg = mapPlayError(err);
          if (msg) notifyError(msg);
          notifyState();
        });
      } else {
        mediaEl.pause();
        isFilePlaying = false;
        notifyState();
      }
    }

    function getDuration() {
      return mediaEl && mediaEl.duration > 0 ? mediaEl.duration : 0;
    }

    function seekTo(ratio) {
      if (mediaEl && mediaEl.duration > 0) {
        mediaEl.currentTime = ratio * mediaEl.duration;
      }
    }

    function update(dt, elapsed) {
      const playing = isDemoPlaying || isFilePlaying;
      let bRaw = 0;
      let mRaw = 0;
      let hRaw = 0;

      if (analyser && playing) {
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);

        const sr = audioCtx.sampleRate;
        const fft = analyser.fftSize;

        // Weighted slightly toward punchy bass / readable mids & highs
        bRaw = bandAverage(freqData, 24, 175, sr, fft) * 1.18 * sensitivity;
        mRaw = bandAverage(freqData, 175, 2200, sr, fft) * 1.48 * sensitivity;
        hRaw = bandAverage(freqData, 2200, 11500, sr, fft) * 2.15 * sensitivity;

        bRaw = Math.min(1, Math.pow(bRaw, 1.05));
        mRaw = Math.min(1, Math.pow(mRaw, 1.0));
        hRaw = Math.min(1, Math.pow(hRaw, 0.95));
      } else {
        // Ultra-gentle breathing idle state when paused
        bRaw = 0.05 + 0.03 * Math.sin(elapsed * 1.4);
        mRaw = 0.04 + 0.025 * Math.sin(elapsed * 1.9 + 1.2);
        hRaw = 0.02 + 0.015 * Math.sin(elapsed * 2.7 + 2.4);
      }

      // Fast attack, smooth release
      const attack = 1 - Math.exp(-dt * 24);
      const release = 1 - Math.exp(-dt * 8.5);
      metrics.bass += (bRaw - metrics.bass) * (bRaw > metrics.bass ? attack : release);
      metrics.mid += (mRaw - metrics.mid) * (mRaw > metrics.mid ? attack : release);
      metrics.high += (hRaw - metrics.high) * (hRaw > metrics.high ? attack : release);
      metrics.bassRaw = bRaw;
      metrics.energy = Math.min(1, metrics.bass * 0.55 + metrics.mid * 0.3 + metrics.high * 0.15);

      // Kick transient detector for elastic op-art punches
      const delta = bRaw - metrics.prevBass;
      if (playing && delta > 0.085 && bRaw > 0.28) {
        metrics.beat = Math.min(1, Math.max(metrics.beat, delta * 3.6 + bRaw * 0.35));
      }
      metrics.prevBass = metrics.prevBass * 0.72 + bRaw * 0.28;
      metrics.beat *= Math.exp(-dt * 7.2);

      return Math.round(Math.min(100, Math.max(0, metrics.bass * 100)));
    }

    return {
      BPM,
      metrics,
      getFreqData: () => freqData,
      isPlaying: () => isDemoPlaying || isFilePlaying,
      getState,
      setSensitivity: (val) => { sensitivity = val; },
      setVolume,
      toggleMute,
      startDemo,
      stopDemo,
      toggleDemo,
      loadAudioFile,
      toggleFilePlayback,
      stopFilePlayback,
      getDuration,
      seekTo,
      update
    };
  }

  window.OpArt.createAudioEngine = createAudioEngine;
})();
