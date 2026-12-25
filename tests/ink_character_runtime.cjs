const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const sprites = { paint: (box) => ({ kind: 'sprite', box }) };
const feet = {
  shin: (model) => ({ kind: 'shin', model }),
  rig: (ctx, skin, model) => ({ kind: 'math-feet-rig', ctx, skin, model })
};
const context = {
  Math,
  ShuyuSpriteRig: sprites,
  ShuyuLineArt: {},
  ShuyuMathModel: { model: (design) => ({ spec: design, head: design.head || 1, hand: 1 }) },
  ShuyuMathSkin: { make: (_model, wardrobe) => ({ textures: wardrobe.textures }) },
  ShuyuMathFeet: feet,
  ShuyuMathActor: { create: (ctx, options) => ({ ctx, ...options }) }
};
context.globalThis = context;
for (const filename of ['portraits.js', 'cast.js']) {
  vm.runInNewContext(readFileSync(path.join(root, 'character/line-art-mathematicians', filename), 'utf8'), context);
}

for (const profile of [
  { characterId: 'ink-ball-ensemble:gauss', portraitIndex: 0, design: { preset: 'atlas', head: 1.09 } },
  { characterId: 'ink-ball-ensemble:thurston', portraitIndex: 7, design: { preset: 'grid', glasses: false } }
]) {
  const ctx = {};
  const actor = context.ShuyuInkMathCharacter.create(ctx, profile);
  assert.equal(actor.ctx, ctx);
  assert.equal(actor.characterId, profile.characterId);
  assert.equal(actor.portraitIndex, profile.portraitIndex);
  assert.equal(actor.skin.leftHand.kind, 'sprite');
  assert.equal(actor.skin.rightHand.kind, 'sprite');
  assert.equal(actor.skin.Shin.kind, 'shin');
  assert.equal(actor.rigFactory, feet.rig);
}
console.log('ink mathematician factory profiles and shared rig are wired');
