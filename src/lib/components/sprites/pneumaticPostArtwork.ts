import { FillGradient, Graphics } from 'pixi.js';

const RADIUS = 60;
const OPENING_DEPTH = 29;

export function createPneumaticPostArtwork() {
  const brass = new FillGradient({
    start: { x: 0, y: 0 },
    end: { x: 1, y: 0 },
    colorStops: [
      { offset: 0, color: 0x62412d },
      { offset: .18, color: 0xae793d },
      { offset: .35, color: 0xf3cb79 },
      { offset: .56, color: 0xc49953 },
      { offset: .85, color: 0x906031 },
      { offset: 1, color: 0x523627 },
    ],
  });

  function pipe(x: number, top: number, mouth: number) {
    const height = mouth - top;
    const cradle = new Graphics()
      .roundRect(-RADIUS - 3, 5, RADIUS * 2 + 11, height + 24, 21).fill({ color: 0x0b1214, alpha: .5 })
      .roundRect(-RADIUS, 0, RADIUS * 2, height + 2, 17).fill(brass).stroke({ color: 0x68472c, width: 2 })
      .roundRect(-RADIUS + 11, 6, RADIUS * 2 - 22, height - 3, 12).fill(0x46392e)
      .roundRect(-RADIUS + 16, 11, RADIUS * 2 - 32, height - 9, 9).fill(0x685239)
      .moveTo(-28, 17).lineTo(-28, height - 8).moveTo(28, 17).lineTo(28, height - 8)
      .stroke({ color: 0xd9ad62, width: 2, alpha: .35 })
      .ellipse(0, height, RADIUS, OPENING_DEPTH).fill(brass).stroke({ color: 0x694529, width: 1.5 })
      .ellipse(0, height - 1, RADIUS - 9, OPENING_DEPTH - 7).fill(0x262522)
      .roundRect(-RADIUS - 3, 2, RADIUS * 2 + 6, 15, 5).fill(brass).stroke({ color: 0x68472c, width: 1 })
      .roundRect(-RADIUS + 3, 4, RADIUS * 2 - 6, 3, 1).fill({ color: 0xffe6a7, alpha: .6 });
    cradle.position.set(x, top);

    const cover = new Graphics()
      .roundRect(-RADIUS + 5, 15, RADIUS * 2 - 10, height - 61, 13)
      .fill({ color: 0xc8f7ea, alpha: .13 }).stroke({ color: 0xdcf8ec, width: 1.5, alpha: .55 })
      .roundRect(-RADIUS + 12, 27, 8, height - 84, 4).fill({ color: 0xffffff, alpha: .29 })
      .roundRect(39, 29, 4, height - 90, 2).fill({ color: 0xb9e8dd, alpha: .23 })
      .moveTo(-RADIUS, height)
      .bezierCurveTo(-RADIUS, height + 36, RADIUS, height + 36, RADIUS, height)
      .lineTo(RADIUS - 9, height)
      .bezierCurveTo(RADIUS - 9, height + 26, -RADIUS + 9, height + 26, -RADIUS + 9, height)
      .closePath().fill(brass).stroke({ color: 0x8e613b, width: 1 })
      .moveTo(-40, height + 18).bezierCurveTo(-22, height + 28, 21, height + 28, 38, height + 18)
      .stroke({ color: 0xf8d486, width: 2, alpha: .85 });
    cover.position.set(x, top);
    return { cradle, cover };
  }

  return { pipe, destroy: () => brass.destroy() };
}
