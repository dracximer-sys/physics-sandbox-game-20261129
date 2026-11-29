// GRAVITY YARD — the tools: mouse and keyboard play.
// One job: turn pointer and key presses into world edits — grab, spawn,
// spring, pin, boom, erase. The engine and the scene live elsewhere.

import { WORLD_WIDTH, WORLD_HEIGHT, TOOLS } from './config.js';
import { makePin, localToWorld } from './physics.js';
import {
  bodyAt,
  spawnBall,
  spawnCrate,
  spawnPlank,
  spawnWheel,
  addSpringBetween,
  addPinAt,
  eraseBody,
  explode,
} from './world.js';

/** Local anchor of a world point on a body. */
function toLocal(body, wx, wy) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = wx - body.x;
  const dy = wy - body.y;
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

/**
 * Wire the canvas and the keyboard to the world. `hooks` carries the
 * game's reactions: onPlace, onBoom, onErase, onLink, onPin, onTool,
 * onPause, onReset, onClear, onToggleSound.
 */
export function createTools(canvas, world, hooks) {
  const tools = {
    tool: 'grab',
    material: 'wood',
    mouse: { x: 0, y: 0, down: false, inside: false },
    grabJoint: null,
    springFirst: null,
  };

  function toWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * WORLD_WIDTH,
      y: ((clientY - rect.top) / rect.height) * WORLD_HEIGHT,
    };
  }

  function spawnAt(kind, x, y) {
    let body = null;
    if (kind === 'ball') body = spawnBall(world, x, y, tools.material);
    else if (kind === 'crate') body = spawnCrate(world, x, y, tools.material);
    else if (kind === 'plank') body = spawnPlank(world, x, y, tools.material);
    else if (kind === 'wheel') body = spawnWheel(world, x, y, tools.material);
    if (body) hooks.onPlace(body);
    return body;
  }

  function onDown(event) {
    const p = toWorld(event.clientX, event.clientY);
    tools.mouse.x = p.x;
    tools.mouse.y = p.y;
    tools.mouse.down = true;
    if (tools.tool === 'grab') {
      const body = bodyAt(world, p.x, p.y);
      if (body) {
        const local = toLocal(body, p.x, p.y);
        const joint = makePin(body, null, local.x, local.y, p.x, p.y, 'grab');
        world.joints.push(joint);
        tools.grabJoint = joint;
      }
    } else if (
      tools.tool === 'ball' || tools.tool === 'crate' ||
      tools.tool === 'plank' || tools.tool === 'wheel'
    ) {
      spawnAt(tools.tool, p.x, p.y);
    } else if (tools.tool === 'spring') {
      const body = bodyAt(world, p.x, p.y);
      if (!body) return;
      const local = toLocal(body, p.x, p.y);
      if (!tools.springFirst) {
        tools.springFirst = { body, x: local.x, y: local.y };
      } else if (body !== tools.springFirst.body) {
        addSpringBetween(
          world, tools.springFirst.body, tools.springFirst.x, tools.springFirst.y,
          body, local.x, local.y,
        );
        hooks.onLink();
        tools.springFirst = null;
      } else {
        tools.springFirst = null;
      }
    } else if (tools.tool === 'pin') {
      const body = bodyAt(world, p.x, p.y);
      if (body) {
        addPinAt(world, body, p.x, p.y);
        hooks.onPin();
      }
    } else if (tools.tool === 'boom') {
      explode(world, p.x, p.y);
      hooks.onBoom();
    } else if (tools.tool === 'erase') {
      const body = bodyAt(world, p.x, p.y);
      if (body && eraseBody(world, body)) hooks.onErase();
    }
  }

  function onMove(event) {
    const p = toWorld(event.clientX, event.clientY);
    tools.mouse.x = p.x;
    tools.mouse.y = p.y;
    tools.mouse.inside = true;
    if (tools.grabJoint) {
      tools.grabJoint.bx = p.x;
      tools.grabJoint.by = p.y;
    }
  }

  function onUp() {
    tools.mouse.down = false;
    if (tools.grabJoint) {
      world.joints = world.joints.filter((j) => j !== tools.grabJoint);
      tools.grabJoint = null;
    }
  }

  function onKey(event) {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    const tool = TOOLS.find((t) => t.key === key);
    if (tool) {
      tools.tool = tool.id;
      tools.springFirst = null;
      hooks.onTool(tool.id);
      return;
    }
    if (key === ' ') {
      event.preventDefault();
      hooks.onPause();
    } else if (key === 'd') {
      hooks.onDrive();
    } else if (key === 'r') {
      hooks.onReset();
    } else if (key === 'c') {
      hooks.onClear();
    } else if (key === 'm') {
      hooks.onToggleSound();
    }
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('keydown', onKey);

  /** What the renderer should preview under the cursor, if anything. */
  tools.ghost = function ghost() {
    if (!tools.mouse.inside) return null;
    const { x, y } = tools.mouse;
    if (tools.tool === 'ball') return { kind: 'circle', radius: 22, x, y, angle: 0 };
    if (tools.tool === 'crate') return { kind: 'box', hw: 23, hh: 23, x, y, angle: 0 };
    if (tools.tool === 'plank') return { kind: 'box', hw: 60, hh: 7, x, y, angle: 0 };
    if (tools.tool === 'wheel') return { kind: 'circle', radius: 20, x, y, angle: 0 };
    return null;
  };

  /** The first spring anchor, so the renderer can draw the aim line. */
  tools.springFrom = function springFrom() {
    if (!tools.springFirst) return null;
    return localToWorld(
      tools.springFirst.body, tools.springFirst.x, tools.springFirst.y,
    );
  };

  return tools;
}
