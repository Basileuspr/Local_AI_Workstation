const names = [
  'Blue Hour|Nebula|Ice Field|Beacon|Sonar|Cherry Soda',
  'Alloy|Iris|Relay|Kiln|Signal|Petal',
  'Fern|Wild Orchid|Lagoon|Honeycomb|Lichen|Briar',
  'Amethyst|Ultraviolet|Polar Night|Candlelight|Firefly|Mulberry',
  'Porcelain|Letterpress|Glacier|Sepia|Botanical|Rose Ink',
  'Marquee|Blacklight|Laser|Safety Glass|Phosphor|Magenta Wire',
];
const packs = [
  'button-variants labeled-input select-checkbox gradient-card loading-spinner',
  'flex-toolbar responsive-grid feature-card hover-lift progress-sweep',
  'pill-buttons icon-button type-hierarchy code-block bouncing-dots',
  'button-states toggle-switch labeled-input glass-card fade-in',
  'toggle-switch flex-toolbar pulse-status feature-card responsive-grid',
  'type-hierarchy button-variants code-block pill-buttons select-checkbox',
];
export const presets = names.flatMap((row, i) =>
  row.split('|').map((name, j) => {
    const k = (j + i) % 6,
      layout = ['studio', 'dashboard', 'chat'][k % 3],
      appearance = {
        theme: ['midnight', 'slate', 'forest', 'plum', 'paper', 'contrast'][i],
        accent: ['theme', 'violet', 'cyan', 'amber', 'green', 'rose'][j],
        font: ['segoe', 'arial', 'georgia', 'calibri', 'system', 'verdana'][k],
        codeFont: ['cascadia', 'consolas', 'courier'][(i + k) % 3],
        corners: ['soft', 'sharp', 'rounded', 'rounded', 'soft', 'sharp'][k],
        density: ['comfortable', 'compact', 'comfortable', 'compact', 'default', 'default'][k],
        buttons: ['solid', 'outline', 'soft', 'outline', 'solid', 'soft'][k],
        surface: ['elevated', 'outlined', 'flat', 'flat', 'elevated', 'outlined'][k],
        motion: i === 5 || k === 5 ? 'reduced' : 'default',
        contrast: i === 5 ? 110 : [100, 115, 105, 100, 110, 105][k],
      };
    let design = { appearance, layout, width: 'fluid', pieces: packs[k].split(' ') };
    return { name, design };
  }),
);
