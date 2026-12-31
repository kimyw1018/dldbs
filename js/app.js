(() => {
  "use strict";

  const BLACK = "#000000";
  const { createAudioEngine, visualizers } = window.OpArt;

  // DOM elements
  const stageEl = document.getElementById("stage");
  const mainCanvas = document.getElementById("mainCanvas");
  const mainCtx = mainCanvas.getContext("2d");
  const metaCanvas = document.getElementById("metaCanvas");
  const metaCtx = metaCanvas.getContext("2d");
  const dropFrame = document.getElementById("dropFrame");

  const modeBtns = Array.from(document.querySelectorAll(".mode-btn"));
  const demoBtn = document.getElementById("demoBtn");
  const demoIcon = document.getElementById("demoIcon");
  const demoText = document.getElementById("demoText");
  const uploadBtn = document.getElementById("uploadBtn");
  const fileInput = document.getElementById("fileInput");
  const filePlayBtn = document.getElementById("filePlayBtn");
  const filePlayIcon = document.getElementById("filePlayIcon");
  const filePlayText = document.getElementById("filePlayText");

  const cornerInfo = document.getElementById("cornerInfo");
  const statusDot = document.getElementById("statusDot");
  const trackLabel = document.getElementById("trackLabel");
  const uiToggleBtn = document.getElementById("uiToggleBtn");
  const fullscreenBtn = document.getElementById("fullscreenBtn");
  const toastEl = document.getElementById("toast");

  const muteBtn = document.getElementById("muteBtn");
  const muteText = document.getElementById("muteText");
  const volSlider = document.getElementById("volSlider");
  const volVal = document.getElementById("volVal");

  const sensSlider = document.getElementById("sensSlider");
  const sensVal = document.getElementById("sensVal");
  const bassFill = document.getElementById("bassFill");
  const bassVal = document.getElementById("bassVal");

  const seekRow = document.getElementById("seekRow");
  const seekSlider = document.getElementById("seekSlider");
  const curTimeEl = document.getElementById("curTime");
  const durTimeEl = document.getElementById("durTime");

  // Viewport metrics
  let vw = 0;
  let vh = 0;
  let dpr = 1;
  let metaBlurPx = 16;

  function resize() {
    vw = window.innerWidth;
    vh = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    mainCanvas.width = Math.round(vw * dpr);
    mainCanvas.height = Math.round(vh * dpr);
    mainCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Half-resolution or capped 1x for ultra-smooth GPU blur/contrast gooey pass
    metaCanvas.width = Math.round(vw);
    metaCanvas.height = Math.round(vh);
    metaCtx.setTransform(1, 0, 0, 1, 0, 0);

    metaBlurPx = Math.max(11, Math.min(20, Math.round(Math.min(vw, vh) * 0.022)));
    const contrast = 30;
    metaCanvas.style.filter = `blur(${metaBlurPx}px) contrast(${contrast})`;
    metaCanvas.style.webkitFilter = `blur(${metaBlurPx}px) contrast(${contrast})`;
  }

  window.addEventListener("resize", resize);
  resize();

  // UI state
  let currentMode = 0; // 0: sphere, 1: metaball, 2: stripes
  let sensitivity = 1.0;
  let isSeeking = false;
  let uiHidden = false;
  let toastTimer = null;

  function showToast(message, isError = false, duration = 2400) {
    toastEl.textContent = isError ? `[!] ${message}` : message;
    toastEl.classList.toggle("error", isError);
    toastEl.classList.add("visible");
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
    }
    toastTimer = window.setTimeout(() => {
      toastEl.classList.remove("visible");
      toastTimer = null;
    }, duration);
  }

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return "00:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function updateUI(state) {
    const anyPlaying = state.isDemoPlaying || state.isFilePlaying;
    const showCorner = anyPlaying || state.fileLoaded;
    cornerInfo.classList.toggle("visible", showCorner);
    statusDot.classList.toggle("playing", anyPlaying);

    if (state.isDemoPlaying) {
      trackLabel.textContent = `DEMO LOOP · ${audioEngine.BPM} BPM`;
    } else if (state.isFilePlaying) {
      trackLabel.textContent = state.fileName || "LOCAL AUDIO";
    } else if (state.fileLoaded && state.activeSource === "file") {
      trackLabel.textContent = `PAUSED · ${state.fileName}`;
    } else {
      trackLabel.textContent = "";
    }

    demoBtn.classList.toggle("active", state.isDemoPlaying);
    demoIcon.className = state.isDemoPlaying ? "icon-pause" : "icon-play";
    demoText.textContent = state.isDemoPlaying ? "PAUSE" : "PLAY DEMO";

    filePlayBtn.style.display = state.fileLoaded ? "inline-flex" : "none";
    filePlayBtn.classList.toggle("active", state.isFilePlaying);
    filePlayIcon.className = state.isFilePlaying ? "icon-pause" : "icon-play";
    filePlayText.textContent = state.isFilePlaying ? "PAUSE" : "PLAY";

    seekRow.classList.toggle("visible", state.fileLoaded);

    const volPct = Math.round(state.volume * 100);
    muteBtn.classList.toggle("active", state.isMuted || volPct === 0);
    muteText.textContent = state.isMuted ? "MUTE" : "VOL";
    if (document.activeElement !== volSlider) {
      volSlider.value = String(state.volume);
    }
    volVal.textContent = state.isMuted ? "0%" : `${volPct}%`;
  }

  function toggleUIHidden() {
    uiHidden = !uiHidden;
    document.body.classList.toggle("ui-hidden", uiHidden);
    uiToggleBtn.classList.toggle("active", uiHidden);
    if (uiHidden) {
      showToast("UI 숨김 · H 키로 다시 표시", false, 1600);
    }
  }

  function updateFullscreenBtn() {
    const active = Boolean(document.fullscreenElement);
    fullscreenBtn.classList.toggle("active", active);
    fullscreenBtn.textContent = active ? "축소" : "전체";
  }

  function toggleFullscreen() {
    if (!document.fullscreenEnabled) {
      showToast("이 브라우저는 전체화면을 지원하지 않습니다.", true);
      return;
    }
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {
        showToast("전체화면 전환에 실패했습니다.", true);
      });
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }

  const audioEngine = createAudioEngine({
    onStateChange: updateUI,
    onError: (msg) => showToast(msg, true, 3000),
    onMetadata: (duration) => {
      durTimeEl.textContent = formatTime(duration);
    },
    onTimeUpdate: (currentTime, duration) => {
      if (!isSeeking && duration > 0) {
        seekSlider.value = Math.round((currentTime / duration) * 1000);
        curTimeEl.textContent = formatTime(currentTime);
      }
    }
  });

  function setMode(idx) {
    currentMode = idx;
    modeBtns.forEach((btn, i) => btn.classList.toggle("active", i === idx));
    stageEl.classList.toggle("mode-sphere", idx === 0);
    stageEl.classList.toggle("mode-metaball", idx === 1);
    stageEl.classList.toggle("mode-stripes", idx === 2);
  }

  // Event listeners
  modeBtns.forEach((btn) => {
    btn.addEventListener("click", () => setMode(Number(btn.dataset.mode)));
  });

  demoBtn.addEventListener("click", audioEngine.toggleDemo);

  uploadBtn.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) audioEngine.loadAudioFile(file);
    fileInput.value = "";
  });

  filePlayBtn.addEventListener("click", audioEngine.toggleFilePlayback);

  muteBtn.addEventListener("click", audioEngine.toggleMute);
  const handleVolumeChange = () => {
    audioEngine.setVolume(parseFloat(volSlider.value));
  };
  volSlider.addEventListener("input", handleVolumeChange);
  volSlider.addEventListener("change", handleVolumeChange);

  uiToggleBtn.addEventListener("click", toggleUIHidden);
  fullscreenBtn.addEventListener("click", toggleFullscreen);
  document.addEventListener("fullscreenchange", updateFullscreenBtn);

  sensSlider.addEventListener("input", () => {
    sensitivity = parseFloat(sensSlider.value);
    audioEngine.setSensitivity(sensitivity);
    sensVal.textContent = `${sensitivity.toFixed(2).replace(/0$/, "")}x`;
  });

  seekSlider.addEventListener("input", () => {
    isSeeking = true;
    const duration = audioEngine.getDuration();
    if (duration > 0) {
      const target = (Number(seekSlider.value) / 1000) * duration;
      curTimeEl.textContent = formatTime(target);
    }
  });

  seekSlider.addEventListener("change", () => {
    audioEngine.seekTo(Number(seekSlider.value) / 1000);
    isSeeking = false;
  });

  // Keyboard shortcuts: 1-3 modes, Space play/pause, M mute, H hide UI, F fullscreen
  window.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (e.key === "1") setMode(0);
    else if (e.key === "2") setMode(1);
    else if (e.key === "3") setMode(2);
    else if (key === "m") audioEngine.toggleMute();
    else if (key === "h") toggleUIHidden();
    else if (key === "f") toggleFullscreen();
    else if (e.code === "Space") {
      e.preventDefault();
      const state = audioEngine.getState();
      if (state.activeSource === "file" && state.fileLoaded) {
        audioEngine.toggleFilePlayback();
      } else {
        audioEngine.toggleDemo();
      }
    }
  });

  // Drag and drop local audio file
  let dragDepth = 0;
  window.addEventListener("dragenter", (e) => {
    e.preventDefault();
    dragDepth++;
    dropFrame.classList.add("visible");
  });
  window.addEventListener("dragover", (e) => {
    e.preventDefault();
  });
  window.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropFrame.classList.remove("visible");
  });
  window.addEventListener("drop", (e) => {
    e.preventDefault();
    dragDepth = 0;
    dropFrame.classList.remove("visible");
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!file) return;
    if (file.type.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|flac)$/i.test(file.name)) {
      audioEngine.loadAudioFile(file);
    } else {
      showToast("오디오 파일만 업로드할 수 있습니다.", true);
    }
  });

  // Main animation loop (60fps synced)
  let prevTime = performance.now();
  const startTime = prevTime;

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
    prevTime = now;
    const elapsed = (now - startTime) / 1000;

    const bassPct = audioEngine.update(dt, elapsed);
    bassFill.style.width = `${bassPct}%`;
    bassVal.textContent = `${String(bassPct).padStart(2, "0")}%`;

    const audio = audioEngine.metrics;

    // Clear main overlay canvas (opaque black in modes 0 & 2, transparent in mode 1)
    if (currentMode === 1) {
      mainCtx.clearRect(0, 0, vw, vh);
      visualizers.metaball.render(mainCtx, metaCtx, vw, vh, dt, elapsed, audio);
    } else {
      mainCtx.fillStyle = BLACK;
      mainCtx.fillRect(0, 0, vw, vh);
      if (currentMode === 0) {
        visualizers.sphere.render(
          mainCtx,
          vw,
          vh,
          dt,
          elapsed,
          audio,
          audioEngine.getFreqData(),
          audioEngine.isPlaying(),
          sensitivity
        );
      } else {
        visualizers.stripes.render(mainCtx, vw, vh, dt, elapsed, audio);
      }
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
