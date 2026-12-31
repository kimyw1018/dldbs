(() => {
  "use strict";

  const TWO_PI = Math.PI * 2;

  window.OpArt = window.OpArt || {};
  window.OpArt.visualizers = window.OpArt.visualizers || {};

  // ============================================================
  // MODE 1: Organic Wave Sphere
  // ============================================================
  let spherePhase = 0;

  function renderSphere(mainCtx, vw, vh, dt, elapsed, audio, freqData, isPlaying, sensitivity) {
    const cx = vw * 0.5;
    const cy = vh * 0.485;
    const baseR = Math.min(vw, vh) * 0.32;
    const r = baseR * (0.94 + audio.bass * 0.14 + audio.beat * 0.08);

    spherePhase += dt * (1.2 + audio.mid * 3.1 + audio.bass * 1.4);

    const lines = 38;
    const segments = 96;
    const rotTilt = Math.sin(elapsed * 0.35) * 0.16 + audio.mid * 0.12 * Math.sin(elapsed * 1.1);

    mainCtx.save();
    mainCtx.translate(cx, cy);
    mainCtx.rotate(rotTilt);

    // Very faint outer meridian boundary
    mainCtx.strokeStyle = `rgba(0, 255, 102, ${0.18 + audio.high * 0.25})`;
    mainCtx.lineWidth = 1;
    mainCtx.beginPath();
    mainCtx.arc(0, 0, r * (1.03 + audio.bass * 0.04), 0, TWO_PI);
    mainCtx.stroke();

    for (let i = 0; i < lines; i++) {
      const v = (i / (lines - 1)) * 2 - 1; // -1..1 latitude
      const sinLat = v;
      const cosLat = Math.sqrt(Math.max(0, 1 - sinLat * sinLat));
      const chordR = r * cosLat;
      if (chordR < 2) continue;

      // Pull a matching frequency slice for each latitude ring
      let binEnergy = audio.energy;
      if (freqData && isPlaying) {
        const binIdx = Math.floor(2 + Math.abs(v) * 140);
        binEnergy = Math.min(1, (freqData[binIdx] / 255) * sensitivity * 1.25);
      }

      const yBase = sinLat * r * 0.96;
      // Depth-inspired brightness: bright near equator, softer at poles
      const alpha = 0.22 + Math.pow(cosLat, 0.75) * (0.58 + binEnergy * 0.2);
      mainCtx.strokeStyle = `rgba(0, 255, 102, ${Math.min(1, alpha)})`;
      mainCtx.lineWidth = 1.0 + cosLat * (0.75 + audio.bass * 1.35 + audio.beat * 0.55);

      // Organic S-curve & spherical ripple amplitudes
      const sCurveAmp = (10 + audio.bass * 36 + audio.beat * 20) * (0.35 + cosLat * 0.85);
      const waveAmp = (4 + audio.mid * 24 + binEnergy * 18) * (0.25 + cosLat * 0.95);
      const rippleAmp = audio.high * 9.5 * cosLat;
      const latPhase = v * 3.4;

      mainCtx.beginPath();
      for (let j = 0; j <= segments; j++) {
        const t = (j / segments) * 2 - 1; // -1..1 across chord
        const edgeEnv = Math.sqrt(Math.max(0, 1 - t * t)); // 0 at ends, 1 in middle
        const xBase = t * chordR;

        // S-curve twist + harmonic wave + high-freq micro-ripple
        const sCurve = Math.sin(t * Math.PI + spherePhase * 0.55 + latPhase * 0.7) * sCurveAmp * edgeEnv;
        const harmonic = Math.sin(t * Math.PI * 2.5 - spherePhase * 1.15 + latPhase) * waveAmp * edgeEnv;
        const ripple = Math.sin(t * Math.PI * 7.0 + spherePhase * 2.4 + i * 0.65) * rippleAmp * edgeEnv;

        // Slight pseudo-3D perspective bulge along Z
        const zBulge = edgeEnv * cosLat * r * (0.14 + audio.bass * 0.12);
        const x = xBase * (1 + (audio.mid * 0.06) * Math.sin(latPhase + spherePhase * 0.5));
        const y = yBase + sCurve + harmonic + ripple + Math.sin(elapsed * 0.9) * zBulge * 0.14;

        if (j === 0) mainCtx.moveTo(x, y);
        else mainCtx.lineTo(x, y);
      }
      mainCtx.stroke();
    }

    mainCtx.restore();
  }

  window.OpArt.visualizers.sphere = { render: renderSphere };
})();
