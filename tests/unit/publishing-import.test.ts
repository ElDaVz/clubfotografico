import { expect, it } from "vitest";
import { parseMonthList } from "../../src/modules/publishing/import-list";
import { selectCover } from "../../src/modules/publishing/service";

const header =
  "archivo,titulo,titulo_provisional,autor,division,lugar,foto_del_mes";
const list = (...rows: string[]) => [header, ...rows].join("\n");
const month = (changes = {}) =>
  JSON.stringify({
    titulo: "Salón de octubre",
    temporada: 2026,
    jornada: 10,
    divisiones: {
      Master: { tema: "Luz", categoria: "color" },
      A: { categoria: "bn" },
    },
    ...changes,
  });
const winner = "1.jpg,Amanecer,,Ana Prueba,Master,1,sí";

it("reads titles, credits, places and the photo of the month", () => {
  const parsed = parseMonthList(
    `\uFEFF${list(winner, '2.JPG,"Lluvia, otra vez",sí,,A,,', "3.jpeg,Sombra,no,autor por identificar,A,5,no")}`,
    month(),
  );
  expect(parsed).toMatchObject({
    title: "Salón de octubre",
    year: 2026,
    month: 10,
    divisions: {
      Master: { theme: "Luz", category: "color" },
      A: { theme: "", category: "bw" },
    },
  });
  expect(parsed.photos).toEqual([
    {
      file: "1.jpg",
      title: "Amanecer",
      provisionalTitle: false,
      author: "Ana Prueba",
      division: "Master",
      place: 1,
      monthly: true,
    },
    {
      file: "2.JPG",
      title: "Lluvia, otra vez",
      provisionalTitle: true,
      author: null,
      division: "A",
      place: null,
      monthly: false,
    },
    {
      file: "3.jpeg",
      title: "Sombra",
      provisionalTitle: false,
      author: null,
      division: "A",
      place: 5,
      monthly: false,
    },
  ]);
});

it.each([
  ["other columns", "archivo,titulo\n1.jpg,Uno", /usa las columnas/],
  ["no photographs", header, /entre 1 y 300/],
  ["a missing column", list("1.jpg,Uno,,,Master,1"), /siete columnas/],
  ["another folder", list("../1.jpg,Uno,,,Master,1,sí"), /archivo JPEG/],
  ["another format", list("1.png,Uno,,,Master,1,sí"), /archivo JPEG/],
  ["a repeated file", list(winner, "1.JPG,Dos,,,A,,"), /está repetido/],
  ["no title", list("1.jpg,,,,Master,1,sí"), /escribe un título/],
  ["an unknown division", list("1.jpg,Uno,,,D,1,sí"), /Master, A, B o C/],
  [
    "a division without data",
    list("1.jpg,Uno,,,B,1,sí"),
    /falta la división B/,
  ],
  ["a fourth Master place", list(winner, "2.jpg,Dos,,,Master,4,"), /1 a 3/],
  ["a sixth place", list(winner, "2.jpg,Dos,,,A,6,"), /1 a 5/],
  ["a repeated place", list(winner, "2.jpg,Dos,,,Master,1,"), /repetido/],
  ["an unclear mark", list("1.jpg,Uno,quizá,,Master,1,sí"), /usa "sí"/],
  ["no monthly winner", list("1.jpg,Uno,,,Master,1,"), /exactamente una/],
  [
    "two monthly winners",
    list(winner, "2.jpg,Dos,,,A,1,sí"),
    /exactamente una/,
  ],
  ["an unplaced winner", list("1.jpg,Uno,,,Master,2,sí"), /primer lugar/],
])("rejects a list with %s", (_, csv, message) => {
  expect(() => parseMonthList(csv, month())).toThrow(message);
});

it.each([
  ["not JSON", "{", /no es un JSON/],
  ["month 12", month({ jornada: 12 }), /entre 1 y 11/],
  ["no title", month({ titulo: " " }), /título/],
  [
    "an unknown division",
    month({ divisiones: { D: { categoria: "color" } } }),
    /división D inválida/,
  ],
  [
    "an unknown category",
    month({ divisiones: { Master: { categoria: "sepia" } } }),
    /"color" o "bn"/,
  ],
])("rejects month data with %s", (_, json, message) => {
  expect(() => parseMonthList(list(winner), json)).toThrow(message);
});

it("does not treat unknown authors as one repeated person on the cover", () => {
  const photo = (id: string, memberId: string | null) => ({
    id,
    memberId,
    division: "A" as const,
  });
  expect(
    selectCover([
      photo("ana-1", "Ana"),
      photo("ana-2", "Ana"),
      photo("unknown-1", null),
      photo("unknown-2", null),
    ]),
  ).toEqual(["ana-1", "unknown-1", "unknown-2", "ana-2"]);
});
