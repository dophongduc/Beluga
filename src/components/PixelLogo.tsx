import React from 'react';

interface PixelLogoProps {
  size?: number;
  className?: string;
  withBadge?: boolean;
  label?: string;
}

/**
 * Handcrafted 20x20 pixel-art Beluga whale coin / enamel badge.
 * Beveled circular pixel rim with top-left shine, engraved inner ring,
 * deep ocean center (theme-adaptive in Light/Dark/Blue/Teal/Forest),
 * sparkling water spout, wave shimmer, and our crisp white Beluga whale.
 */
const COIN_ROWS: readonly string[] = [
  '......HHHHHHHH......', // 0 top shiny coin rim
  '....HHGGGGGGGGHH....', // 1
  '...HGGKKKKKKKKGGH...', // 2
  '..HGKKFFFFFFFFKKGH..', // 3
  '.HGKFFFFFFFFTFFFKGH.', // 4 spout tip
  '.HGKFFFFFFFTFTFFKGH.', // 5 spout splash
  'HGKFFFFFFFFFTFFFFKGH', // 6 spout stem
  'HGKFFFFFFFFWWWFFFKGR', // 7 bulbous beluga melon dome
  'HGKFFWFFWWWWWWWFFKGR', // 8 tail upper fluke + smooth back
  'HGKFFWWFWWWWWEWWFKGR', // 9 glossy dark eye
  'HGKFFFWWWWWWPWWWFKGR', // 10 blush + friendly beak
  'HGKFFWWWWWWSSSWWFKGR', // 11 soft ice belly shade
  'HGKFFWFFSSSSWWWWFKGR', // 12 lower tail + flipper root
  'RGKFFFFFFFFWWFFFFKGR', // 13 rounded paddle flipper
  '.RGKFFVVFFVVFFVFKGR.', // 14 wave shimmer
  '.RGKFFFFFFFFFFFFKGR.', // 15
  '..RGKKFFFFFFFFKKGR..', // 16
  '...RGGKKKKKKKKGGR...', // 17
  '....RRGGGGGGGGRR....', // 18
  '......RRRRRRRR......', // 19 bottom beveled coin rim
];

interface RunRect {
  x: number;
  y: number;
  w: number;
  ch: string;
}

const COIN_RECTS: RunRect[] = (() => {
  const rects: RunRect[] = [];
  for (let y = 0; y < COIN_ROWS.length; y++) {
    const row = COIN_ROWS[y];
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === '.') {
        x++;
        continue;
      }
      let w = 1;
      while (x + w < row.length && row[x + w] === ch) w++;
      rects.push({ x, y, w, ch });
      x += w;
    }
  }
  return rects;
})();

function getRectClass(ch: string): { className?: string; fill?: string; opacity?: number } {
  switch (ch) {
    case 'H':
      // Shiny top-left coin bevel highlight
      return { className: 'fill-[var(--md-primary-soft)]' };
    case 'R':
      // Bottom-right coin bevel shadow
      return { className: 'fill-[var(--md-primary-deep)] dark:fill-[var(--md-primary-container)]' };
    case 'G':
      // Raised inner coin ring band
      return { className: 'fill-[var(--md-primary-mid)]' };
    case 'K':
      // Engraved inner coin groove for crisp medallion depth
      return { className: 'fill-[var(--md-primary-deep)] dark:fill-[var(--md-on-primary)]' };
    case 'F':
      // Deep enamel ocean center — stays dark & high-contrast in BOTH light and dark themes
      return { className: 'fill-[var(--md-primary)] dark:fill-[var(--md-primary-container)]' };
    case 'V':
      return { fill: '#FFDAD4', opacity: 0.72 };
    case 'T':
      return { fill: '#FFF1EE' };
    case 'W':
      return { fill: '#FFFFFF' };
    case 'S':
      return { className: 'fill-[var(--md-primary-soft)]', opacity: 0.7 };
    case 'E':
      return { fill: '#1E1414' };
    case 'P':
      return { fill: '#FF8A7A' };
    default:
      return { fill: 'none' };
  }
}

export const PixelLogo: React.FC<PixelLogoProps> = ({
  size = 32,
  className = '',
  label = 'Beluga',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      shapeRendering="crispEdges"
      role="img"
      aria-label={label}
      className={`shrink-0 ${className}`}
    >
      {COIN_RECTS.map((rect, i) => {
        const { className: rectClass, fill, opacity } = getRectClass(rect.ch);
        return (
          <rect
            key={i}
            x={rect.x}
            y={rect.y}
            width={rect.w}
            height={1}
            className={rectClass}
            fill={fill}
            fillOpacity={opacity}
          />
        );
      })}
    </svg>
  );
};
