# Bundled Fonts

See the [current visual identity](../../specs/publishing.md#club-identity-and-administrator-overview).

| Family                                 | Use                                | Source                                                                   | License                   |
| -------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------ | ------------------------- |
| Montserrat, variable normal and italic | Public headings                    | [Google Fonts](https://github.com/google/fonts/tree/main/ofl/montserrat) | [OFL](Montserrat-OFL.txt) |
| Open Sans, variable normal and italic  | Public body, controls and metadata | [Google Fonts](https://github.com/google/fonts/tree/main/ofl/opensans)   | [OFL](OpenSans-OFL.txt)   |
| Poppins, SemiBold and Bold             | Scoped reference headings          | [Google Fonts](https://github.com/google/fonts/tree/main/ofl/poppins)    | [OFL](Poppins-OFL.txt)    |
| Inter, variable normal and italic      | Scoped reference body and controls | [Google Fonts](https://github.com/google/fonts/tree/main/ofl/inter)      | [OFL](Inter-OFL.txt)      |
| Fira Code, variable                    | Scoped reference metadata          | [Google Fonts](https://github.com/google/fonts/tree/main/ofl/firacode)   | [OFL](FiraCode-OFL.txt)   |

The files are WOFF2 subsets of those sources: Latin letters, punctuation, arrows and symbols. Open Sans keeps its weights at normal width. To support another alphabet, rebuild them from the source with `pyftsubset --flavor=woff2`.

Next.js serves them locally with `font-display: swap` and system fallbacks. There are no runtime font requests to third-party services. Numbers in tables use tabular figures. The former metadata font variable aliases Open Sans.

Root layout declares `--font-display`, `--font-alt` and `--font-code`; only pages carrying the `.look` marker map them onto headings, body and metadata, so `/home` and `/ingresar` keep Montserrat and Open Sans. Only those two families are preloaded.
