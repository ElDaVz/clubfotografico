# Club Fotográfico Quetzaltenango

A platform for Club Fotográfico Quetzaltenango, Guatemala, developed in Next.js & PostgreSQL. Start with the [architecture](architecture.md), [club rules and roadmap](specs/README.md), and [contributor guide](AGENTS.md).

## Current implementation

The [onboarding milestone](specs/onboarding.md) implements private accounts, administrator-managed membership, one-time activation/recovery invitations, CSV preview/import, and account screens. The [public UI](specs/publishing.md) adds `/home` and redirects `/` there, with the approved cream mockup palette, interim club logo, “Compartiendo lo que nuestros ojos ven.” typographic introduction, briefly opened archival Foto del Mes composition, and Ganadores del mes section. The account screens share its light styling. The home gallery preview links to `/galeria`; production gallery views and public winner sections show empty states until the first monthly publication; contact handling remains pending. Fonts and licenses are bundled locally. Monthly [event management](specs/competitions.md) supports private drafts, member announcements, four division themes, and audited rescheduling. Private photo submissions add four member slots, administrator assistance, original preservation, and background validation. [Division judging](specs/judging.md), [private Foto del mes deliberation](specs/awards.md) and [private league standings](specs/standings.md) are implemented, as is the [annual jornada](#fotos-del-año) with its own judging and publication. Season closing, public profiles, and hosting remain deferred.

## Local setup

Use Node 26 (`.nvmrc`), npm, Python 3.11+, and PostgreSQL 18. Docker Compose is provided, or supply a development `DATABASE_URL`.

```sh
cp .env.example .env
openssl rand -base64 32
```

Put the generated value in `.env` as `NEXTAUTH_SECRET`. Keep it private. Set `NEXTAUTH_URL` to the exact browser origin. Generate `POSTGRES_PASSWORD` with `openssl rand -hex 24` and repeat it in `DATABASE_URL`; Compose reads these values from `.env` and refuses to start without them. They initialize a new volume only, so changing them later does not alter an existing database.

```sh
docker compose up -d
npm install
npm run db:migrate
npm run admin:bootstrap
npm run dev
```

The committed `package-lock.json` supports reproducible installation with `npm ci`. Update it deliberately when changing dependencies. Administrative bootstrap reads passwords invisibly from the terminal. To recover an existing administrator, use `npm run admin:bootstrap -- --recover` from the trusted operator environment.

## Administrator overview

After signing in at `/ingresar`, choose Resumen general in Mi cuenta or open `/admin`. The overview shows real member/event totals, active members awaiting account activation, draft competitions, the next announced event, and recent administrative actions. Private audit metadata is never displayed. Socios combines name/username search with division, membership, and activation filters; Eventos combines year and status filters. These controls do not alter records.

The sidebar links to working administrator sections, including Tabla de liga at `/admin/tablas`. Event detail opens division judging, private Foto del mes selection and results publication. See the [private league workflow](#private-league-standings) and [monthly selection](#foto-del-mes).

## Member workflow

Sign in at `/ingresar`, then open `/admin/socios`. Register new members in C, or upload an approved UTF-8 CSV using the [template](templates/socios.csv). Export Numbers/Excel to CSV first. Preview the import and explicitly confirm it; duplicates or capacity violations reject the entire import.

Create an activation invitation and share its link privately through WhatsApp. The member opens `/activar`, chooses a username/password, and signs in to `/mi-cuenta` to view their division. Recovery links use `/recuperar`; verify identity through the established WhatsApp conversation or in person before issuing one. New invitations replace old ones. Deactivation preserves history and invalidates access.

Under `/admin/administradores`, invite other administrators with a private link to `/activar/administrador`, and disable, restore or recover their individual accounts under [IDN-08](specs/identity.md). The terminal bootstrap creates only the first one.

## Monthly event workflow

Apply the new migration with `npm run db:migrate`. Sign in as an administrator and use Administrar competencias from Mi cuenta, or open `/admin/eventos`. Choose Crear evento to open the rounded creation modal and prepare a January–November draft; the date defaults to the last Tuesday and all times use Guatemala time. Closing/reopening the modal retains unsaved input during the same page visit. Initial creation never requires a schedule-change reason, even for an alternative date. Configure each division independently and save before announcing. Announcement locks the month, themes, and photographic categories.

On a saved draft, changing its date/time requires a private reason; theme/category-only edits do not. Eliminar borrador on the draft detail page requires explicit confirmation, preserves audit history, and frees that nominal month/year. Announced and closed events cannot be deleted.

Members see announced competitions at `/eventos`. To change an announced schedule, provide a reason before the existing deadline; the replacement must be in the future. Members see a schedule-change notice, while reasons stay in the administrator audit record. Closed events cannot be reopened. Private submissions are available as described below; judging, cancellation, and public result publication remain deferred.

## Validation

```sh
python3 scripts/check_docs.py
python3 -m unittest discover -s scripts/tests -v
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
```

To check only the public page and anonymous account screens, stop the development server, build the application, install Chromium, and run the database-independent public suite:

```sh
npm run build
npx playwright install chromium
npx playwright test tests/e2e/public-site.spec.ts
```

This suite saves desktop and phone home-page screenshots under the ignored `test-results/` directory.

For integration/browser tests, create a separate empty database whose name ends in `_test`. The test harness truncates its tables. It refuses to run without an explicit `TEST_DATABASE_URL` ending in `_test`; never point it at real data.

```sh
docker compose exec postgres sh -c 'createdb -U "$POSTGRES_USER" clubfotografico_test'
TEST_DATABASE_URL=postgresql://club:YOUR_PASSWORD@localhost:5432/clubfotografico_test npm run test:integration
TEST_DATABASE_URL=postgresql://club:YOUR_PASSWORD@localhost:5432/clubfotografico_test npm run test:e2e
```

The browser suite starts the production build on port 3000; stop the development server first. PostgreSQL tests apply the actual Drizzle SQL migrations and exercise concurrent operations. CI requires all checks through the `Required checks` job; that job must be configured as required in GitHub branch protection separately.

## Configuration and verification limits

Set `TRUST_PROXY=true` only behind a trusted reverse proxy that overwrites `X-Forwarded-For`. Otherwise source throttling deliberately uses one shared bucket. Deploy behind HTTPS, use a private database, and exclude request bodies, cookies, and credentials from infrastructure logs. No deployment or branch protection has been configured by these files.

Validation uses the production build, lint, TypeScript, formatting, documentation checks, unit tests, PostgreSQL/storage integration tests and Chromium workflows. Database and browser suites used a temporary database that was removed afterward. Administrator, public, and private submission desktop/phone screenshots were reviewed; the browser suite also covers existing member and event workflows. The resolved lockfile contains registry URLs and integrity hashes, and npm recognizes the pinned esbuild script approval. Refer to the [delivery contract](specs/delivery.md) before merging or deploying; local checks alone do not establish remote branch protection or production readiness.

## Private photo uploads (EVT-19–22, MED-08–11)

The [media specification](specs/media.md) defines private originals and previews; guided division judging is described below; public publication is a separate milestone. JPEG limits are 35 MB and 100 megapixels. Uploads open on announcement and close at the configured Guatemala start time. Members manage four slots under `/eventos/[id]`; administrators inspect and upload for active roster members under `/admin/eventos/[id]`.

Add the `S3_*` keys from `.env.example` to your existing `.env`, preserving your database and authentication settings. Generate your own access key with `openssl rand -hex 16` and secret key with `openssl rand -hex 32`; paste their outputs into `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`. Do not share or commit them. For local storage, use `S3_ENDPOINT=http://127.0.0.1:8333`, `S3_REGION=us-east-1`, and `S3_BUCKET=club-private`.

```sh
docker compose --env-file .env -f compose.storage.yml up -d
npm run db:migrate
npm run media:check
npm run media:worker
```

Run `npm run dev` in another terminal. The worker must remain running to validate photos and clean up files. It uses a PostgreSQL lock to permit only one image-processing job across worker processes, recovers interrupted jobs, and retries storage failures. Keep worker and application clocks synchronized; trusted completion is captured with the database clock after storage acknowledges the complete transfer. Abandoned transfers expire after 30–35 minutes. Cleanup waits three minutes to allow in-flight transfers to terminate. Original and preview access is private and bypasses public image caches. Replacement failures retain the previous accepted photo.

The separate storage Compose file preserves the existing PostgreSQL configuration and exposes only S3 on loopback. Its named volume persists photos; do not remove it to troubleshoot an application error. This development configuration pins the Linux amd64 SeaweedFS image. Production R2 credentials, hosting, backups/restores, monitoring, still require configuration and approval.

Storage integration/browser tests require a separate bucket whose name ends in `-test`, in addition to an isolated `TEST_DATABASE_URL` ending in `_test`. Never point tests at member storage. CI starts a private test-only SeaweedFS instance and uses synthetic credentials. Tests delete only the objects they create; all PostgreSQL resets are restricted to test databases.

## Manual divisions and event titles

Under `/admin/socios`, expand a member and use Cambiar división with a reason. Active capacities remain enforced; existing event-entry snapshots and points are preserved under [MEM-08](specs/membership.md). Custom event titles are required for new drafts. Administrators can rename announced or closed events without reopening their deadline under [EVT-23 and EVT-24](specs/competitions.md#event-titles). Apply `npm run db:migrate` to add the nullable legacy-compatible title column; older unnamed events display Evento sin título until renamed.

Photo management now opens from Ver mis fotografías (Administrar fotografías for a selected member) into a four-slot modal carousel. Desktop places the full photo beside its fields; phones use internal scrolling. Original downloads, metadata, safe replacements and confirmed withdrawals remain available under [EVT-25](specs/competitions.md#compact-photo-management).

## Guided judging (JDG-16–21, MED-12, PUB-33–34)

Apply `npm run db:migrate`, then keep `npm run media:worker` running. The worker prepares private, full-resolution sRGB judging JPEGs for existing accepted originals as well as new uploads; originals are preserved. Judging stays unavailable until pending submissions and image preparation finish. This adds storage for a full-resolution derivative per photo.

1. Register invited judges under `/admin/jueces`.
2. Open an announced event and choose **Abrir modo evento**. Prepare its panel, assign exactly three judges and privately share each generated code. Codes display once; regeneration revokes that judge's previous sessions. Catalog name edits apply to future assignments. You can correct the panel until the first division starts; after that it is fixed.
3. Judges choose **Soy juez** on `/ingresar`, entering first name, last name and their individual event code. Each opens `/juez/[assignmentId]` with a separate HttpOnly session; multiple judges can use different tabs of the same browser. Their name appears on the screen and vote review. All three must enter before the administrator starts, after the submission cutoff. Legacy `/juez` pages require fresh login.
4. Click **Abrir proyección** to open the anonymous display on a separate screen. Access is generated internally. Clicking again focuses its open window; allow popups for the site if the browser blocks it.
5. Start a division. Judges confirm an integer 1–5 score and optional comment together; both are definitive. **Avanzar** first reveals the photograph’s round total on projection, keeping individual scores off that screen and its API response; a second activation shows the next photograph. Right arrow and Enter work outside inputs, buttons and dialogs.
6. Use **En vivo**, **Puestos**, **Rondas** and **Comentarios** to control judging and inspect private records. Closed rounds appear automatically in the control-free projection; use the administrator controls to select each twelve-photo result page. Review each closed round and explicitly start the next elimination, finalist or tie stage. Finish all four divisions before finalizing judging and revoking judge/projection access.

Photos remain anonymous during judging and preserve their complete compositions. Judge screens use native browser pinch zoom where supported; only administrator screens retain explicit zoom controls. One-entry divisions require confirmation of automatic first place; empty divisions finish without an award. Results and administrator comments stay private. Author access to anonymous comments awaits real results publication. Foto del mes, annual awards, judge replacement and correction of confirmed votes are separate milestones. See the [judging specification](specs/judging.md) and [interface review](docs/design/judging/README.md).

### Judging workspace update

To review projection without preparing a competition, open `/dev/proyeccion` with `npm run dev` or `npm run demo` running. A local-only control bar switches between waiting, voting, revealed round total, one/four/twelve-photo results and disconnection. It reuses the live presentation with public sample photographs and synthetic scores, without writing events or votes; production returns 404. See the [projection review guide](docs/design/judging/README.md).

Apply `npm run db:migrate` for migration `0006_judging_workspace`. It adds projection pagination and backfills submitted titles/stable codes in administrative snapshots without changing votes or presentation order. Titles and codes remain private to administrators. Judge screens show a confirmed-score check and waiting state; projection shows anonymous images, the total out of 15 after reveal, photo-based progress and closed-round results. No sounds, reactions, public publication or champion judging are introduced. See [JDG-25 through JDG-27](specs/judging.md).

## Local demo

With local PostgreSQL and storage running, the only everyday demo command is:

```sh
npm run demo
```

This is the same application at `http://localhost:3000`, served from an optimized build in `.next-demo/` with its photo worker. It has no Fast Refresh or runtime compilation: editing code will not reload visitors' pages. The initial setup and build take time; the launcher prints credentials and links before the server becomes ready. Use `npm run dev` for live code editing instead. Both modes use port 3000; startup refuses a busy port before changing any demo data.

**All demo data is disposable.** Each run prepares eight active sample members (two per division), one additional unactivated member, three judges, three league jornadas in the current Guatemala season: jornada 1 finished with results and Foto del mes; jornada 2 active with all four division winners and Foto del mes ready for deliberation, without a chosen winner or posted points; and jornada 3 announced with no submissions. The previous season has its eleven jornadas finished and its annual jornada judged but unpublished, ready for **Publicar resultados anuales**. Every sample member has an individual username printed in the terminal; sample members share their printed member password, while the administrator has a separate password. The terminal labels separate judge codes for the open salon and the Foto del mes salon, and prints the latter’s projection link. Use `/ingresar` → **Soy juez** with the printed name, surname and code. You can create additional people, upload, judge and finish through the normal application flows. The open salon closes two hours after preparation in Guatemala time. When uploads finish, reschedule it to one minute ahead before its existing deadline; no late-entry or judging bypass is added. A season has eleven jornadas independent of calendar months: December and next-year celebration dates are valid without changing a jornada’s season.

Ctrl+C stops only the demo's server/worker and then removes its owned database, login role and bucket, including people, uploads, votes and results added during the demonstration. The next run restores the baseline with new credentials. A startup also recovers an old demo left by a crash or an earlier launcher. Ownership checks refuse unrelated resources or unverifiable leftovers. The server and worker share the foreground terminal group so Ctrl+C reaches both directly; the supervisor also requests shutdown and escalates after five seconds if needed. Repeated Ctrl+C remains handled while resource cleanup finishes; if it takes longer than ten seconds, another Ctrl+C forces the exit and the next run removes the leftovers. Wait for the cleanup message before closing the terminal. `.env`, normal development data, Compose, and supplied club photographs are preserved.

For a VS Code tunnel, forward port 3000 and use its exact HTTPS origin for that run:

```sh
NEXTAUTH_URL=https://your-address.devtunnels.ms npm run demo
```

This sets authentication, invitation links and mutation/upload origin checks consistently; it never publishes PostgreSQL or storage. Use the tunnel address for the whole session, including administration. Changing the address requires restarting, which resets demo data. Without an override, the existing `NEXTAUTH_URL` in `.env` is used, or localhost if unset. Keep the computer, Docker, VS Code tunnel and launcher running. A stable build eliminates development reloads; network latency and bandwidth still require measurement with the actual devices.

Both `npm run dev` and the stable demo show the thirteen supplied club photographs in `/galeria` (seven on the home cover), with simulated titles/settings and pending credits. Filters, the photo viewer, presentation mode, sample winners and the local-only email/telephone form use the same components. Public mocks remain independent of private salon submissions: finishing judging does not publish results. The stable demo explicitly enables these fixtures using a server-only setting; ordinary production builds retain empty public results and no sample contact form. JPEG upload samples are in `.demo/samples/`.

The launcher requires local provisioning permissions to create its restricted PostgreSQL role/database and marked bucket. Keep `.demo/` private and ignored: it holds connection settings and demo credentials. The existing `demo:info`, `demo:setup`, `demo:images` and confirmed `demo:reset` maintenance commands remain available for diagnostics and compatibility; none is needed for everyday demonstrations, and a running demo blocks maintenance mutations. Normal production never provisions demonstration resources. Automated verification keeps its independent test database/bucket, build and port 3100. See [delivery safety](specs/delivery.md).

## League seasons and jornadas

Apply `npm run db:migrate` before using this delivery with existing development data. Migration `0010_league_jornadas` preserves event IDs, existing dates, photos, judging, awards and ledger values. Historical official year/month pairs become season/jornada pairs with the same values; historical non-official events remain independent. Database column names and old service inputs remain compatibility aliases, not a second calendar.

At `/admin/eventos`, select the season and prepare any of its eleven jornadas. A saved draft reserves its slot; selecting it again continues the same encounter. There is no official-event replacement action. Delete an unannounced draft to release its slot. Configure the date and Guatemala time independently, including December or the following year. Rescheduling preserves the jornada and season and retains the existing cutoff/reason rules. Additional encounters use **Crear encuentro independiente** and never contribute league points or annual qualification. Table filters and CSV use season/jornada; old `year`/`month` table links remain valid. Classification opens in Master with division tabs; choose General explicitly to combine divisions. Jornada/category changes apply automatically, and valid season edits apply after 400 ms or Enter. The table keeps all point and tiebreak columns visible, with fixed position/member columns and horizontal scrolling on small screens. General includes each member’s historical divisions within the filtered results. The annual jornada is prepared from the same screen once the eleven jornadas are finalized; see [Fotos del año](#fotos-del-año).

## Isolated verification

Run `npx playwright test --list` to check that every browser test loads, even before starting database/storage services. Test discovery is not a substitute for the full verification below.

With PostgreSQL and storage running, use `node --env-file=.env scripts/verify-isolated.mjs`. It creates a temporary test database and bucket, applies migrations, runs unit/integration tests, builds into `.next-verification`, and runs all browser workflows on port 3100. Cleanup removes only resources created by that invocation. Your database role must permit creating databases and storage credentials must permit creating a test bucket. Your development server remains on port 3000. See the [delivery requirements](specs/delivery.md).

The worker now checks PostgreSQL and authenticated storage even when its queue is empty. Start the separate storage Compose service before running it. Reload judging after recovering an unavailable storage service: image retries are bounded, and successful worker startup alone does not reconstruct missing files. Announced event information appears in `/agenda`; photographs/results remain private until their separate publication feature is implemented.

A nominal month may contain several competitions; creating another requires reviewing which event remains official. Only the official selection contributes league points and eligibility for future official awards. Administrators can change that selection before either event starts judging. Event descriptions, locations and optional JPEG banners are edited in drafts and become public when announced.

## Private league standings

Apply `npm run db:migrate` for `0008_league_points`. Administration can use `/admin/tablas` to filter one nominal year by month, division and B&W/color, inspect each participant’s photos/movements and export the filtered ranking or ledger CSV. Finishing all four divisions of an official event records participation and place points atomically. Existing finalized events are not imported by migration: choose **Revisar historial**, review the complete event, then confirm incorporation.

Manual adjustments require a photo, reason, reviewed balance and explicit confirmation; compensation appends an opposite record instead of editing history. A photo cannot have a negative balance. Division changes and deactivation preserve historical standings. Monthly bonuses are recorded for the confirmed Foto del mes winner; unresolved legacy/incomplete events remain marked pending. These tables, detailed reasons and CSV exports are administrator-only; public `/tablas` and publication remain pending. See [PTS-08 through PTS-14](specs/standings.md).

## Foto del mes

Apply `npm run db:migrate` through `0011_monthly_partial_fields`. In an official event's judging workspace, **Foto del mes** appears alongside Master, A, B and C. It unlocks after all four divisions finish, using the one to four winners of participating divisions. Empty divisions do not block it; a single candidate requires explicit confirmation. An event without participating photos finishes without Foto del mes. Keep the same three judges signed in: they discuss the candidates instead of scoring another round.

Use **Anterior candidata**, **Siguiente candidata** or a candidate thumbnail label to browse; **Inspeccionar fotografía** presents the full composition and **Ver candidatas** restores the candidate overview (navigation arrows appear only with multiple candidates). Administration synchronizes the projection; judge phones can browse privately without changing it. Nothing rotates automatically, and reduced motion disables transitions. Titles/codes stay administrator-only; originals and authors remain private.

After the judges agree, choose **Elegir como Foto del mes**, review the pictured candidate and explicitly confirm. The decision is definitive in this delivery. **Finalizar juzgamiento** then records participation, placement and the winner's five-point bonus atomically, before revoking judge/projection access. A failed posting leaves finalization retryable without duplicate points. Selection never publishes results.

Previously finished events are not reopened by this migration. If a division has no winner, monthly selection stays unavailable and division finalization still works; incomplete-field award policy remains unresolved. Master Shot and the two Foto del año categories are judged in the [annual jornada](#fotos-del-año). See [award rules](specs/awards.md).

## Private member league

Active members can open **Liga** or **Consultar mi liga** at `/tablas` to see their filtered position, points and own photos. Expanding a photo shows league-point composition and anonymous judge comments by round, available after finalization and point posting. The same filters apply to the personal summary and classification. Administrator adjustments and exports remain at `/admin/tablas`. This is private consultation, not public results publication. See [standings access and privacy](specs/standings.md#active-member-league-consultation).

## Publicar resultados mensuales

Aplica las migraciones con `npm run db:migrate` antes de iniciar esta versión. En administración, abre una jornada finalizada y **Revisar publicación de resultados**. Comprueba créditos, Foto del mes, podios e imágenes, y pulsa **Publicar resultados**. Inicio y galería mostrarán esa publicación; la siguiente la reemplaza. El cierre del evento no publica automáticamente.

Para revisar: abre `/home` y `/galeria` en una ventana privada, entra al podio de una división y comprueba fotografías, autores y puestos. Una publicación reemplazada deja de servir sus imágenes públicas, pero conserva el historial privado. Si la revisión cambió o falta una imagen, corrige la causa y vuelve a revisar: la publicación anterior permanece.

Junto a **Publicar resultados**, **Descargar fotografías (ZIP)** entrega toda la galería aceptada una sola vez: los puestos 1.º a 5.º de cada división con su archivo original mientras se conserve y el resto en 2048 px, con `LEEME.txt`. Funciona antes o después de publicar; si la jornada ya tiene publicación, usa su snapshot inmutable. Solo administración puede descargarlo. Si el paquete superara 4 GB, la descarga se rechaza con un mensaje claro. Consulta las [reglas de exportación](specs/publishing.md#administrator-gallery-export) y las [reglas de publicación](specs/publishing.md#monthly-results-publication).

Verificación focalizada (solo en una base `_test` y un bucket `-test`): `npm run test:integration -- tests/integration/publishing.test.ts tests/integration/publishing-archive.test.ts` y `npm run test:e2e -- tests/e2e/publishing.spec.ts`. El navegador requiere un build actualizado y sus variables aisladas; sigue el [procedimiento de entrega](specs/delivery.md). Las pruebas existentes de sitio/galería cubren el estado anterior a la primera publicación.

## Fotos del año

Abre `/fotos-del-ano` desde la navegación pública. Color y Blanco y negro muestran una línea de tiempo por temporada; Master Shot tiene una presentación oscura y un estado vacío propio. El selector mantiene la categoría en la URL y funciona sin JavaScript. Consulta las [reglas del archivo anual](specs/awards.md#public-annual-archive-presentation).

En `npm run dev` y `npm run demo`, la colección está identificada como demostración. El enlace **Mostrar Master Shot con fotografías de ejemplo** permite revisar la presentación poblada; otra pulsación vuelve al estado vacío. Producción no muestra esas fotografías ni habilita ejemplos por parámetros de URL. Para revisión manual, cambia categoría, abre y cierra una fotografía, navega atrás/adelante y repite en móvil.

Para publicar una temporada, aplica `npm run db:migrate` (migraciones `0013` y `0014`). Con las once jornadas finalizadas, prepara la **Jornada anual** en `/admin/eventos`, anúnciala y juzga Master Shot, Color y Blanco y negro. Al finalizar, abre **Publicar resultados anuales** en el detalle, revisa las ganadoras y confirma. Se agregan a `/fotos-del-ano` y solo sustituyen la misma temporada y categoría del archivo. La publicación es definitiva en esta versión: no hay despublicación ni corrección desde la interfaz.

Para cerrar la temporada, aplica la migración `0015` con `npm run db:migrate` y abre **Cierre de temporada** en `/admin/eventos` cuando la jornada anual esté finalizada. Resuelve los empates, ajusta las divisiones si hace falta y confirma los ascensos y descensos. El cierre es definitivo; consulta las [reglas](specs/membership.md).

Pruebas focalizadas, para ejecutar con la configuración aislada descrita en [verificación](#isolated-verification): `npm run test:e2e -- tests/e2e/annual-gallery.spec.ts` comprueba los estados de producción y `npm run test:preview -- tests/preview/annual-gallery.spec.ts` comprueba los ejemplos y la exhibición. `tests/integration/annual.test.ts` y `tests/e2e/annual-publishing.spec.ts` cubren el juzgamiento anual y su publicación. El build de producción debe estar actualizado; las pruebas de preview requieren una base `_test` explícita. La validación visual y automatizada de esta entrega queda a cargo del usuario, según lo acordado.

## Visor de fotografías

Pulsa una fotografía del preview de `/home`, de `/galeria`, de Foto del mes o del archivo anual para inspeccionarla. El visor usa la selección de esa vista. Puedes ampliar/restablecer con el botón o doble toque/clic; arrastrar una imagen ampliada mueve su encuadre. A tamaño normal, deslizar horizontalmente cambia de foto y deslizar hacia abajo cierra. En móvil, **Mostrar detalles** despliega la ficha. Escape y Cerrar devuelven el foco al punto de entrada.

Las fotos aceptadas en cargas y los banners también pueden inspeccionarse; en las tablas, abre el desglose de una foto y usa **Ver fotografía**. El visor privado conserva los permisos y no muestra campos que esa vista no proporciona. Cerrar una inspección dentro de un formulario conserva el formulario abierto. Juzgamiento/proyección mantienen su experiencia propia. Consulta las [reglas del visor](specs/publishing.md#local-gallery-review).

La verificación focalizada usa `tests/preview/photo-viewer.spec.ts` junto con los recorridos afectados de filtros/presentación y las inspecciones privadas de `tests/e2e/submissions.spec.ts` y `tests/e2e/member-standings.spec.ts`. Ejecuta únicamente con la [configuración aislada](#isolated-verification); no reutilices la base de desarrollo para preparar pruebas. Las pruebas de navegador y la revisión visual quedan a cargo del usuario según lo acordado.

### Club identity and overview review

The [current identity](specs/publishing.md#club-identity-and-administrator-overview) applies local Montserrat/Open Sans, orange/graphite/silver and the supplied club logo across the application. The structural redesign in this delivery is limited to `/admin` and administrator navigation. Use `npm run dev` and review `/admin` on phone and desktop, including empty/pending/active/finished events. Review `/home`, `/ingresar`, `/mi-cuenta`, `/galeria` and `/fotos-del-ano` for inherited typography/logo/palette changes. Existing demo builds need a restart to rebuild; demo shutdown removes its temporary data.

Use `npm test -- tests/unit/admin-presentation.test.ts` for overview priority/stage checks. Browser coverage is `tests/e2e/admin-dashboard.spec.ts` and `tests/preview/identity.spec.ts`; the affected public color assertions are in `tests/preview/gallery.spec.ts`. The focused integration case `keeps publication history` in `tests/integration/publishing.test.ts` checks authorization and current versus replaced snapshots. Run database/browser checks only using the isolated verification setup above, never against development data. A visual change does not require repeating the entire event lifecycle suite during each review.


The [photographic home composition](specs/publishing.md#photographic-home-composition) opens with Foto del mes, places four division podium fans beside Sobre nosotros, and moves the unchanged activity carousel below the gallery before the separate contact closing. Review `/home` at 375, 834 and 1280px; check podium keyboard/touch access and return focus, full photo composition, mobile navigation and reduced motion. Relevant browser files are `hero.spec.ts`, `featured-photograph.spec.ts`, `home-podium.spec.ts`, `home-activities.spec.ts`, `identity.spec.ts` and the contact/podium scenarios in `gallery.spec.ts`. Sharing metadata points to `/brand/club-social.png`; actual previews require a publicly reachable configured origin and may be cached by the sharing service.


### Overview fidelity and public consistency checks

The [overview summary](specs/publishing.md#overview-metrics-and-activity-filters) follows the supplied panel mock with real ratios and URL activity filters. Review `/admin` and each activity category on phone and desktop. The bars explain their numerator/denominator; preparing or active judging does not count as finalized. Public `/home` and `/galeria` now share the light navigation and the same gallery title typography.

Focused unit coverage: `npm test -- tests/unit/overview-metrics.test.ts tests/unit/admin-presentation.test.ts`. Protected audit/filter integration coverage is `tests/integration/admin-activity.test.ts`; browser review is `tests/preview/admin-overview.spec.ts` and `tests/preview/public-consistency.spec.ts`. Use an isolated test database as described above; these tests reset fixtures and must never use development data. The browser checks cover 375, 834, 1280 and 1920px without repeating the full contest lifecycle suite.
