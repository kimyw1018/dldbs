(() => {
  "use strict";

  const GREEN = "#00FF66";
  const BLACK = "#000000";
  const TWO_PI = Math.PI * 2;

  window.OpArt = window.OpArt || {};
  window.OpArt.visualizers = window.OpArt.visualizers || {};

  // ============================================================
  // MODE 3: Op-Art Circle Stripes
  // ============================================================
  let stripeAngle = 0;
  let stripeScroll = 0;
  let innerAngle = 0;

  function renderStripes(mainCtx, vw, vh, dt, elapsed, audio) {
    const cx = vw * 0.5;
    const cy = vh * 0.485;
    const baseR = Math.min(vw, vh) * 0.31;

    const r = baseR * (0.9 + audio.bass * 0.2 + audio.beat * 0.12);
    const targetAngleSpeed = 0.08 + audio.mid * 0.85 + audio.high * 0.5;
    stripeAngle += dt * targetAngleSpeed * (Math.sin(elapsed * 0.22) >= 0 ? 1 : -0.65);
    innerAngle -= dt * (0.14 + audio.high * 1.15);
    stripeScroll += dt * (24 + audio.mid * 135 + audio.bass * 40);

    const spacingBase = Math.max(12, Math.min(26, baseR * 0.088));
    const spacing = spacingBase * (1.16 - audio.mid * 0.32 - audio.high * 0.12);
    const minLineW = 1.4;
    const maxLineW = spacing * 0.86;
    const lineW = minLineW + (maxLineW - minLineW) * Math.min(1, audio.bass * 0.92 + audio.beat * 0.28);

    // Outer subtle hairline frame ring
    mainCtx.save();
    mainCtx.strokeStyle = `rgba(0, 255, 102, ${0.22 + audio.high * 0.45})`;
    mainCtx.lineWidth = 1;
    mainCtx.beginPath();
    mainCtx.arc(cx, cy, r + 14 + audio.beat * 10, 0, TWO_PI);
    mainCtx.stroke();

    // Subtle outer tick marks
    const tickCount = 36;
    const tickInner = r + 18 + audio.beat * 10;
    const tickLen = 4 + audio.high * 10;
    mainCtx.strokeStyle = `rgba(0, 255, 102, ${0.18 + audio.high * 0.35})`;
    mainCtx.beginPath();
    for (let i = 0; i < tickCount; i++) {
      const a = (i / tickCount) * TWO_PI + stripeAngle * 0.25;
      const x1 = cx + Math.cos(a) * tickInner;
      const y1 = cy + Math.sin(a) * tickInner;
      const len = i % 3 === 0 ? tickLen * 1.6 : tickLen * 0.65;
      mainCtx.moveTo(x1, y1);
      mainCtx.lineTo(cx + Math.cos(a) * (tickInner + len), cy + Math.sin(a) * (tickInner + len));
    }
    mainCtx.stroke();
    mainCtx.restore();

    // Main clipped Op-Art stripe circle
    const tilt = stripeAngle + Math.sin(elapsed * 0.65) * 0.35 + audio.high * 0.22;
    mainCtx.save();
    mainCtx.beginPath();
    mainCtx.arc(cx, cy, r, 0, TWO_PI);
    mainCtx.clip();

    mainCtx.translate(cx, cy);
    mainCtx.rotate(tilt);

    const span = r * 2.4;
    const offset = stripeScroll % spacing;
    mainCtx.strokeStyle = GREEN;
    mainCtx.lineWidth = lineW;
    mainCtx.lineCap = "butt";

    mainCtx.beginPath();
    for (let y = -span * 0.5 - spacing; y <= span * 0.5 + spacing; y += spacing) {
      const yy = y + offset;
      mainCtx.moveTo(-span * 0.5, yy);
      mainCtx.lineTo(span * 0.5, yy);
    }
    mainCtx.stroke();
    mainCtx.restore();

    // Secondary Op-Art counter-phase inner lens (creates kinetic moiré / optical inversion)
    const innerR = r * (0.38 + audio.mid * 0.16 + audio.beat * 0.06);
    mainCtx.save();
    mainCtx.beginPath();
    mainCtx.arc(cx, cy, innerR, 0, TWO_PI);
    mainCtx.fillStyle = BLACK;
    mainCtx.fill();
    mainCtx.clip();

    mainCtx.translate(cx, cy);
    mainCtx.rotate(innerAngle);

    const innerSpacing = Math.max(8, spacing * 0.78);
    const innerOffset = (stripeScroll * 1.35) % innerSpacing;
    const innerLineW = Math.max(1.2, innerSpacing * (0.18 + audio.bass * 0.52 + audio.high * 0.18));

    mainCtx.strokeStyle = GREEN;
    mainCtx.lineWidth = innerLineW;
    mainCtx.beginPath();
    for (let y = -innerR * 1.4 - innerSpacing; y <= innerR * 1.4 + innerSpacing; y += innerSpacing) {
      const yy = y + innerOffset;
      mainCtx.moveTo(-innerR * 1.4, yy);
      mainCtx.lineTo(innerR * 1.4, yy);
    }
    mainCtx.stroke();
    mainCtx.restore();

    // Crisp border around main and inner circle
    mainCtx.save();
    mainCtx.strokeStyle = GREEN;
    mainCtx.lineWidth = 1.4 + audio.beat * 1.2;
    mainCtx.beginPath();
    mainCtx.arc(cx, cy, r, 0, TWO_PI);
    mainCtx.stroke();

    mainCtx.strokeStyle = `rgba(0, 255, 102, ${0.7 + audio.beat * 0.3})`;
    mainCtx.lineWidth = 1.2;
    mainCtx.beginPath();
    mainCtx.arc(cx, cy, innerR, 0, TWO_PI);
    mainCtx.stroke();
    mainCtx.restore();
  }

  window.OpArt.visualizers.stripes = { render: renderStripes };
})();
