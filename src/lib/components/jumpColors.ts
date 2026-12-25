const jumpPalette = [
  '#82d2c2',
  '#e7b369',
  '#baa9ec',
  '#8fc9fa',
  '#ef9d9a',
  '#bddb89',
];

export function jumpColor(label = 'a'): string {
  let ordinal = 0;
  for (const letter of label) {
    ordinal = (ordinal * 26 + letter.charCodeAt(0) - 96) % 36000;
  }
  const hue = (ordinal * 137.508) % 360;
  return jumpPalette[ordinal - 1] ?? `hsl(${hue} 58% 72%)`;
}
