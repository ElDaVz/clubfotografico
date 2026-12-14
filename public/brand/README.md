# Club Logo and Sharing Artwork

See the [current visual identity](../../specs/publishing.md#club-identity-and-administrator-overview).

`club-logo.svg` is the complete SVG supplied by the club. `SiteBrand` uses it in public, account and administrator layouts at the original 804 × 356 aspect ratio, without redrawing or recoloring. Its transparency permits direct use on the graphite home opening and sidebar, and the white contact logo card. On light surfaces, retain the supplied gray/orange artwork.

`club-social.png` is the 1200 × 630 Open Graph/Twitter image: the same logo centered on graphite, with the club location and orange detail. It contains no competition results or private data. Home metadata resolves its URL against the configured `NEXTAUTH_URL`; preview crawlers need a publicly accessible origin. Browser/device icons use the circular orange emblem in `src/app/icon.png` and `src/app/apple-icon.png`.

The earlier JPG conversion `club-logo.webp` and presentation sheet `logo-versions.png` remain historical assets and are no longer displayed. Fonts are served locally; see [font assets](../fonts/README.md).
