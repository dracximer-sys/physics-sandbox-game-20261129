// GRAVITY YARD — the hand-written 2D rigid-body engine.
// One job: circles and OBB boxes, SAT collision, sequential impulses,
// spring / pin / axle joints, explosions. No DOM, no Math.random,
// no clock: the same inputs always step to the same state.

import { DT } from './config.js';

const TAU = Math.PI * 2;
const REST_SPEED = 60; // restitution only kicks in above this impact speed
const BAUMGARTE = 0.2; // how hard penetration is pushed back out, per step
const SLOP = 0.5; // penetration (px) tolerated before correction starts
const SOLVER_ITERATIONS = 10;

// ---------------------------------------------------------------- bodies

let nextBodyId = 1;

/**
 * A rigid body. Circles carry `radius`; boxes carry half extents `hw`
 * and `hh`. Static bodies have invMass and invInertia zero, so the
 * solver never moves them.
 */
export function makeBody(opts) {
  const material = opts.material;
  const body = {
    id: nextBodyId++,
    kind: opts.kind,
    x: opts.x,
    y: opts.y,
    angle: opts.angle || 0,
    vx: 0,
    vy: 0,
    w: 0,
    friction: material.friction,
    restitution: material.restitution,
    density: material.density,
    material: opts.materialName || 'wood',
    isStatic: !!opts.isStatic,
    label: opts.label || '',
    data: opts.data || {},
    radius: 0,
    hw: 0,
    hh: 0,
    invMass: 0,
    invInertia: 0,
  };
  let mass = 0;
  let inertia = 0;
  if (body.kind === 'circle') {
    body.radius = opts.radius;
    mass = Math.PI * opts.radius * opts.radius * material.density;
    inertia = 0.5 * mass * opts.radius * opts.radius;
  } else {
    body.hw = opts.w / 2;
    body.hh = opts.h / 2;
    mass = opts.w * opts.h * material.density;
    inertia = (mass * (opts.w * opts.w + opts.h * opts.h)) / 12;
  }
  if (!body.isStatic && mass > 0) {
    body.invMass = 1 / mass;
    body.invInertia = 1 / inertia;
  }
  return body;
}

/** A body's centre, as a fresh {x, y}. */
export function bodyCenter(body) {
  return { x: body.x, y: body.y };
}

/** Rotate a local point by a body's angle and add its position. */
export function localToWorld(body, lx, ly) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

/** A body's axis-aligned bounding box, for the broad phase. */
export function bodyAABB(body) {
  if (body.kind === 'circle') {
    const r = body.radius;
    return { x0: body.x - r, y0: body.y - r, x1: body.x + r, y1: body.y + r };
  }
  const c = Math.abs(Math.cos(body.angle));
  const s = Math.abs(Math.sin(body.angle));
  const ex = body.hw * c + body.hh * s;
  const ey = body.hw * s + body.hh * c;
  return { x0: body.x - ex, y0: body.y - ey, x1: body.x + ex, y1: body.y + ey };
}

/** Whether a world point lies inside a body (tools use this to pick). */
export function pointInBody(body, px, py) {
  if (body.kind === 'circle') {
    const dx = px - body.x;
    const dy = py - body.y;
    return dx * dx + dy * dy <= body.radius * body.radius;
  }
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = px - body.x;
  const dy = py - body.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return Math.abs(lx) <= body.hw && Math.abs(ly) <= body.hh;
}

// ---------------------------------------------------------------- impulses

/** Velocity of a body at a world point (linear plus angular). */
function velocityAt(body, px, py) {
  const rx = px - body.x;
  const ry = py - body.y;
  return { x: body.vx - body.w * ry, y: body.vy + body.w * rx };
}

/** Apply a linear impulse at a world point (linear + angular kick). */
function applyImpulse(body, ix, iy, px, py) {
  if (body.isStatic) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.w += body.invInertia * (rx * iy - ry * ix);
}

/** 2D cross product (a scalar): ax*by - ay*bx. */
function cross(ax, ay, bx, by) {
  return ax * by - ay * bx;
}

// ---------------------------------------------------------------- contacts

/**
 * One contact point between two bodies, ready for the solver.
 * `jn` / `jt` accumulate the impulses of this step so friction stays
 * bounded by the normal force and resting contacts stay calm.
 */
function makeContact(a, b, px, py, nx, ny, pen) {
  return {
    a, b, x: px, y: py, nx, ny, pen,
    fric: Math.sqrt(a.friction * b.friction),
    rest: Math.max(a.restitution, b.restitution),
    jn: 0, jt: 0, vn0: 0,
  };
}

function collideCircleCircle(a, b, out) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rr = a.radius + b.radius;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr) return;
  const d = Math.sqrt(d2);
  const nx = d > 1e-9 ? dx / d : 1;
  const ny = d > 1e-9 ? dy / d : 0;
  out.push(makeContact(
    a, b,
    a.x + nx * a.radius, a.y + ny * a.radius,
    nx, ny, rr - d,
  ));
}

function collideCircleBox(circle, box, out) {
  // Circle into the box's local frame, clamp to the box, back out.
  const c = Math.cos(-box.angle);
  const s = Math.sin(-box.angle);
  const dx = circle.x - box.x;
  const dy = circle.y - box.y;
  let lx = dx * c - dy * s;
  let ly = dx * s + dy * c;
  const inside = Math.abs(lx) <= box.hw && Math.abs(ly) <= box.hh;
  let nx;
  let ny;
  let pen;
  let px;
  let py;
  if (inside) {
    // Push out along the nearest face.
    const ox = box.hw - Math.abs(lx);
    const oy = box.hh - Math.abs(ly);
    if (ox < oy) {
      const sx = lx >= 0 ? 1 : -1;
      nx = Math.cos(box.angle) * sx;
      ny = Math.sin(box.angle) * sx;
      pen = circle.radius + ox;
      px = box.x + sx * box.hw * Math.cos(box.angle) - ly * Math.sin(box.angle);
      py = box.y + sx * box.hw * Math.sin(box.angle) + ly * Math.cos(box.angle);
    } else {
      const sy = ly >= 0 ? 1 : -1;
      nx = -Math.sin(box.angle) * sy;
      ny = Math.cos(box.angle) * sy;
      pen = circle.radius + oy;
      px = box.x + lx * Math.cos(box.angle) - sy * box.hh * Math.sin(box.angle);
      py = box.y + lx * Math.sin(box.angle) + sy * box.hh * Math.cos(box.angle);
    }
    // Normal points from the box toward the circle: the face normal
    // already does, unless the circle sits on the box's far side.
    if ((circle.x - box.x) * nx + (circle.y - box.y) * ny < 0) {
      nx = -nx;
      ny = -ny;
    }
  } else {
    const cx = Math.max(-box.hw, Math.min(box.hw, lx));
    const cy = Math.max(-box.hh, Math.min(box.hh, ly));
    const ex = lx - cx;
    const ey = ly - cy;
    const d = Math.sqrt(ex * ex + ey * ey);
    if (d >= circle.radius) return;
    const wc = Math.cos(box.angle);
    const ws = Math.sin(box.angle);
    nx = (ex * wc - ey * ws) / d;
    ny = (ex * ws + ey * wc) / d;
    pen = circle.radius - d;
    px = box.x + cx * wc - cy * ws;
    py = box.y + cx * ws + cy * wc;
  }
  out.push(makeContact(box, circle, px, py, nx, ny, pen));
}

function boxAxes(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return [{ x: c, y: s }, { x: -s, y: c }];
}

function boxRadius(body, axes, ax, ay) {
  return (
    body.hw * Math.abs(ax * axes[0].x + ay * axes[0].y) +
    body.hh * Math.abs(ax * axes[1].x + ay * axes[1].y)
  );
}

function boxCorners(body) {
  const out = [];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      out.push(localToWorld(body, sx * body.hw, sy * body.hh));
    }
  }
  return out;
}

function vertexInsideBox(px, py, box) {
  const c = Math.cos(-box.angle);
  const s = Math.sin(-box.angle);
  const dx = px - box.x;
  const dy = py - box.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return Math.abs(lx) <= box.hw + 0.5 && Math.abs(ly) <= box.hh + 0.5;
}

function collideBoxBox(a, b, out) {
  const axesA = boxAxes(a);
  const axesB = boxAxes(b);
  const axes = [axesA[0], axesA[1], axesB[0], axesB[1]];
  let bestOverlap = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const ra = boxRadius(a, axesA, axis.x, axis.y);
    const rb = boxRadius(b, axesB, axis.x, axis.y);
    const center = Math.abs((b.x - a.x) * axis.x + (b.y - a.y) * axis.y);
    const overlap = ra + rb - center;
    if (overlap < 0) return;
    if (overlap < bestOverlap) {
      bestOverlap = overlap;
      bestAxis = axis;
    }
  }
  // Normal points from A toward B.
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  // Contact points: each box's corners that lie inside the other box.
  const points = [];
  for (const p of boxCorners(a)) {
    if (vertexInsideBox(p.x, p.y, b)) points.push(p);
  }
  for (const p of boxCorners(b)) {
    if (vertexInsideBox(p.x, p.y, a)) points.push(p);
  }
  if (points.length === 0) {
    // Edge crossing with no corner inside: use the midpoint of centres.
    points.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  // Keep the two deepest points (furthest along the normal from A).
  points.sort((p, q) => (q.x * nx + q.y * ny) - (p.x * nx + p.y * ny));
  const kept = points.slice(0, 2);
  for (const p of kept) {
    out.push(makeContact(a, b, p.x, p.y, nx, ny, bestOverlap));
  }
}

/** All contacts between the bodies, broad phase first (AABBs). */
export function detectContacts(bodies) {
  const out = [];
  const boxes = bodies.map(bodyAABB);
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      if (a.isStatic && b.isStatic) continue;
      const aa = boxes[i];
      const ab = boxes[j];
      if (aa.x1 < ab.x0 || ab.x1 < aa.x0 || aa.y1 < ab.y0 || ab.y1 < aa.y0) continue;
      if (a.kind === 'circle' && b.kind === 'circle') collideCircleCircle(a, b, out);
      else if (a.kind === 'circle') collideCircleBox(a, b, out);
      else if (b.kind === 'circle') collideCircleBox(b, a, out);
      else collideBoxBox(a, b, out);
    }
  }
  return out;
}

// ---------------------------------------------------------------- solver

function solveContact(contact, dt) {
  const { a, b } = contact;
  const rax = contact.x - a.x;
  const ray = contact.y - a.y;
  const rbx = contact.x - b.x;
  const rby = contact.y - b.y;
  const va = velocityAt(a, contact.x, contact.y);
  const vb = velocityAt(b, contact.x, contact.y);
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  const nx = contact.nx;
  const ny = contact.ny;
  const vn = rvx * nx + rvy * ny;

  // Normal impulse, with restitution only for real impacts and a
  // Baumgarte bias that gently pushes penetration back out.
  const rnA = cross(rax, ray, nx, ny);
  const rnB = cross(rbx, rby, nx, ny);
  const kn =
    a.invMass + b.invMass + a.invInertia * rnA * rnA + b.invInertia * rnB * rnB;
  if (kn <= 0) return;
  const restBias = contact.vn0 < -REST_SPEED ? -contact.rest * contact.vn0 : 0;
  const penBias = (BAUMGARTE / dt) * Math.max(0, contact.pen - SLOP);
  let lambda = (1 / kn) * (-vn + restBias + penBias);
  const oldJn = contact.jn;
  contact.jn = Math.max(0, oldJn + lambda);
  lambda = contact.jn - oldJn;
  applyImpulse(a, -lambda * nx, -lambda * ny, contact.x, contact.y);
  applyImpulse(b, lambda * nx, lambda * ny, contact.x, contact.y);

  // Friction, clamped by the normal force actually applied.
  const tx = -ny;
  const ty = nx;
  const va2 = velocityAt(a, contact.x, contact.y);
  const vb2 = velocityAt(b, contact.x, contact.y);
  const vt = (vb2.x - va2.x) * tx + (vb2.y - va2.y) * ty;
  const rtA = cross(rax, ray, tx, ty);
  const rtB = cross(rbx, rby, tx, ty);
  const kt =
    a.invMass + b.invMass + a.invInertia * rtA * rtA + b.invInertia * rtB * rtB;
  if (kt <= 0) return;
  let lambdaT = (-vt / kt);
  const maxFriction = contact.fric * contact.jn;
  const oldJt = contact.jt;
  contact.jt = Math.max(-maxFriction, Math.min(maxFriction, oldJt + lambdaT));
  lambdaT = contact.jt - oldJt;
  applyImpulse(a, -lambdaT * tx, -lambdaT * ty, contact.x, contact.y);
  applyImpulse(b, lambdaT * tx, lambdaT * ty, contact.x, contact.y);
}

// ---------------------------------------------------------------- joints

/**
 * A spring between two anchor points: { type:'spring', a, b, ax, ay, bx,
 * by, rest, oneSided }. Anchors are local to each body. A one-sided
 * spring (a chain) only pulls when stretched past its rest length.
 */
export function makeSpring(a, b, ax, ay, bx, by, rest, oneSided) {
  return {
    type: 'spring', a, b, ax, ay, bx, by, rest,
    oneSided: !!oneSided,
  };
}

/**
 * A pin: two anchor points held together. { type:'pin', a, b, ax, ay, bx,
 * by }. When b is null, (bx, by) is a fixed world point. An axle is a
 * pin whose second anchor is a wheel's centre, so the wheel spins free.
 */
export function makePin(a, b, ax, ay, bx, by, kind) {
  return { type: kind || 'pin', a, b, ax, ay, bx, by };
}

function solveSpring(joint, dt) {
  const pa = localToWorld(joint.a, joint.ax, joint.ay);
  const pb = localToWorld(joint.b, joint.bx, joint.by);
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 1e-9) return;
  const c = len - joint.rest;
  if (joint.oneSided && c <= 0) return;
  const nx = dx / len;
  const ny = dy / len;
  const va = velocityAt(joint.a, pa.x, pa.y);
  const vb = velocityAt(joint.b, pb.x, pb.y);
  const vn = (vb.x - va.x) * nx + (vb.y - va.y) * ny;
  const rax = pa.x - joint.a.x;
  const ray = pa.y - joint.a.y;
  const rbx = pb.x - joint.b.x;
  const rby = pb.y - joint.b.y;
  const rnA = cross(rax, ray, nx, ny);
  const rnB = cross(rbx, rby, nx, ny);
  const k =
    joint.a.invMass + joint.b.invMass +
    joint.a.invInertia * rnA * rnA + joint.b.invInertia * rnB * rnB;
  if (k <= 0) return;
  const lambda = (-1 / k) * (vn + (0.12 / dt) * c);
  applyImpulse(joint.a, -lambda * nx, -lambda * ny, pa.x, pa.y);
  applyImpulse(joint.b, lambda * nx, lambda * ny, pb.x, pb.y);
}

function solvePin(joint, dt) {
  const a = joint.a;
  const b = joint.b;
  const pa = localToWorld(a, joint.ax, joint.ay);
  const pb = b ? localToWorld(b, joint.bx, joint.by) : { x: joint.bx, y: joint.by };
  const cx = pb.x - pa.x;
  const cy = pb.y - pa.y;
  const va = velocityAt(a, pa.x, pa.y);
  const vb = b ? velocityAt(b, pb.x, pb.y) : { x: 0, y: 0 };
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  const rax = pa.x - a.x;
  const ray = pa.y - a.y;
  const rbx = b ? pb.x - b.x : 0;
  const rby = b ? pb.y - b.y : 0;
  // K = invM*I + invI * [[ry^2, -rx*ry], [-rx*ry, rx^2]], summed over both.
  let k00 = a.invMass + a.invInertia * ray * ray;
  let k01 = -a.invInertia * rax * ray;
  let k11 = a.invMass + a.invInertia * rax * rax;
  if (b) {
    k00 += b.invMass + b.invInertia * rby * rby;
    k01 += -b.invInertia * rbx * rby;
    k11 += b.invMass + b.invInertia * rbx * rbx;
  }
  const bias = 0.12 / dt;
  const rhsx = -(rvx + bias * cx);
  const rhsy = -(rvy + bias * cy);
  const det = k00 * k11 - k01 * k01;
  if (Math.abs(det) < 1e-12) return;
  const lx = (k11 * rhsx - k01 * rhsy) / det;
  const ly = (-k01 * rhsx + k00 * rhsy) / det;
  applyImpulse(a, -lx, -ly, pa.x, pa.y);
  if (b) applyImpulse(b, lx, ly, pb.x, pb.y);
}

function solveJoint(joint, dt) {
  if (joint.type === 'spring') solveSpring(joint, dt);
  else solvePin(joint, dt);
}

// ---------------------------------------------------------------- stepping

/** Advance every dynamic body: gravity, wind, drag, integrate. Speeds are
 * capped so a solver kick or an explosion can never fling a body out of
 * the yard; drag is strong enough to stop a blast-driven slide. */
export function integrateBodies(bodies, dt, gravity, wind) {
  const MAX_SPEED = 900;
  const MAX_SPIN = 40;
  for (const body of bodies) {
    if (body.isStatic) continue;
    body.vx += wind * dt;
    body.vy += gravity * dt;
    const drag = 1 - 0.2 * dt;
    body.vx *= drag;
    body.vy *= drag;
    body.w *= drag;
    const speed = Math.sqrt(body.vx * body.vx + body.vy * body.vy);
    if (speed > MAX_SPEED) {
      body.vx *= MAX_SPEED / speed;
      body.vy *= MAX_SPEED / speed;
    }
    if (body.w > MAX_SPIN) body.w = MAX_SPIN;
    if (body.w < -MAX_SPIN) body.w = -MAX_SPIN;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.angle += body.w * dt;
    body.angle = Math.atan2(Math.sin(body.angle), Math.cos(body.angle));
  }
}

/**
 * Solve contacts and joints for one step. `contacts` is the list from
 * detectContacts, taken after integration. Resting bodies get a gentle
 * settle damping so stacks stop jittering without ever freezing.
 */
export function solveStep(bodies, contacts, joints, dt) {
  for (const contact of contacts) {
    const va = velocityAt(contact.a, contact.x, contact.y);
    const vb = velocityAt(contact.b, contact.x, contact.y);
    contact.vn0 =
      (vb.x - va.x) * contact.nx + (vb.y - va.y) * contact.ny;
  }
  for (let i = 0; i < SOLVER_ITERATIONS; i++) {
    for (const contact of contacts) solveContact(contact, dt);
    for (const joint of joints) solveJoint(joint, dt);
  }
  for (const body of bodies) {
    if (body.isStatic) continue;
    const speed = Math.sqrt(body.vx * body.vx + body.vy * body.vy);
    if (speed < 8 && Math.abs(body.w) < 0.2) {
      body.vx *= 0.9;
      body.vy *= 0.9;
      body.w *= 0.9;
    }
  }
}

/**
 * An explosion: a radial velocity kick, strongest at the centre, plus
 * a spin from hitting each body slightly off-centre. Deterministic.
 */
export function applyExplosion(bodies, x, y, radius, power) {
  for (const body of bodies) {
    if (body.isStatic) continue;
    let dx = body.x - x;
    let dy = body.y - y;
    let d = Math.sqrt(dx * dx + dy * dy);
    if (d >= radius) continue;
    if (d < 1) {
      dx = 0;
      dy = -1;
      d = 1;
    }
    const falloff = 1 - d / radius;
    const kick = power * falloff;
    const nx = dx / d;
    const ny = dy / d;
    const reach = body.kind === 'circle' ? body.radius : Math.max(body.hw, body.hh);
    const px = body.x + -ny * reach * 0.4;
    const py = body.y + nx * reach * 0.4;
    applyImpulse(body, (nx * kick) / body.invMass, (ny * kick) / body.invMass, px, py);
  }
}

export { DT };
