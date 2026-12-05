import { randomBytes, randomUUID, createHash } from "node:crypto";
import { localStart } from "../src/modules/competitions/rules";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { database, closeDatabase, identityTransaction } from "../src/shared/db";
import {
  events,
  entries,
  judgeAssignments,
  mediaFiles,
} from "../src/shared/db/schema";
import { recordAudit } from "../src/shared/audit";
import {
  bootstrapAdmin,
  authenticate,
  issueInvitation,
  redeemInvitation,
} from "../src/modules/authentication/service";
import {
  createMember,
  changeMemberDivision,
} from "../src/modules/membership/service";
import {
  createEvent,
  announceEvent,
} from "../src/modules/competitions/service";
import {
  reserveSubmission,
  uploadSubmission,
  acceptSubmission,
  rejectSubmission,
} from "../src/modules/competitions/submissions";
import { decodePhoto, processMediaJob } from "../src/modules/media/processing";
import { putFile, deleteFiles } from "../src/modules/media/storage";
import {
  reserveBanner,
  uploadBanner,
  acceptBanner,
  rejectBanner,
} from "../src/modules/competitions/banners";
import {
  adminAction,
  manageJudge,
  prepareJudging,
  readJudging,
} from "../src/modules/judging/service";
import { confirmVote } from "../src/modules/judging/service";
import { tokenHash } from "../src/modules/authentication/credentials";
import {
  assertDemoEnvironment,
  DemoError,
  demoDirectory,
  demoProcessEnvironment,
  fixtureEventIds,
  verifyDemoOwnership,
  type DemoEnvironment,
} from "./demo-environment";

const divisions = ["Master", "A", "B", "C"] as const;
const day = 86_400_000;

export function demoSchedule(now = new Date()) {
  const local = localStart(now);
  const year = Number(local.slice(0, 4));
  return {
    year,
    startsAt: localStart(new Date(now.getTime() + 2 * 60 * 60 * 1000)),
  };
}
export async function demoImage(index: number) {
  const sizes = [
    [1200, 800],
    [800, 1200],
    [1000, 1000],
    [1600, 600],
  ];
  const [width, height] = sizes[index % sizes.length];
  const palettes = [
    ["#163752", "#e8b36a", "#3c787b"],
    ["#392b58", "#f1a684", "#77638e"],
    ["#173e37", "#d2b775", "#598a78"],
    ["#592f38", "#f4ca91", "#b47566"],
  ];
  const [sky, light, mountain] = palettes[index % palettes.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 1200 900" preserveAspectRatio="none">
    <defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset="1" stop-color="${light}"/></linearGradient></defs>
    <path fill="url(#s)" d="M0 0h1200v900H0z"/><circle cx="${250 + ((index * 63) % 600)}" cy="245" r="104" fill="${light}"/>
    <path fill="${mountain}" d="M0 710L260 320 500 650 820 240 1200 680V900H0z"/>
    <path fill="${sky}" opacity=".75" d="M0 800L380 560 710 780 1020 430 1200 620V900H0z"/>
    <path fill="none" stroke="${light}" stroke-width="9" opacity=".6" d="M0 830Q300 730 600 820T1200 800"/>
    <path fill="none" stroke="${light}" stroke-width="6" opacity=".35" d="M0 865Q300 765 600 855T1200 835"/>
  </svg>`;
  const image = sharp(Buffer.from(svg));
  if (index % 3 === 2) image.greyscale();
  return image.jpeg({ quality: 92 }).toBuffer();
}

async function connectDemo(environment: DemoEnvironment) {
  assertDemoEnvironment(environment);
  await verifyDemoOwnership(environment);
  Object.assign(process.env, demoProcessEnvironment(environment));
  // Environment variables do not replace an already-cached application pool.
  // Refuse it before any migration or fixture mutation can reach another DB.
  const identity = await database().execute<{ name: string; role: string }>(
    sql`SELECT current_database() AS name, current_user AS role`,
  );
  const destination = new URL(environment.databaseUrl);
  if (
    identity.rows[0].name !== destination.pathname.slice(1) ||
    identity.rows[0].role !== destination.username
  )
    throw new DemoError(
      "Refusing to seed a cached connection outside this sandbox.",
    );
}
// This entry point refuses arbitrary databases even if called outside the CLI.
export async function seedDemo(environment: DemoEnvironment) {
  await connectDemo(environment);
  const password = `Demo-${randomBytes(12).toString("hex")}`;
  const memberPassword = `Socio-${randomBytes(12).toString("hex")}`;
  try {
    await migrate(database(), { migrationsFolder: "./drizzle" });
    await bootstrapAdmin("demo.admin", password);
    const admin = (await authenticate("demo.admin", password, "demo-setup"))!;
    const people: {
      id: string;
      name: string;
      division: (typeof divisions)[number];
    }[] = [];
    for (const [i, name] of [
      "Aurora",
      "Bruno",
      "Celeste",
      "Darío",
      "Elena",
      "Fabio",
      "Greta",
      "Hugo",
    ].entries()) {
      const member = await createMember(admin, `Demo ${name}`);
      const division = divisions[Math.floor(i / 2)];
      if (division !== "C")
        await changeMemberDivision(admin, {
          id: member.id,
          previousDivision: "C",
          division,
          reason: "Asignación de escenario sintético",
        });
      people.push({ ...member, division });
    }
    const members = [];
    for (const [index, person] of people.entries()) {
      const username = index === 6 ? "demo.socio" : `demo.socio.${index + 1}`;
      const invitation = await issueInvitation(admin, person.id, "activation");
      await redeemInvitation(
        {
          token: new URL(invitation.link).hash.slice(1),
          purpose: "activation",
          username,
          password: memberPassword,
        },
        "demo-setup",
      );
      members.push({ name: person.name, username, division: person.division });
    }
    await createMember(admin, "Demo Iris");
    const judges = [];
    for (const firstName of ["Alba", "Benito", "Clara"]) {
      const judge = await manageJudge(admin, {
        action: "save",
        firstName,
        lastName: "Demo",
      });
      judges.push(judge!);
    }
    const images = await Promise.all(
      Array.from({ length: 8 }, (_, i) => demoImage(i)),
    );
    const samples = resolve(demoDirectory, "samples");
    await mkdir(samples, { recursive: true, mode: 0o700 });
    for (const [i, image] of images.entries())
      await writeFile(resolve(samples, `paisaje-${i + 1}.jpg`), image);
    await writeFile(
      resolve(samples, "jpeg-invalido.jpg"),
      "Synthetic invalid JPEG for upload validation.",
    );
    const schedule = demoSchedule();
    const year = schedule.year;
    const futureInput = schedule.startsAt;
    const info: NonNullable<DemoEnvironment["info"]> = {
      admin: "demo.admin",
      member: "demo.socio",
      members,
      password,
      memberPassword,
      year,
      events: [],
      judges: [],
    };
    async function addBanner(id: string, imageIndex: number) {
      const [before] = await database()
        .select()
        .from(events)
        .where(eq(events.id, id));
      const file = await reserveBanner(admin, {
        id,
        revision: before.revision,
      });
      const bytes = images[imageIndex % images.length];
      await uploadBanner(
        admin,
        id,
        file.fileId,
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(bytes);
            controller.close();
          },
        }),
        bytes.length,
      );
      while (
        await processMediaJob({
          accept: async (fileId, size) => {
            if (!(await acceptBanner(fileId, size)))
              await acceptSubmission(fileId, size);
          },
          reject: async (fileId, message) => {
            if (!(await rejectBanner(fileId, message)))
              await rejectSubmission(fileId, message);
          },
        })
      ) {
        /* Process the draft banner before announcement. */
      }
      const [after] = await database()
        .select()
        .from(events)
        .where(eq(events.id, id));
      if (!after.bannerId || after.pendingBannerId)
        throw new DemoError("Demo banner processing failed.");
      return after.revision;
    }
    async function upload(
      eventId: string,
      person: (typeof people)[number],
      slot: number,
      imageIndex: number,
    ) {
      const file = await reserveSubmission(admin, {
        eventId,
        memberId: person.id,
        slot,
        revision: 0,
        title: `Horizonte ${imageIndex + 1}`,
        technical: { camera: "Cámara sintética", lens: "35 mm" },
      });
      const original = images[imageIndex % images.length];
      const bytes =
        person.division === "A" || person.division === "C"
          ? await sharp(original).greyscale().jpeg().toBuffer()
          : original;
      await uploadSubmission(
        admin,
        file.fileId,
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(bytes);
            controller.close();
          },
        }),
        bytes.length,
      );
      while (
        await processMediaJob({
          accept: acceptSubmission,
          reject: rejectSubmission,
        })
      ) {
        /* Drain this sandbox's queue. */
      }
      const [entry] = await database()
        .select()
        .from(entries)
        .where(eq(entries.id, file.id));
      if (!entry.mediaId || entry.pendingId)
        throw new Error("Demo upload processing failed");
      return entry;
    }
    async function act(
      id: string,
      action: string,
      extra: Record<string, unknown> = {},
    ) {
      const view = await readJudging(id, { kind: "admin", claims: admin });
      return adminAction(admin, id, {
        action,
        revision: view.revision,
        ...extra,
      });
    }
    for (const stage of ["finished", "deliberation"] as const) {
      const month = stage === "finished" ? 1 : 2;
      const title =
        stage === "finished"
          ? "Demo · Salón finalizado"
          : "Demo · Foto del mes lista para deliberar";
      const event = await createEvent(admin, {
        kind: "league",
        seasonYear: year,
        jornada: month,
        title,
        startsAt: futureInput,
        divisions: divisions.map((division, i) => ({
          division,
          theme: "Luz y paisaje",
          category: i % 2 ? "bw" : "color",
        })),
      });
      await announceEvent(admin, {
        id: event.id,
        revision: await addBanner(event.id, month),
      });
      const sourceEntries = [];
      for (const [i, person] of people.entries()) {
        sourceEntries.push(await upload(event.id, person, 1, i + month));
        sourceEntries.push(await upload(event.id, person, 2, i + month + 1));
      }
      // Historical dates/attendance are fixture-only adjustments. Uploads,
      // decoding, actual rounds, decisions and ledger posting use real services.
      await database()
        .update(events)
        .set({
          startsAt: new Date(Date.now() - day),
          announcedAt: new Date(Date.now() - 2 * day),
        })
        .where(eq(events.id, event.id));
      await prepareJudging(admin, event.id);
      const panel = [];
      for (const judge of judges) {
        const { code } = await act(event.id, "assign", { judgeId: judge.id });
        const [assignment] = await database()
          .select()
          .from(judgeAssignments)
          .where(eq(judgeAssignments.codeHash, tokenHash(code!)));
        await database()
          .update(judgeAssignments)
          .set({ joinedAt: new Date() })
          .where(eq(judgeAssignments.id, assignment.id));
        panel.push({ id: assignment.id, version: assignment.version });
        if (stage === "deliberation") {
          info.deliberation ??= {
            eventId: event.id,
            judges: [],
            projectionPath: "",
          };
          info.deliberation.judges.push({
            name: `${judge.firstName} ${judge.lastName}`,
            code: code!,
          });
        }
      }
      await act(event.id, "start");
      for (const division of divisions) {
        await act(event.id, "division", { division });
        while (true) {
          const view = await readJudging(event.id, {
            kind: "admin",
            claims: admin,
          });
          if (view.admin!.completed.includes(division)) break;
          if (view.round?.state === "closed")
            await act(event.id, "next-round", { mode: "median" });
          else {
            const order = sourceEntries.filter((p) => p.division === division);
            const score = 5 - order.findIndex((p) => p.id === view.photo!.id);
            await Promise.all(
              panel.map((claims) =>
                confirmVote(claims, event.id, {
                  roundId: view.round!.id,
                  entryId: view.photo!.id,
                  score,
                  comment: "",
                }),
              ),
            );
            await act(event.id, "advance");
            await act(event.id, "advance");
          }
        }
      }
      await act(event.id, "monthly-start");
      if (stage === "finished") {
        const view = await readJudging(event.id, {
          kind: "admin",
          claims: admin,
        });
        await act(event.id, "monthly-select", {
          entryId: view.monthly!.candidates[0].id,
          confirm: true,
        });
        await act(event.id, "finish");
      } else {
        const projection = await act(event.id, "projection");
        info.deliberation!.projectionPath = `/proyeccion/${event.id}#${projection.projectionCode}`;
      }
      info.events.push({
        title,
        path: `/admin/eventos/${event.id}/juzgamiento`,
      });
    }
    const open = await createEvent(admin, {
      kind: "league",
      seasonYear: year,
      jornada: 3,
      title: "Demo · Convocatoria abierta",
      startsAt: futureInput,
      divisions: divisions.map((division) => ({
        division,
        theme: "Miradas de la ciudad",
        category: "color",
      })),
    });
    await announceEvent(admin, {
      id: open.id,
      revision: await addBanner(open.id, 3),
    });
    await prepareJudging(admin, open.id);
    for (const judge of judges) {
      const { code } = await act(open.id, "assign", { judgeId: judge.id });
      info.judges.push({
        name: `${judge.firstName} ${judge.lastName}`,
        code: code!,
      });
    }
    info.events.push(
      { title: "Demo · Subir fotografías", path: `/eventos/${open.id}` },
      {
        title: "Demo · Administrar convocatoria",
        path: `/admin/eventos/${open.id}`,
      },
      {
        title: "Demo · Juzgamiento",
        path: `/admin/eventos/${open.id}/juzgamiento`,
      },
    );
    return info;
  } finally {
    await closeDatabase();
  }
}

// Upgrade previously seeded sandboxes without resetting user experiments.
// Only missing banners on manifest-owned fixture events may be attached here.
// This deliberate fixture backfill never changes announcement/judging state.
export async function ensureDemoEventBanners(environment: DemoEnvironment) {
  await connectDemo(environment);
  try {
    const targets = await database()
      .select()
      .from(events)
      .where(
        and(
          inArray(events.id, fixtureEventIds(environment)),
          isNull(events.bannerId),
          isNull(events.pendingBannerId),
        ),
      );
    for (const [index, target] of targets.entries()) {
      const bytes = await demoImage(index);
      const decoded = await decodePhoto(bytes);
      const id = randomUUID();
      let recorded = false;
      try {
        await putFile(id, bytes, bytes.length);
        await putFile(id, decoded.preview, decoded.preview.length, true);
        await putFile(id, decoded.judging, decoded.judging.length, "judging");
        await identityTransaction(async (tx) => {
          const [current] = await tx
            .select()
            .from(events)
            .where(eq(events.id, target.id))
            .for("update");
          if (current.bannerId || current.pendingBannerId) return;
          await tx.insert(mediaFiles).values({
            id,
            state: "accepted",
            judgingReady: true,
            title: "Banner demo",
            technical: {},
            width: decoded.width,
            height: decoded.height,
            bytes: bytes.length,
            hash: createHash("sha256").update(bytes).digest("hex"),
            receivedAt: sql`clock_timestamp()`,
          });
          await tx
            .update(events)
            .set({ bannerId: id, revision: current.revision + 1 })
            .where(eq(events.id, target.id));
          await recordAudit(tx, null, "demo.banner_seeded", target.id, {
            fileId: id,
          });
          recorded = true;
        });
      } finally {
        if (!recorded) await deleteFiles(id);
      }
    }
    return targets.length;
  } finally {
    await closeDatabase();
  }
}
