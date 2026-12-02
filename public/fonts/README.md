# Bundled Fonts

Local font assets support the [approved visual reference](../../specs/publishing.md#approved-visual-reference). The browser and production build do not fetch font files from third-party services.

| Family | Source | License |
| --- | --- | --- |
| Poppins Semibold, Bold and Bold Italic | [Google Fonts source](https://github.com/google/fonts/tree/main/ofl/poppins) | [SIL Open Font License](Poppins-OFL.txt) |
| Inter, normal and italic | [Google Fonts source](https://github.com/google/fonts/tree/main/ofl/inter) | [SIL Open Font License](Inter-OFL.txt) |
| Fira Code | [Google Fonts source](https://github.com/google/fonts/tree/main/ofl/firacode) | [SIL Open Font License](FiraCode-OFL.txt) |

The unmodified static and variable TTF files and their license notices are committed together. Next.js serves these assets locally with font-display swap and system fallbacks.

Public closing headings use the real Bold and Bold Italic faces; their font variable is scoped to the public layout. Other screens retain their existing heading font. See [public styling](../../specs/publishing.md#mockup-fidelity-and-deterministic-aperture).
