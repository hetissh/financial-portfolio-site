# Third-party notices

## Working Papers design assets

The distributed Public Sans WOFF2 files are the Latin and extended Latin
subsets supplied in the design export. Their [SIL Open Font License](public/licenses/public-sans-OFL.txt)
accompanies the files. Geist Mono, used for data labels, is the Latin and
extended Latin subsets from the same export, also under the
[SIL Open Font License](public/licenses/geist-mono-OFL.txt). Instrument Serif (`public/fonts/`) is copied
from `@fontsource/instrument-serif` 5.3.0 under the
[SIL Open Font License](public/licenses/instrument-serif-OFL.txt). UnifrakturMaguntia, used for saved
monogram initials in the brand badge, is provided by the
`@fontsource/unifrakturmaguntia` dependency under the
[SIL Open Font License](public/licenses/unifrakturmaguntia-OFL.txt).

The supplied design includes one-bit illustrations in
`public/images/working-papers/`. They include the dithered
treatment of Raphael’s *The School of Athens* (1509–1511) behind the hero, the
render after Albrecht Dürer’s *Melencolia I* (1514) beside the credentials, and
the dithered treatment of Jacques-Louis David’s *The Death of Socrates* (1787)
behind the example model. The three original works are in the public domain. The School
of Athens sprite (`school-of-athens.png`, 10 frames of 720x384) is copied unchanged
from the design export; the photograph it was dithered from has not been recorded.
`school-of-athens-full.png` (10 frames of 960x544), the home background, was dithered with
`scripts/generate-hero-art.mjs` from a photograph of the fresco supplied by the site owner on
23 December 2026. The fresco is in the public domain; the photograph's source has not been
recorded. The earlier `school-of-athens.png` is kept but no longer shown.
The contact band's
armillary sphere sprite (`armillary.png`, 24 one-bit frames) is copied unchanged
from the same design export; its original source has not been recorded. The nine
one-bit cover scenes in `public/images/working-papers/scenes/` (180x112, two
colours) are also copied unchanged from the design export; their original source
has not been recorded either.

The wide versions in `public/images/working-papers/note-banners/` were drawn for this
site by `scripts/generate-note-banners.mjs`, after those scenes.

The MCP server uses the [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)
and [Marked](https://github.com/markedjs/marked) (both MIT licence).

Page scrolling uses [Lenis](https://github.com/darkroomengineering/lenis) (MIT licence).

The stage assets `seam.png`, `piazza-dissolve.png`, `polyhedron-turn.png` and the
`resolve/` masks are copied unchanged from the December 2026 design export; their
original source has not been recorded. `hourglass-flip.png` and the two
`admin-seam-*.png` tiles come from the same export and are used by the admin.

The admin sign-in pages show `sign-in-rider.png` (720x900, a one-bit dithered
painting of a rider on a rearing white horse with a raised spear, a bear on the
path below and a stormy sky). It is copied unchanged from the admin design
export ("Finance portfolio website - Admin.html", sign-in board). The painting
it was dithered from has not been identified or recorded, so its source and
licence are unconfirmed: confirm that the original is in the public domain (or
replace the image) before a production release.
