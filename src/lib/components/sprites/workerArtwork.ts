import { Container, Graphics } from 'pixi.js';
import type { LevelDefinition } from '#lib/core/types';
import type { WorkerVariant } from '#lib/persistence/workerPreference';

const coats = {
  mailroom: { base: 0xbb864a, light: 0xe0b474, dark: 0x765034 },
  accounting: { base: 0x538881, light: 0x83b1a3, dark: 0x345953 },
  archive: { base: 0x8e627c, light: 0xc18ea5, dark: 0x5c4056 },
  filter: { base: 0xb06450, light: 0xdf9275, dark: 0x713f39 },
} satisfies Record<LevelDefinition['environment'], { base: number; light: number; dark: number }>;

const INK = 0x392b2c;
const SHIRT = 0xf3dfb2;

type Expression = 'open' | 'blink' | 'wink';

function createEye(x: number) {
  const open = new Graphics()
    .ellipse(0, 0, 4.1, 3).fill(0xffefd7).stroke({ color: INK, width: .8 })
    .ellipse(.65, 0, 1.65, 2.45).fill(0x2a3731)
    .circle(1, -1.05, .6).fill(0xfff6df);
  const closed = new Graphics()
    .moveTo(-3.7, .8).quadraticCurveTo(0, -2.05, 3.7, .8)
    .stroke({ color: INK, width: 1.45, cap: 'round' });
  open.position.set(x, -15.25);
  closed.position.copyFrom(open.position);
  closed.visible = false;
  return { open, closed };
}

export function createWorkerArtwork(variant: WorkerVariant, environment: LevelDefinition['environment']) {
  const female = variant === 'female';
  const coat = coats[environment];
  const skin = female ? 0xedb889 : 0xc79471;
  const skinLight = female ? 0xffd5a5 : 0xe8b08a;
  const skinDark = female ? 0xb7755b : 0x8c5847;
  const hair = female ? 0x5e3a32 : 0x333139;
  const hairLight = female ? 0xa66444 : 0x64565b;

  const view = new Container();
  const body = new Graphics()
    .ellipse(0, 41, 31, 6).fill({ color: 0x081112, alpha: .4 })
    .roundRect(-15, 20, 13, 19, 4).roundRect(2, 20, 13, 19, 4).fill(0x384542)
    .roundRect(-19, 35, 18, 8, 3).roundRect(1, 35, 18, 8, 3).fill(INK)
    .moveTo(-17, 37).lineTo(-7, 37).moveTo(3, 37).lineTo(13, 37)
    .stroke({ color: 0x79564a, width: 1, cap: 'round' })
    .roundRect(-6, -4, 12, 12, 4).fill(skinDark)
    .moveTo(-9, 1).quadraticCurveTo(-22, 1, -25, 10).lineTo(-23, 24)
    .quadraticCurveTo(0, 30, 23, 24).lineTo(25, 10)
    .quadraticCurveTo(22, 1, 9, 1).closePath()
    .fill(coat.base).stroke({ color: coat.dark, width: 1.5 })
    .moveTo(-23, 10).quadraticCurveTo(-19, 2, -9, 2).lineTo(-5, 6)
    .quadraticCurveTo(-16, 5, -23, 10).closePath().fill(coat.light)
    .poly([-9, 2, 0, 6, 9, 2, 0, 16]).fill(SHIRT)
    .moveTo(0, 16).lineTo(0, 26).stroke({ color: coat.dark, width: 1 })
    .roundRect(-16, 12, 8, 8, 1.5).fill(coat.light).stroke({ color: coat.dark, width: .85 })
    .roundRect(8, 10, 9, 5.5, 1).fill(SHIRT)
    .moveTo(10, 12.7).lineTo(15, 12.7).stroke({ color: coat.dark, width: .8 })
    .circle(2.5, 18.5, .85).circle(2.5, 23, .85).fill(SHIRT);

  const arms = new Graphics()
    .ellipse(-24, 23, 4.7, 5.3).ellipse(24, 23, 4.7, 5.3).fill(skin)
    .moveTo(-21, 7).quadraticCurveTo(-26, 6, -28, 12).lineTo(-28, 22)
    .lineTo(-21, 23).lineTo(-18, 12).quadraticCurveTo(-17, 8, -21, 7).closePath()
    .moveTo(21, 7).quadraticCurveTo(26, 6, 28, 12).lineTo(28, 22)
    .lineTo(21, 23).lineTo(18, 12).quadraticCurveTo(17, 8, 21, 7).closePath()
    .fill(coat.light).stroke({ color: coat.dark, width: 1.15 });

  const satchel = new Graphics()
    .moveTo(-27, 24).lineTo(-27, 21).quadraticCurveTo(-23, 17, -19, 21).lineTo(-19, 24)
    .stroke({ color: 0x744f39, width: 1.7, cap: 'round' })
    .roundRect(-32, 23, 18, 12, 3).fill(0x86593f).stroke({ color: 0x51382f, width: 1 })
    .roundRect(-31, 23, 16, 6, 2).fill(0xb48257)
    .roundRect(-25, 27, 4, 3.5, .8).fill(0xe4b773);

  const portrait = new Graphics();
  if (female) {
    portrait.moveTo(-24, -23).bezierCurveTo(-25, -36, -10, -42, 0, -40)
      .bezierCurveTo(20, -42, 25, -33, 25, -20)
      .quadraticCurveTo(24, -6, 28, 1).quadraticCurveTo(20, 7, 9, 3)
      .lineTo(-9, 3).quadraticCurveTo(-20, 6, -27, 1)
      .quadraticCurveTo(-24, -8, -24, -23).closePath().fill(hair);
  }
  portrait.ellipse(-21, -13.5, 4.4, 5.3).ellipse(21, -13.5, 4.4, 5.3)
    .fill(skin).stroke({ color: skinDark, width: 1 })
    .roundRect(-21, -36, 42, 37, female ? 16 : 12)
    .fill(skin).stroke({ color: skinDark, width: 1.2 })
    .moveTo(-19, -16).quadraticCurveTo(-21, -33, -9, -34).lineTo(2, -33)
    .quadraticCurveTo(-16, -28, -19, -16).closePath().fill(skinLight)
    .ellipse(-14, -9.5, 3.8, 1.7).ellipse(14, -9.5, 3.8, 1.7)
    .fill({ color: 0xc7705c, alpha: .38 })
    .moveTo(0, -13).lineTo(-1.7, -9.5).quadraticCurveTo(0, -8, 2.3, -9.5)
    .stroke({ color: skinDark, width: 1, cap: 'round' })
    .moveTo(-4.3, -5.8).quadraticCurveTo(0, -2.2, 5.2, -6.2)
    .stroke({ color: 0x8f4e45, width: 1.35, cap: 'round' })
    .moveTo(-14, -21).quadraticCurveTo(-10, -23, -5, -21.4)
    .moveTo(5, -21.4).quadraticCurveTo(10, -23, 14, -21)
    .stroke({ color: hair, width: 1.3, cap: 'round' });

  if (female) {
    portrait.moveTo(-24, -17).bezierCurveTo(-30, -39, -9, -43, 4, -40)
      .bezierCurveTo(20, -41, 27, -32, 23, -21)
      .quadraticCurveTo(12, -22, 4, -31).quadraticCurveTo(-8, -22, -19, -23)
      .lineTo(-21, -15).closePath().fill(hair)
      .moveTo(-23, -24).quadraticCurveTo(-19, -38, -1, -37)
      .quadraticCurveTo(-13, -35, -23, -24).closePath().fill(hairLight)
      .moveTo(16, -29).lineTo(22, -31).stroke({ color: 0xecc778, width: 2.25, cap: 'round' })
      .circle(22, -9.3, 1.55).fill(0xecc778);
  } else {
    portrait.moveTo(-21, -18).quadraticCurveTo(-26, -27, -21, -34)
      .quadraticCurveTo(-22, -39, -13, -39).quadraticCurveTo(-7, -45, 0, -40)
      .quadraticCurveTo(14, -44, 20, -36).quadraticCurveTo(25, -31, 21, -19)
      .lineTo(17, -28).quadraticCurveTo(6, -28, -1, -34)
      .quadraticCurveTo(-10, -26, -17, -28).closePath().fill(hair)
      .moveTo(-19, -33).quadraticCurveTo(-13, -41, -4, -38)
      .quadraticCurveTo(-10, -34, -19, -33).closePath().fill(hairLight);
  }

  const leftEye = createEye(-9);
  const rightEye = createEye(9);
  view.addChild(body, arms, satchel, portrait, leftEye.open, leftEye.closed, rightEye.open, rightEye.closed);
  if (!female) {
    const glasses = new Graphics()
      .roundRect(-16.5, -19.8, 14, 9.3, 2).roundRect(2.5, -19.8, 14, 9.3, 2)
      .moveTo(-2.5, -16.3).lineTo(2.5, -16.3)
      .moveTo(-20.5, -17.9).lineTo(-16.5, -16.8).moveTo(16.5, -16.8).lineTo(20.5, -17.9)
      .stroke({ color: INK, width: 1.35 });
    view.addChild(glasses);
  }

  let currentExpression: Expression = 'open';
  return {
    view,
    setExpression(expression: Expression) {
      if (expression === currentExpression) return;
      currentExpression = expression;
      leftEye.open.visible = expression === 'open';
      leftEye.closed.visible = !leftEye.open.visible;
      rightEye.open.visible = expression !== 'blink';
      rightEye.closed.visible = !rightEye.open.visible;
    },
  };
}
