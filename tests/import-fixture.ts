import sharp from "sharp";
import { checkMonthPhotos } from "../src/modules/publishing/import";
import { parseMonthList } from "../src/modules/publishing/import-list";

export const monthJson = JSON.stringify({
  titulo: "Salón de octubre",
  temporada: 2026,
  jornada: 10,
  divisiones: {
    Master: { tema: "Luz", categoria: "color" },
    A: { categoria: "bn" },
  },
});
export function monthCsv(rows: string[]) {
  return [
    "archivo,titulo,titulo_provisional,autor,division,lugar,foto_del_mes",
    ...rows,
  ].join("\n");
}
export const monthRows = [
  "1.jpg,Amanecer,,Ana Prueba,Master,1,sí",
  "2.jpg,Lluvia,,,A,1,",
  "3.jpg,Sombra,,Beto Prueba,A,,",
];

const colors: Record<string, string> = {
  "1.jpg": "#7a5240",
  "2.jpg": "#2f6b4f",
  "3.jpg": "#33507a",
  "4.jpg": "#8a6d3b",
  "5.jpg": "#5b3b8a",
};
/** Synthetic JPEGs; each name has its own color, so its hash is stable. */
export async function monthPhoto(file: string) {
  const vertical = file === "2.jpg";
  return sharp({
    create: {
      width: vertical ? 400 : 600,
      height: vertical ? 600 : 400,
      channels: 3,
      background: colors[file],
    },
  })
    .jpeg()
    .toBuffer();
}
export async function checkedMonth(rows = monthRows) {
  const month = parseMonthList(monthCsv(rows), monthJson);
  return { month, photos: await checkMonthPhotos(month, monthPhoto) };
}
