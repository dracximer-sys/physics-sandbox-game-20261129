// GRAVITY YARD — the renderer: every pixel drawn in code.
// One job: turn a world state into one canvas frame. No assets, no
// network, no text from outside the game.

import {
  WORLD_WIDTH,
  WORLD_HEIGHT,
  GROUND_TOP,
  GAP_START,
  GAP_END,
  PALETTE,
} from './config.js';
import { MATERIALS } from './config.js';
import { localToWorld } from './physics.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function starPath(ctx, x, y, r, points) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = (i * Math.PI) / points - Math.PI / 2;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawBackground(ctx, world) {
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(1, PALETTE.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  // Low sun, setting behind the yard.
  ctx.fillStyle = PALETTE.sun;
  ctx.beginPath();
  ctx.arc(1050, 150, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 179, 71, 0.18)';
  ctx.beginPath();
  ctx.arc(1050, 150, 80, 0, Math.PI * 2);
  ctx.fill();
  // Distant crane silhouettes.
  ctx.fillStyle = PALETTE.farCrane;
  ctx.fillRect(90, 300, 14, 320);
  ctx.fillRect(90, 300, 220, 12);
  ctx.fillRect(290, 312, 6, 60);
  ctx.fillRect(1150, 340, 12, 280);
  ctx.fillRect(1150, 340, 130, 10);
  // Fence along the back.
  ctx.fillStyle = PALETTE.fence;
  for (let x = 0; x < WORLD_WIDTH; x += 64) {
    ctx.fillRect(x + 28, 560, 6, 60);
  }
  ctx.fillRect(0, 566, WORLD_WIDTH, 5);
  ctx.fillRect(0, 592, WORLD_WIDTH, 4);
  // Painted yard sign.
  ctx.save();
  ctx.translate(46, 84);
  ctx.fillStyle = '#6b4a26';
  roundRect(ctx, -6, -26, 220, 62, 8);
  ctx.fill();
  ctx.fillStyle = '#f5d9a0';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('GRAVITY YARD', 4, 2);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#d9b06a';
  ctx.fillText('build it — break it', 4, 24);
  ctx.restore();
}

function drawGround(ctx) {
  // The pit: dark, below the gap.
  ctx.fillStyle = PALETTE.pit;
  ctx.fillRect(GAP_START, GROUND_TOP, GAP_END - GAP_START, WORLD_HEIGHT - GROUND_TOP);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(GAP_START + 12, GROUND_TOP + 30, GAP_END - GAP_START - 24, 8);
  // Ground slabs.
  for (const slab of [
    { x0: -20, x1: GAP_START },
    { x0: GAP_END, x1: WORLD_WIDTH + 20 },
  ]) {
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(slab.x0, GROUND_TOP, slab.x1 - slab.x0, WORLD_HEIGHT - GROUND_TOP);
    ctx.fillStyle = PALETTE.groundEdge;
    ctx.fillRect(slab.x0, GROUND_TOP, slab.x1 - slab.x0, 8);
    // Cracks and stains.
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let x = slab.x0 + 40; x < slab.x1; x += 130) {
      ctx.fillRect(x, GROUND_TOP + 26, 3, 46);
    }
  }
  // Hazard stripes at the gap's edges.
  for (const x0 of [GAP_START - 26, GAP_END]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, GROUND_TOP, 26, 12);
    ctx.clip();
    for (let i = -2; i < 5; i++) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.hazard : '#20242e';
      ctx.save();
      ctx.translate(x0 + i * 10, GROUND_TOP);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(0, -12, 7, 36);
      ctx.restore();
    }
    ctx.restore();
  }
  // Abutment feet under the bridge line.
  ctx.fillStyle = PALETTE.concrete;
  ctx.fillRect(580, 634, 20, WORLD_HEIGHT - 634);
  ctx.fillRect(760, 634, 20, WORLD_HEIGHT - 634);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(580, 634, 20, 5);
  ctx.fillRect(760, 634, 20, 5);
}

function drawCrane(ctx, world) {
  // Mast truss.
  ctx.fillStyle = PALETTE.craneDark;
  ctx.fillRect(318, 120, 24, 500);
  ctx.fillStyle = PALETTE.crane;
  ctx.fillRect(322, 120, 16, 500);
  ctx.strokeStyle = PALETTE.craneDark;
  ctx.lineWidth = 3;
  for (let y = 140; y < 600; y += 40) {
    ctx.beginPath();
    ctx.moveTo(322, y);
    ctx.lineTo(338, y + 40);
    ctx.stroke();
  }
  ctx.fillStyle = PALETTE.crane;
  ctx.fillRect(306, 104, 48, 18);
  ctx.fillStyle = '#20242e';
  ctx.beginPath();
  ctx.arc(330, 120, 9, 0, Math.PI * 2);
  ctx.fill();
  // The chain: short links from the pivot to the ball.
  const ball = world.wrecker;
  if (ball) {
    ctx.strokeStyle = '#c9d2dc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(330, 120);
    ctx.lineTo(ball.x, ball.y);
    ctx.stroke();
    ctx.strokeStyle = '#7d8894';
    ctx.lineWidth = 1.5;
    const links = Math.floor(
      Math.sqrt((ball.x - 330) ** 2 + (ball.y - 120) ** 2) / 16,
    );
    for (let i = 1; i < links; i++) {
      const t = i / links;
      const x = 330 + (ball.x - 330) * t;
      const y = 120 + (ball.y - 120) * t;
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawShelfAndBasket(ctx, world) {
  // Shelf the star sits on.
  ctx.fillStyle = PALETTE.shelf;
  ctx.fillRect(430, 400, 110, 20);
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(430, 400, 110, 4);
  ctx.fillStyle = PALETTE.shelf;
  ctx.fillRect(438, 420, 10, 40);
  ctx.fillRect(522, 420, 10, 40);
  // Basket: an open wire box on the right slab.
  ctx.strokeStyle = PALETTE.basket;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(1100, 600);
  ctx.lineTo(1100, 544);
  ctx.moveTo(1200, 600);
  ctx.lineTo(1200, 544);
  ctx.moveTo(1100, 600);
  ctx.lineTo(1200, 600);
  ctx.stroke();
  ctx.lineWidth = 2;
  for (let x = 1116; x < 1200; x += 14) {
    ctx.beginPath();
    ctx.moveTo(x, 600);
    ctx.lineTo(x, 548);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(1100, 572);
  ctx.lineTo(1200, 572);
  ctx.stroke();
  // Glow when the star is home.
  if (world.star && world.star.x > 1112 && world.star.x < 1188) {
    ctx.fillStyle = 'rgba(255, 217, 74, 0.25)';
    ctx.fillRect(1104, 544, 92, 56);
  }
}

function drawBox(ctx, body) {
  const mat = MATERIALS[body.material] || MATERIALS.wood;
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  ctx.fillStyle = mat.fill;
  roundRect(ctx, -body.hw, -body.hh, body.hw * 2, body.hh * 2, 3);
  ctx.fill();
  ctx.strokeStyle = mat.edge;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (body.label === 'crate' || body.label === 'tower') {
    // Crate: frame, cross planks, nails.
    ctx.strokeStyle = mat.edge;
    ctx.lineWidth = 2;
    ctx.strokeRect(-body.hw + 4, -body.hh + 4, body.hw * 2 - 8, body.hh * 2 - 8);
    ctx.beginPath();
    ctx.moveTo(-body.hw + 4, -body.hh + 4);
    ctx.lineTo(body.hw - 4, body.hh - 4);
    ctx.moveTo(body.hw - 4, -body.hh + 4);
    ctx.lineTo(-body.hw + 4, body.hh - 4);
    ctx.stroke();
    ctx.fillStyle = mat.edge;
    for (const [nx, ny] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.arc(nx * (body.hw - 7), ny * (body.hh - 7), 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (body.label === 'plank') {
    // Plank: grain lines and end bolts.
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-body.hw + 6, -2);
    ctx.lineTo(body.hw - 6, -2);
    ctx.moveTo(-body.hw + 6, 3);
    ctx.lineTo(body.hw - 6, 3);
    ctx.stroke();
    ctx.fillStyle = mat.edge;
    ctx.beginPath();
    ctx.arc(-body.hw + 8, 0, 2.5, 0, Math.PI * 2);
    ctx.arc(body.hw - 8, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (body.label === 'cart') {
    // Cart chassis: bed, cab, headlight.
    ctx.fillStyle = '#c25b4a';
    ctx.fillRect(-body.hw + 6, -body.hh, 34, 12);
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(body.hw - 6, -2, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCircle(ctx, body) {
  const mat = MATERIALS[body.material] || MATERIALS.wood;
  ctx.save();
  ctx.translate(body.x, body.y);
  if (body.label === 'star') {
    ctx.shadowColor = '#ffd94a';
    ctx.shadowBlur = 18;
    ctx.fillStyle = mat.fill;
    starPath(ctx, 0, 0, body.radius + 4, 5);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = mat.edge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fff3b0';
    starPath(ctx, -3, -4, 7, 5);
    ctx.fill();
  } else {
    ctx.fillStyle = mat.fill;
    ctx.beginPath();
    ctx.arc(0, 0, body.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = mat.edge;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Highlight, top-left.
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.arc(-body.radius * 0.35, -body.radius * 0.4, body.radius * 0.4, 0, Math.PI * 2);
    ctx.fill();
    if (body.label === 'wheel') {
      // Hub and spokes, rotating with the wheel.
      ctx.rotate(body.angle);
      ctx.strokeStyle = mat.edge;
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5);
        ctx.lineTo(Math.cos(a) * (body.radius - 3), Math.sin(a) * (body.radius - 3));
        ctx.stroke();
      }
      ctx.fillStyle = '#d99a26';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (body.label === 'wrecker') {
      // Wrecking ball: rivets around the rim.
      ctx.fillStyle = '#5d6b7a';
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * (body.radius - 5), Math.sin(a) * (body.radius - 5), 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawBody(ctx, body) {
  if (body.label === 'ground-left' || body.label === 'ground-right') return;
  if (body.label === 'crane-mast') return;
  if (body.label === 'shelf') return;
  if (body.label.startsWith('basket')) return;
  if (body.label.startsWith('abutment')) return;
  if (body.kind === 'circle') drawCircle(ctx, body);
  else drawBox(ctx, body);
}

function drawJoints(ctx, world) {
  for (const joint of world.joints) {
    if (joint.type === 'spring' && joint !== world.chain) {
      // Spring tool links are drawn as coils; the crane chain is drawn
      // separately in drawCrane.
      const pa = localToWorld(joint.a, joint.ax, joint.ay);
      const pb = localToWorld(joint.b, joint.bx, joint.by);
      const coils = 7;
      ctx.strokeStyle = '#e8eef4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= coils * 2; i++) {
        const t = i / (coils * 2);
        const x = pa.x + (pb.x - pa.x) * t;
        const y = pa.y + (pb.y - pa.y) * t;
        const off = i % 2 === 0 ? 0 : 7;
        const px = x + -((pb.y - pa.y) / Math.max(1, Math.hypot(pb.x - pa.x, pb.y - pa.y))) * off;
        const py = y + ((pb.x - pa.x) / Math.max(1, Math.hypot(pb.x - pa.x, pb.y - pa.y))) * off;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    } else if (joint.type === 'pin') {
      const p = localToWorld(joint.a, joint.ax, joint.ay);
      ctx.fillStyle = '#e8b93a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7a5b00';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (joint.type === 'axle') {
      const p = localToWorld(joint.a, joint.ax, joint.ay);
      ctx.fillStyle = '#d99a26';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function drawGhost(ctx, overlay) {
  if (!overlay || !overlay.ghost) return;
  const g = overlay.ghost;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.translate(g.x, g.y);
  ctx.rotate(g.angle || 0);
  ctx.fillStyle = PALETTE.ghost;
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 1.5;
  if (g.kind === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, g.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    roundRect(ctx, -g.hw, -g.hh, g.hw * 2, g.hh * 2, 3);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
  if (overlay.springFrom) {
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(overlay.springFrom.x, overlay.springFrom.y);
    ctx.lineTo(g.x, g.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** Draw one whole frame of the yard. */
export function drawWorld(ctx, world, overlay) {
  ctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  drawBackground(ctx, world);
  drawGround(ctx);
  drawShelfAndBasket(ctx, world);
  drawCrane(ctx, world);
  for (const body of world.bodies) drawBody(ctx, body);
  drawJoints(ctx, world);
  drawParticles(ctx, world);
  drawGhost(ctx, overlay);
  if (world.flash > 0) {
    ctx.fillStyle = `rgba(255, 200, 120, ${world.flash * 1.6})`;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  }
}
