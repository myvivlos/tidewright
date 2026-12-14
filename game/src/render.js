import { ABILITIES, LAYOUT, PALETTE, TERRAIN } from './config.js';
import { getAbilityRange, getPath, getReachable, nextToLantern, previewAction, tileAt, unitAt } from './rules.js';
import { getActiveUnit, getInitiativePreview } from './state.js';

export const UI_RECTS = {
  muteBtn: { x: 1142, y: 22, w: 108, h: 52 },
  ability0: { x: 372, y: 598, w: 276, h: 96 },
  ability1: { x: 660, y: 598, w: 276, h: 96 },
  endBtn: { x: 954, y: 598, w: 158, h: 96 },
  restartBtn: { x: 1124, y: 598, w: 126, h: 96 },
  overlayBtn: { x: 500, y: 472, w: 280, h: 56 },
};

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawSilhouette(ctx, cls, cx, cy, scale, fill, dark) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#07131a';
  ctx.fillStyle = fill;

  if (cls === 'hooker') {
    // Tall cloak + brimmed hood + diagonal hook pole
    ctx.beginPath();
    ctx.moveTo(-10, 18);
    ctx.lineTo(-6, -8);
    ctx.lineTo(0, -18);
    ctx.lineTo(7, -8);
    ctx.lineTo(10, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -12, 6, 0, Math.PI * 2);
    ctx.fillStyle = dark;
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = PALETTE.amber;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-14, 15);
    ctx.lineTo(13, -18);
    ctx.arc(15, -14, 4.5, -Math.PI * 0.8, Math.PI * 0.45);
    ctx.stroke();
  } else if (cls === 'lamplighter') {
    // Long flared coat + glowing amber lantern on staff
    ctx.beginPath();
    ctx.moveTo(-13, 18);
    ctx.lineTo(-7, -9);
    ctx.lineTo(0, -16);
    ctx.lineTo(7, -9);
    ctx.lineTo(12, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -11, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = dark;
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(11, 17);
    ctx.lineTo(13, -14);
    ctx.stroke();
    ctx.fillStyle = PALETTE.amber;
    ctx.beginPath();
    ctx.arc(14, -15, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#07131a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else if (cls === 'anchor') {
    // Broad shoulders + heavy octagonal shield
    ctx.beginPath();
    ctx.roundRect(-14, -11, 24, 28, 5);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-2, -13, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = dark;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(3, -11);
    ctx.lineTo(17, -7);
    ctx.lineTo(16, 13);
    ctx.lineTo(9, 19);
    ctx.lineTo(2, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (cls === 'mite') {
    // Low skitterer + pincers + 6 legs
    ctx.strokeStyle = fill;
    ctx.lineWidth = 2.4;
    for (const s of [-1, 1]) {
      for (const oy of [-4, 2, 8]) {
        ctx.beginPath();
        ctx.moveTo(s * 7, oy);
        ctx.lineTo(s * 16, oy + 4);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = '#07131a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 3, 12, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-7, -5);
    ctx.lineTo(-12, -14);
    ctx.lineTo(-4, -9);
    ctx.moveTo(7, -5);
    ctx.lineTo(12, -14);
    ctx.lineTo(4, -9);
    ctx.fillStyle = dark;
    ctx.fill();
    ctx.stroke();
  } else if (cls === 'hulk') {
    // Huge wide barnacle brute
    ctx.beginPath();
    ctx.moveTo(-18, 17);
    ctx.lineTo(-19, -4);
    ctx.lineTo(-9, -17);
    ctx.lineTo(9, -17);
    ctx.lineTo(19, -4);
    ctx.lineTo(18, 17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.roundRect(-9, -13, 18, 10, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d6c3a5';
    ctx.beginPath();
    ctx.arc(-10, -14, 3.5, 0, Math.PI * 2);
    ctx.arc(10, -13, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (cls === 'singer') {
    // Thin tall glowing spire caster
    ctx.fillStyle = PALETTE.singer;
    ctx.beginPath();
    ctx.moveTo(-8, 18);
    ctx.lineTo(-4, -12);
    ctx.lineTo(0, -21);
    ctx.lineTo(4, -12);
    ctx.lineTo(8, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#f5d0fe';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, -14, 11, 4, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function tileCenter(x, y) {
    const b = LAYOUT.board;
    return {
      cx: b.x + x * b.tileW + b.tileW / 2,
      cy: b.y + y * b.tileH + b.tileH / 2,
    };
  }

  function drawTopStrip(state, muted) {
    const s = LAYOUT.strip;
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.lineWidth = 2;
    roundRect(ctx, s.x, s.y, s.w, s.h, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.amber;
    ctx.font = `800 20px ${FONT}`;
    ctx.fillText('TIDEWRIGHT', s.x + 18, s.y + 32);

    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 12px ${FONT}`;
    const tideNote = state.round % 3 === 0 && state.tideLevel < 3 ? '  •  TIDE RISES' : '';
    ctx.fillText(`ROUND ${state.round}  •  TIDE LV ${state.tideLevel}/3${tideNote}`, s.x + 18, s.y + 56);

    const previewIds = getInitiativePreview(state, 6);
    const startX = 368;
    const slotW = 122;
    for (let i = 0; i < previewIds.length; i += 1) {
      const u = state.units.find((unit) => unit.id === previewIds[i]);
      if (!u) continue;
      const sx = startX + i * (slotW + 6);
      const sy = s.y + 10;
      const active = i === 0 && state.screen === 'play';
      ctx.fillStyle = active ? '#1b3b4b' : '#0a1922';
      ctx.strokeStyle = active ? PALETTE.amber : PALETTE.panelBorder;
      ctx.lineWidth = active ? 2.5 : 1.5;
      roundRect(ctx, sx, sy, slotW, 58, 8);
      ctx.fill();
      ctx.stroke();

      const col = u.team === 'player' ? PALETTE.player : u.cls === 'singer' ? PALETTE.singer : PALETTE.enemy;
      const dark = u.team === 'player' ? PALETTE.playerDark : PALETTE.enemyDark;
      drawSilhouette(ctx, u.cls, sx + 22, sy + 29, 0.66, col, dark);

      ctx.fillStyle = PALETTE.text;
      ctx.font = `700 12px ${FONT}`;
      ctx.fillText(u.name, sx + 42, sy + 23);

      // Mini HP bar
      const bw = 68;
      ctx.fillStyle = '#07131a';
      ctx.fillRect(sx + 42, sy + 32, bw, 7);
      ctx.fillStyle = col;
      ctx.fillRect(sx + 42, sy + 32, Math.max(2, (bw * u.hp) / u.maxHp), 7);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 10px ${FONT}`;
      ctx.fillText(active ? 'NOW' : `HP ${u.hp}/${u.maxHp}`, sx + 42, sy + 51);
    }

    const mb = UI_RECTS.muteBtn;
    ctx.fillStyle = muted ? '#2c1d21' : '#102836';
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.lineWidth = 1.5;
    roundRect(ctx, mb.x, mb.y, mb.w, mb.h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(muted ? 'MUTED [M]' : 'SOUND [M]', mb.x + mb.w / 2, mb.y + 31);
    ctx.textAlign = 'left';
  }

  function drawBoard(state, nowSec) {
    const b = LAYOUT.board;
    ctx.fillStyle = '#061117';
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.lineWidth = 2;
    roundRect(ctx, b.x - 10, b.y - 10, b.cols * b.tileW + 20, b.rows * b.tileH + 20, 12);
    ctx.fill();
    ctx.stroke();

    const tideWarning = state.round % 3 === 0 && state.tideLevel < 3;
    const pulse = 0.55 + 0.45 * Math.sin(nowSec * 4);

    for (let y = 0; y < b.rows; y += 1) {
      for (let x = 0; x < b.cols; x += 1) {
        const tile = state.map.tiles[y][x];
        const tx = b.x + x * b.tileW;
        const ty = b.y + y * b.tileH;
        const tw = b.tileW;
        const th = b.tileH;

        if (tile.type === 'D') {
          ctx.fillStyle = PALETTE.deep;
          ctx.fillRect(tx, ty, tw, th);
          ctx.strokeStyle = PALETTE.deepHi;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(tx + 14, ty + 24);
          ctx.quadraticCurveTo(tx + tw / 2, ty + 18, tx + tw - 14, ty + 24);
          ctx.moveTo(tx + 20, ty + 46);
          ctx.quadraticCurveTo(tx + tw / 2, ty + 40, tx + tw - 20, ty + 46);
          ctx.stroke();
        } else if (tile.type === 'W') {
          ctx.fillStyle = PALETTE.shallow;
          ctx.fillRect(tx, ty, tw, th);
          ctx.strokeStyle = PALETTE.shallowRim;
          ctx.lineWidth = 2;
          ctx.strokeRect(tx + 2, ty + 2, tw - 4, th - 4);
          ctx.beginPath();
          ctx.moveTo(tx + 16, ty + 48);
          ctx.quadraticCurveTo(tx + tw / 2, ty + 41, tx + tw - 16, ty + 48);
          ctx.stroke();
          ctx.fillStyle = 'rgba(238,244,247,0.55)';
          ctx.font = `700 10px ${FONT}`;
          ctx.fillText('COST 2', tx + 6, ty + 14);
        } else {
          ctx.fillStyle = tile.elev >= 4 ? PALETTE.sandCrown : tile.elev === 3 ? PALETTE.sandHi : PALETTE.sand;
          ctx.fillRect(tx, ty, tw, th);
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.fillRect(tx, ty, tw, 4);
          ctx.fillStyle = 'rgba(0,0,0,0.16)';
          ctx.fillRect(tx, ty + th - 4, tw, 4);
          if (tile.elev >= 3) {
            ctx.fillStyle = 'rgba(10,25,34,0.45)';
            ctx.font = `700 10px ${FONT}`;
            ctx.fillText(`E${tile.elev}`, tx + 6, ty + 14);
          }
        }

        // Grid borders
        ctx.strokeStyle = tile.type === 'D' ? '#0e2430' : '#263942';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(tx, ty, tw, th);

        // Reef Wall art
        if (tile.type === 'R') {
          ctx.fillStyle = PALETTE.reef;
          ctx.strokeStyle = '#07131a';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(tx + 12, ty + th - 10);
          ctx.lineTo(tx + 22, ty + 14);
          ctx.lineTo(tx + 44, ty + 8);
          ctx.lineTo(tx + 68, ty + 18);
          ctx.lineTo(tx + tw - 10, ty + th - 10);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = PALETTE.reefHi;
          ctx.beginPath();
          ctx.moveTo(tx + 24, ty + 18);
          ctx.lineTo(tx + 44, ty + 11);
          ctx.lineTo(tx + 54, ty + 28);
          ctx.lineTo(tx + 28, ty + 32);
          ctx.closePath();
          ctx.fill();
        }

        // Lantern Post art
        if (tile.type === 'L') {
          const { cx, cy } = tileCenter(x, y);
          const grad = ctx.createRadialGradient(cx, cy - 6, 4, cx, cy - 6, 42);
          grad.addColorStop(0, 'rgba(245,158,11,0.42)');
          grad.addColorStop(1, 'rgba(245,158,11,0)');
          ctx.fillStyle = grad;
          ctx.fillRect(tx, ty, tw, th);

          ctx.fillStyle = PALETTE.lantern;
          ctx.strokeStyle = '#07131a';
          ctx.lineWidth = 2;
          ctx.fillRect(cx - 4, cy - 6, 8, 24);
          ctx.strokeRect(cx - 4, cy - 6, 8, 24);
          ctx.fillStyle = PALETTE.amber;
          ctx.beginPath();
          ctx.arc(cx, cy - 11, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Tide warning rim
        if (tideWarning && (tile.type === 'S' || tile.type === 'W') && tile.elev === state.tideLevel + 1) {
          ctx.save();
          ctx.strokeStyle = PALETTE.tideWarn;
          ctx.globalAlpha = pulse;
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 4]);
          ctx.strokeRect(tx + 4, ty + 4, tw - 8, th - 8);
          ctx.restore();
        }

        // Dusk Haze wisps
        if (tile.haze) {
          ctx.fillStyle = PALETTE.haze;
          roundRect(ctx, tx + 6, ty + 10, tw - 12, th - 20, 12);
          ctx.fill();
          ctx.fillStyle = 'rgba(226,238,248,0.75)';
          ctx.font = `700 9px ${FONT}`;
          ctx.fillText('HAZE', tx + tw - 33, ty + 14);
        }
      }
    }
  }

  function drawTacticalOverlays(state) {
    if (state.screen !== 'play') return { reachable: new Map(), activePreview: null };
    const actor = getActiveUnit(state);
    if (!actor) return { reachable: new Map(), activePreview: null };

    const b = LAYOUT.board;
    const reachable = !actor.moved && actor.team === 'player'
      ? getReachable(state.map, state.units, actor)
      : new Map();

    // Translucent move dots (never hides board)
    for (const node of reachable.values()) {
      const { cx, cy } = tileCenter(node.x, node.y);
      ctx.fillStyle = PALETTE.moveDot;
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#07131a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Thin amber border for selected ability range (never fills tile)
    let ab = null;
    if (!actor.acted && actor.team === 'player') {
      ab = ABILITIES[state.selectedAbility];
      const { minRng, maxRng } = getAbilityRange(actor, ab, state.map);
      ctx.save();
      ctx.strokeStyle = PALETTE.amber;
      ctx.lineWidth = 2.5;
      for (let y = 0; y < b.rows; y += 1) {
        for (let x = 0; x < b.cols; x += 1) {
          const d = Math.abs(x - actor.x) + Math.abs(y - actor.y);
          if (d < minRng || d > maxRng) continue;
          if (ab.line && x !== actor.x && y !== actor.y) continue;
          ctx.strokeRect(b.x + x * b.tileW + 3.5, b.y + y * b.tileH + 3.5, b.tileW - 7, b.tileH - 7);
        }
      }
      ctx.restore();
    }

    const focus = state.hoverTile ?? state.cursor;
    let activePreview = null;
    if (focus && actor.team === 'player') {
      const fk = `${focus.x},${focus.y}`;
      const fx = b.x + focus.x * b.tileW;
      const fy = b.y + focus.y * b.tileH;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.strokeRect(fx + 2, fy + 2, b.tileW - 4, b.tileH - 4);

      const targetUnit = unitAt(state.units, focus.x, focus.y);
      const focusTile = tileAt(state.map, focus.x, focus.y);
      const preferFlare = ab?.id === 'flare' && (actor.moved || Boolean(targetUnit) || Boolean(focusTile?.haze) || !reachable.has(fk));
      if (ab && !actor.acted && (targetUnit || preferFlare || (ab.target === 'self' && focus.x === actor.x && focus.y === actor.y) || !reachable.has(fk))) {
        activePreview = previewAction(state, actor, ab.id, focus.x, focus.y);
      }

      if (activePreview && (targetUnit || preferFlare || (ab?.target === 'self' && focus.x === actor.x && focus.y === actor.y))) {
        const a = tileCenter(actor.x, actor.y);
        const t = tileCenter(focus.x, focus.y);

        if (ab.aoe) {
          ctx.save();
          ctx.strokeStyle = PALETTE.amber;
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 4]);
          const x0 = Math.max(0, focus.x - ab.aoe);
          const y0 = Math.max(0, focus.y - ab.aoe);
          const x1 = Math.min(b.cols - 1, focus.x + ab.aoe);
          const y1 = Math.min(b.rows - 1, focus.y + ab.aoe);
          ctx.strokeRect(b.x + x0 * b.tileW + 2, b.y + y0 * b.tileH + 2, (x1 - x0 + 1) * b.tileW - 4, (y1 - y0 + 1) * b.tileH - 4);
          ctx.restore();
        }

        if (focus.x !== actor.x || focus.y !== actor.y) {
          ctx.save();
          ctx.strokeStyle = activePreview.canTarget && activePreview.willHit ? PALETTE.amber : PALETTE.danger;
          ctx.lineWidth = 3;
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          ctx.moveTo(a.cx, a.cy);
          ctx.lineTo(t.cx, t.cy);
          ctx.stroke();
          ctx.restore();
        }

        if (activePreview.blocker) {
          const bc = tileCenter(activePreview.blocker.x, activePreview.blocker.y);
          ctx.strokeStyle = PALETTE.danger;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(bc.cx - 10, bc.cy - 10);
          ctx.lineTo(bc.cx + 10, bc.cy + 10);
          ctx.moveTo(bc.cx + 10, bc.cy - 10);
          ctx.lineTo(bc.cx - 10, bc.cy + 10);
          ctx.stroke();
        }

        // Displacement arrow preview
        if (activePreview.disp && activePreview.disp.hitType !== 'none') {
          const dEnd = tileCenter(
            Math.max(0, Math.min(b.cols - 1, activePreview.disp.endX)),
            Math.max(0, Math.min(b.rows - 1, activePreview.disp.endY)),
          );
          ctx.save();
          ctx.strokeStyle = activePreview.disp.drown ? PALETTE.tideWarn : PALETTE.stun;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(t.cx, t.cy);
          ctx.lineTo(dEnd.cx, dEnd.cy);
          ctx.stroke();
          ctx.restore();
        }

        // High-contrast floating preview badge near target
        const badgeText = activePreview.reason;
        ctx.font = `800 12px ${FONT}`;
        const bw = Math.max(92, ctx.measureText(badgeText).width + 18);
        const bx = Math.max(b.x, Math.min(b.x + b.cols * b.tileW - bw, t.cx - bw / 2));
        const by = Math.max(b.y + 4, t.cy - 44);
        ctx.fillStyle = '#07131a';
        ctx.strokeStyle = activePreview.canTarget && activePreview.willHit ? PALETTE.amber : PALETTE.danger;
        ctx.lineWidth = 2;
        roundRect(ctx, bx, by, bw, 22, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = activePreview.canTarget && activePreview.willHit ? PALETTE.amber : '#fca5a5';
        ctx.textAlign = 'center';
        ctx.fillText(badgeText, bx + bw / 2, by + 15);
        ctx.textAlign = 'left';
      } else if (reachable.has(fk)) {
        const path = getPath(reachable, focus.x, focus.y);
        const node = reachable.get(fk);
        ctx.save();
        ctx.strokeStyle = PALETTE.player;
        ctx.lineWidth = 3;
        ctx.beginPath();
        const start = tileCenter(actor.x, actor.y);
        ctx.moveTo(start.cx, start.cy);
        for (const step of path) {
          const p = tileCenter(step.x, step.y);
          ctx.lineTo(p.cx, p.cy);
        }
        ctx.stroke();
        ctx.restore();

        const dest = tileCenter(focus.x, focus.y);
        ctx.fillStyle = '#07131a';
        ctx.strokeStyle = PALETTE.player;
        ctx.lineWidth = 1.5;
        roundRect(ctx, dest.cx - 30, dest.cy - 36, 60, 20, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = PALETTE.player;
        ctx.font = `800 11px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(`COST ${node.cost}`, dest.cx, dest.cy - 22);
        ctx.textAlign = 'left';
      }
    }

    return { reachable, activePreview };
  }

  function drawUnitsAndFx(state) {
    const active = getActiveUnit(state);
    for (const u of state.units) {
      if (!u.alive) continue;
      const b = LAYOUT.board;
      const cx = b.x + u.renderX * b.tileW + b.tileW / 2;
      const cy = b.y + u.renderY * b.tileH + b.tileH / 2 + 2;

      if (active && active.id === u.id && state.screen === 'play') {
        ctx.strokeStyle = PALETTE.amber;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(cx, cy + 15, 24, 9, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      const col = u.team === 'player' ? PALETTE.player : u.cls === 'singer' ? PALETTE.singer : PALETTE.enemy;
      const dark = u.team === 'player' ? PALETTE.playerDark : PALETTE.enemyDark;
      drawSilhouette(ctx, u.cls, cx, cy, 1.0, col, dark);

      // Chunky segmented HP bar
      const bw = 54;
      const bx = cx - bw / 2;
      const by = cy - 28;
      ctx.fillStyle = '#07131a';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 8);
      ctx.fillStyle = col;
      ctx.fillRect(bx, by, Math.max(2, (bw * u.hp) / u.maxHp), 6);
      ctx.strokeStyle = '#07131a';
      ctx.lineWidth = 1;
      const segs = Math.min(u.maxHp, 6);
      for (let i = 1; i < segs; i += 1) {
        const sx = bx + (bw * i) / segs;
        ctx.beginPath();
        ctx.moveTo(sx, by);
        ctx.lineTo(sx, by + 6);
        ctx.stroke();
      }

      // Status badges
      const tags = [];
      if (u.stunned > 0) tags.push('STUN');
      if (u.guarded > 0) tags.push('GUARD');
      if (u.marked > 0) tags.push('MARK');
      if (u.empowered > 0) tags.push('+DMG');
      if (tags.length > 0) {
        const tag = tags[0];
        ctx.fillStyle = '#07131a';
        ctx.fillRect(cx - 22, cy + 16, 44, 13);
        ctx.fillStyle = tag === 'STUN' ? PALETTE.stun : tag === 'GUARD' ? PALETTE.player : PALETTE.amber;
        ctx.font = `800 9px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(tag, cx, cy + 26);
        ctx.textAlign = 'left';
      }
    }

    // Transient FX
    for (const f of state.fx) {
      const alpha = Math.max(0, Math.min(1, f.ttl / f.maxTtl));
      ctx.save();
      ctx.globalAlpha = alpha;
      const p1 = tileCenter(f.x, f.y);
      if (f.kind === 'line') {
        const p2 = tileCenter(f.x2, f.y2);
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(p1.cx, p1.cy);
        ctx.lineTo(p2.cx, p2.cy);
        ctx.stroke();
      } else if (f.kind === 'ring') {
        const r = 16 + (1 - alpha) * 44;
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p1.cx, p1.cy, r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (f.kind === 'text') {
        const rise = (1 - alpha) * 20;
        ctx.font = `800 15px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#07131a';
        ctx.fillText(f.text, p1.cx + 1, p1.cy - 26 - rise + 1);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, p1.cx, p1.cy - 26 - rise);
        ctx.textAlign = 'left';
      }
      ctx.restore();
    }
  }

  function drawRightPanel(state, activePreview) {
    const p = LAYOUT.panel;
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.lineWidth = 2;
    roundRect(ctx, p.x, p.y, p.w, p.h, 10);
    ctx.fill();
    ctx.stroke();

    const focus = state.hoverTile ?? state.cursor;
    const tile = focus ? tileAt(state.map, focus.x, focus.y) : null;
    const target = focus ? unitAt(state.units, focus.x, focus.y) : null;

    ctx.fillStyle = PALETTE.amber;
    ctx.font = `800 13px ${FONT}`;
    ctx.fillText('TACTICAL INTEL', p.x + 16, p.y + 26);

    if (tile) {
      const tInfo = TERRAIN[tile.type];
      ctx.fillStyle = PALETTE.text;
      ctx.font = `700 16px ${FONT}`;
      ctx.fillText(`${tInfo.name} (${tile.x},${tile.y})`, p.x + 16, p.y + 52);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 13px ${FONT}`;
      const flags = [
        `Elev ${tile.elev}`,
        tInfo.passable ? `Move Cost ${tInfo.cost}` : 'Impassable',
        tile.haze ? 'Dusk Haze (Ranged Miss)' : null,
        tile.type === 'R' ? 'Blocks LOS / Stuns on push' : null,
        tile.type === 'L' ? 'Adj units +1 Ranged Reach' : null,
      ].filter(Boolean).join(' • ');
      ctx.fillText(flags.slice(0, 52), p.x + 16, p.y + 73);
    }

    if (target) {
      ctx.fillStyle = '#0a1922';
      ctx.strokeStyle = PALETTE.panelBorder;
      roundRect(ctx, p.x + 14, p.y + 88, p.w - 28, 72, 8);
      ctx.fill();
      ctx.stroke();
      const col = target.team === 'player' ? PALETTE.player : target.cls === 'singer' ? PALETTE.singer : PALETTE.enemy;
      ctx.fillStyle = col;
      ctx.font = `800 15px ${FONT}`;
      ctx.fillText(`${target.name}  —  ${target.role}`, p.x + 26, p.y + 112);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `600 13px ${FONT}`;
      ctx.fillText(`HP ${target.hp}/${target.maxHp}   •   Move ${target.move}   •   Spd ${target.speed}`, p.x + 26, p.y + 133);
      const conds = [
        target.guarded ? 'Guarded (-2 dmg)' : null,
        target.taunt ? 'Taunting' : null,
        target.marked ? 'Marked (+1 dmg)' : null,
        target.empowered ? 'Empowered (+1 dmg)' : null,
        target.stunned ? 'Stunned' : null,
      ].filter(Boolean).join(', ') || 'No active status';
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(conds, p.x + 26, p.y + 151);
    }

    // Action Preview Box
    ctx.fillStyle = '#0a1922';
    ctx.strokeStyle = activePreview?.canTarget && activePreview.willHit ? PALETTE.amber : PALETTE.panelBorder;
    roundRect(ctx, p.x + 14, p.y + 170, p.w - 28, 62, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 11px ${FONT}`;
    ctx.fillText('ACTION PREVIEW', p.x + 26, p.y + 190);
    ctx.fillStyle = activePreview
      ? (activePreview.canTarget && activePreview.willHit ? PALETTE.amber : '#fca5a5')
      : PALETTE.text;
    ctx.font = `800 15px ${FONT}`;
    ctx.fillText(activePreview ? activePreview.reason : 'Hover enemy or tile to preview', p.x + 26, p.y + 216);

    // Combat Log
    ctx.fillStyle = PALETTE.amber;
    ctx.font = `800 13px ${FONT}`;
    ctx.fillText('COMBAT LOG', p.x + 16, p.y + 258);
    ctx.font = `500 12px ${FONT}`;
    for (let i = 0; i < Math.min(7, state.log.length); i += 1) {
      ctx.fillStyle = i === 0 ? PALETTE.text : PALETTE.muted;
      ctx.fillText(state.log[i].slice(0, 56), p.x + 16, p.y + 280 + i * 21);
    }

    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 11px ${FONT}`;
    ctx.fillText('Deep Water = Drown • Reef = Stun/Cover • Lantern = +1 Rng', p.x + 16, p.y + p.h - 14);
  }

  function drawBottomBar(state) {
    const b = LAYOUT.bar;
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.lineWidth = 2;
    roundRect(ctx, b.x, b.y, b.w, b.h, 10);
    ctx.fill();
    ctx.stroke();

    const active = getActiveUnit(state);
    if (!active) return;
    const col = active.team === 'player' ? PALETTE.player : PALETTE.enemy;
    const dark = active.team === 'player' ? PALETTE.playerDark : PALETTE.enemyDark;
    drawSilhouette(ctx, active.cls, b.x + 52, b.y + 62, 1.35, col, dark);

    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 18px ${FONT}`;
    ctx.fillText(`${active.name}`, b.x + 96, b.y + 36);
    ctx.fillStyle = col;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText(active.role, b.x + 96, b.y + 56);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText(`HP ${active.hp}/${active.maxHp}  •  Move ${active.move}`, b.x + 96, b.y + 78);
    const lantern = nextToLantern(state.map, active.x, active.y);
    const stepStatus = `${active.moved ? 'MOVED' : 'MOVE'} • ${active.acted ? 'ACTED' : 'ACTION'}${lantern ? ' • +1 RNG' : ''}`;
    ctx.fillStyle = lantern ? PALETTE.amber : PALETTE.player;
    ctx.font = `700 11px ${FONT}`;
    ctx.fillText(stepStatus, b.x + 96, b.y + 100);

    const abRects = [UI_RECTS.ability0, UI_RECTS.ability1];
    for (let i = 0; i < active.abilities.length && i < 2; i += 1) {
      const ab = ABILITIES[active.abilities[i]];
      const r = abRects[i];
      const selected = state.selectedAbility === ab.id && active.team === 'player' && !active.acted;
      ctx.fillStyle = selected ? '#183747' : '#0a1922';
      ctx.strokeStyle = selected ? PALETTE.amber : PALETTE.panelBorder;
      ctx.lineWidth = selected ? 2.5 : 1.5;
      roundRect(ctx, r.x, r.y, r.w, r.h, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = selected ? PALETTE.amber : PALETTE.text;
      ctx.font = `800 16px ${FONT}`;
      ctx.fillText(`[${ab.key ?? i + 1}] ${ab.name}`, r.x + 14, r.y + 28);

      const rng = getAbilityRange(active, ab, state.map);
      ctx.fillStyle = PALETTE.player;
      ctx.font = `700 12px ${FONT}`;
      const rngText = rng.maxRng === 0 ? 'Self' : rng.minRng === rng.maxRng ? `Rng ${rng.minRng}` : `Rng ${rng.minRng}-${rng.maxRng}`;
      const dmgText = ab.dmg > 0 ? `${ab.dmg} Dmg` : ab.heal ? `+${ab.heal} HP` : 'Shield';
      ctx.fillText(`${rngText}  •  ${dmgText}${rng.lanternBonus ? ' (+1)' : ''}`, r.x + 14, r.y + 50);

      ctx.fillStyle = PALETTE.muted;
      ctx.font = `500 12px ${FONT}`;
      ctx.fillText(ab.desc, r.x + 14, r.y + 74);
    }

    const eb = UI_RECTS.endBtn;
    const playerTurn = active.team === 'player' && state.screen === 'play';
    ctx.fillStyle = playerTurn ? '#14444a' : '#0d2029';
    ctx.strokeStyle = playerTurn ? PALETTE.player : PALETTE.panelBorder;
    ctx.lineWidth = 2;
    roundRect(ctx, eb.x, eb.y, eb.w, eb.h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(playerTurn ? 'END TURN' : 'ENEMY TURN', eb.x + eb.w / 2, eb.y + 44);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 12px ${FONT}`;
    ctx.fillText(playerTurn ? '[E] / Space' : 'Resolving...', eb.x + eb.w / 2, eb.y + 66);

    const rb = UI_RECTS.restartBtn;
    ctx.fillStyle = '#18242c';
    ctx.strokeStyle = PALETTE.panelBorder;
    roundRect(ctx, rb.x, rb.y, rb.w, rb.h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 14px ${FONT}`;
    ctx.fillText('RESTART', rb.x + rb.w / 2, rb.y + 44);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 12px ${FONT}`;
    ctx.fillText('[R]', rb.x + rb.w / 2, rb.y + 66);
    ctx.textAlign = 'left';
  }

  function drawOverlay(state) {
    if (state.screen === 'play') return;
    ctx.fillStyle = 'rgba(7, 19, 26, 0.72)';
    ctx.fillRect(0, 0, LAYOUT.W, LAYOUT.H);

    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = state.screen === 'win' ? PALETTE.player : state.screen === 'lose' ? PALETTE.danger : PALETTE.amber;
    ctx.lineWidth = 3;
    roundRect(ctx, 320, 148, 640, 412, 16);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    if (state.screen === 'title') {
      ctx.fillStyle = PALETTE.amber;
      ctx.font = `900 46px ${FONT}`;
      ctx.fillText('TIDEWRIGHT', 640, 224);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `600 18px ${FONT}`;
      ctx.fillText('Turn-based skirmish on a sinking sandflat at dusk', 640, 262);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 15px ${FONT}`;
      ctx.fillText('• Hook or Shove Rust Tide Drifters into Deep Water to drown them', 640, 316);
      ctx.fillText('• Slam foes into Reefs to stun; fire Flares to burn away Dusk Haze', 640, 348);
      ctx.fillText('• Every 3 rounds the tide rises — claim the high central sand', 640, 380);
    } else if (state.screen === 'win') {
      ctx.fillStyle = PALETTE.player;
      ctx.font = `900 42px ${FONT}`;
      ctx.fillText('VICTORY — TIDE HELD', 640, 226);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `600 18px ${FONT}`;
      ctx.fillText(`The Rust Tide is broken in ${state.round} rounds (Tide Lv ${state.tideLevel}).`, 640, 272);
      ctx.fillStyle = PALETTE.amber;
      ctx.font = `700 17px ${FONT}`;
      ctx.fillText(`Drifters Slain: ${state.stats.slain}   •   Drowned: ${state.stats.drowned}   •   Reef Stuns: ${state.stats.stunned}`, 640, 344);
    } else {
      ctx.fillStyle = PALETTE.danger;
      ctx.font = `900 36px ${FONT}`;
      ctx.fillText('DEFEAT — LOST TO THE TIDE', 640, 226);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `600 18px ${FONT}`;
      ctx.fillText(`The crew fell on Round ${state.round} (Tide Lv ${state.tideLevel}).`, 640, 272);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `700 17px ${FONT}`;
      ctx.fillText(`Drifters Slain: ${state.stats.slain}   •   Drowned: ${state.stats.drowned}   •   Reef Stuns: ${state.stats.stunned}`, 640, 344);
    }

    const btn = UI_RECTS.overlayBtn;
    ctx.fillStyle = state.screen === 'lose' ? PALETTE.enemy : PALETTE.amber;
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 10);
    ctx.fill();
    ctx.fillStyle = '#07131a';
    ctx.font = `900 18px ${FONT}`;
    ctx.fillText(state.screen === 'title' ? 'START SKIRMISH [ENTER]' : 'PLAY AGAIN [R]', 640, btn.y + 35);
    ctx.textAlign = 'left';
  }

  return {
    draw(state, muted, nowSec = 0) {
      if (canvas.width !== LAYOUT.W || canvas.height !== LAYOUT.H) {
        canvas.width = LAYOUT.W;
        canvas.height = LAYOUT.H;
      }
      ctx.fillStyle = PALETTE.bg;
      ctx.fillRect(0, 0, LAYOUT.W, LAYOUT.H);
      drawTopStrip(state, muted);
      drawBoard(state, nowSec);
      const { activePreview } = drawTacticalOverlays(state);
      drawUnitsAndFx(state);
      drawRightPanel(state, activePreview);
      drawBottomBar(state);
      drawOverlay(state);
    },
  };
}
