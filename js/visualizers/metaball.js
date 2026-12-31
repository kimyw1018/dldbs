(() => {
  "use strict";

  const BLACK = "#000000";
  const TWO_PI = Math.PI * 2;

  window.OpArt = window.OpArt || {};
  window.OpArt.visualizers = window.OpArt.visualizers || {};

  // ============================================================
  // MODE 3: Gooey Metaball
  // ============================================================
  const BLOB_COUNT = 11;
  const blobs = Array.from({ length: BLOB_COUNT }, (_, i) => ({
    angle: (i / BLOB_COUNT) * TWO_PI,
    speed: (i % 2 === 0 ? 1 : -1) * (0.48 + (i % 5) * 0.17),
    orbitFactor: 0.68 + (i % 3) * 0.36,
    ecc: 0.78 + ((i * 37) % 10) * 0.045,
    radiusFactor: 0.036 + (i % 4) * 0.011,
    radialOffset: 0,
    radialVel: 0,
    phase: i * 1.37
  }));

  let lastBeatTriggered = 0;

  function renderMetaball(mainCtx, metaCtx, vw, vh, dt, elapsed, audio) {
    const cx = vw * 0.5;
    const cy = vh * 0.485;
    const scale = Math.min(vw, vh);

    // Kick impulse blasts blobs outward elastically
    if (audio.beat > 0.38 && elapsed - lastBeatTriggered > 0.14) {
      lastBeatTriggered = elapsed;
      for (let i = 0; i < blobs.length; i++) {
        const kick = 1.6 + (i % 3) * 0.7;
        blobs[i].radialVel += audio.beat * kick * 4.2;
      }
    }

    // Fill opaque black so CSS contrast() cleanly thresholds to pure black / pure white
    metaCtx.fillStyle = BLACK;
    metaCtx.fillRect(0, 0, vw, vh);

    // Central breathing core blob
    metaCtx.fillStyle = "#FFFFFF";
    const coreR = scale * (0.072 + audio.bass * 0.038 + audio.beat * 0.025);
    metaCtx.beginPath();
    metaCtx.arc(cx, cy, coreR, 0, TWO_PI);
    metaCtx.fill();

    // Subtle second core lobe for organic asymmetry
    const lobeDist = scale * (0.028 + audio.mid * 0.048);
    const lobeAngle = elapsed * (0.9 + audio.mid * 1.6);
    metaCtx.beginPath();
    metaCtx.arc(
      cx + Math.cos(lobeAngle) * lobeDist,
      cy + Math.sin(lobeAngle * 1.25) * lobeDist,
      coreR * (0.64 + audio.high * 0.12),
      0,
      TWO_PI
    );
    metaCtx.fill();

    // Orbiting satellite blobs with damped spring physics
    const maxOrbit = scale * 0.36;
    const springK = 15.0;
    const damping = 4.2;

    // Collect positions for faint geometric guide lines on mainCanvas
    const positions = [];

    for (let i = 0; i < blobs.length; i++) {
      const b = blobs[i];

      // Spring pull back toward resting orbit
      const restOffset = audio.bass * 0.42 + Math.sin(elapsed * 1.55 + b.phase) * 0.22;
      const acc = (restOffset - b.radialOffset) * springK - b.radialVel * damping;
      b.radialVel += acc * dt;
      b.radialOffset += b.radialVel * dt;

      // Angular advance sped up by mid/high
      b.angle += b.speed * dt * (0.78 + audio.mid * 1.9 + audio.high * 1.0);

      const baseDist = scale * 0.138 * b.orbitFactor;
      const orbitDist = Math.max(coreR * 0.5, Math.min(maxOrbit, baseDist * (0.85 + b.radialOffset * 1.15)));

      const x = cx + Math.cos(b.angle) * orbitDist * b.ecc + Math.sin(elapsed * 1.2 + b.phase) * scale * 0.012;
      const y = cy + Math.sin(b.angle * (i % 3 === 0 ? 1 : 1.16)) * orbitDist;

      const r = scale * b.radiusFactor * (0.9 + audio.bass * 0.38 + (i % 2 === 0 ? audio.high * 0.26 : audio.mid * 0.2));

      metaCtx.beginPath();
      metaCtx.arc(x, y, Math.max(12, r), 0, TWO_PI);
      metaCtx.fill();

      positions.push({ x, y, r });
    }

    // Sharp geometric overlay on mainCanvas (crisp hairlines contrasting liquid goo)
    mainCtx.save();
    mainCtx.strokeStyle = `rgba(0, 255, 102, ${0.15 + audio.high * 0.24})`;
    mainCtx.lineWidth = 1;

    const guideR = scale * (0.21 + audio.bass * 0.07 + audio.beat * 0.04);
    mainCtx.beginPath();
    mainCtx.arc(cx, cy, guideR, 0, TWO_PI);
    mainCtx.stroke();

    mainCtx.strokeStyle = `rgba(0, 255, 102, ${0.1 + audio.mid * 0.15})`;
    mainCtx.beginPath();
    mainCtx.arc(cx, cy, guideR * 1.48, 0, TWO_PI);
    mainCtx.stroke();

    // Outer compass ticks along the outer ring
    const outerR = guideR * 1.48;
    mainCtx.strokeStyle = `rgba(0, 255, 102, ${0.18 + audio.high * 0.32})`;
    mainCtx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TWO_PI + elapsed * 0.08;
      const len = i % 4 === 0 ? 8 : 4;
      mainCtx.moveTo(cx + Math.cos(a) * outerR, cy + Math.sin(a) * outerR);
      mainCtx.lineTo(cx + Math.cos(a) * (outerR + len), cy + Math.sin(a) * (outerR + len));
    }
    mainCtx.stroke();

    // Subtle connecting hairline chords between distant satellites
    mainCtx.strokeStyle = `rgba(0, 255, 102, ${0.08 + audio.high * 0.14})`;
    mainCtx.beginPath();
    for (let i = 0; i < positions.length; i += 2) {
      const p1 = positions[i];
      const p2 = positions[(i + 1) % positions.length];
      mainCtx.moveTo(p1.x, p1.y);
      mainCtx.lineTo(p2.x, p2.y);
    }
    mainCtx.stroke();

    mainCtx.restore();
  }

  window.OpArt.visualizers.metaball = { render: renderMetaball };
})();
