// Locates the default A⁽ⁿ⁾ mark, shared by the header badge, admin previews and the tab icon.
// The artwork is the supplied blackletter (UnifrakturMaguntia, OFL) render, navy with no badge.
// Shipping it as an image keeps it exact in browser tabs, where SVG icons cannot load web fonts.
export const logoMark = {
  // 80×72 transparent PNG: a 2× render of the 40×36 header size.
  src: '/images/brand/logo-mark.png',
  width: 40,
  height: 36,
  // 64 px square tab icon built from the same artwork; public/favicon.ico holds 16/32/48 px.
  icon: '/images/brand/logo-icon.png',
} as const;
