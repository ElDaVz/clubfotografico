import { crc32 } from "node:zlib";

export type ZipEntry = {
  name: string;
  flags: number;
  method: number;
  bytes: Buffer;
};

export async function collect(chunks: AsyncIterable<Uint8Array>) {
  const collected: Uint8Array[] = [];
  for await (const chunk of chunks) collected.push(chunk);
  return Buffer.concat(collected);
}

/** Read a store-only classic ZIP produced by src/shared/zip.ts. */
export function readZip(archive: Buffer): Map<string, ZipEntry> {
  const end = archive.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error("ZIP sin fin de directorio central.");
  const count = archive.readUInt16LE(end + 10);
  const directorySize = archive.readUInt32LE(end + 12);
  const directoryOffset = archive.readUInt32LE(end + 16);
  if (directoryOffset + directorySize !== end)
    throw new Error("Tamaño del directorio central inválido.");
  if (
    archive.readUInt16LE(end + 4) !== 0 ||
    archive.readUInt16LE(end + 6) !== 0
  )
    throw new Error("ZIP multi-disco no admitido.");
  if (archive.readUInt16LE(end + 8) !== count)
    throw new Error("Recuento del directorio central inválido.");

  const entries = new Map<string, ZipEntry>();
  let offset = directoryOffset;
  for (let index = 0; index < count; index++) {
    if (archive.readUInt32LE(offset) !== 0x02014b50)
      throw new Error("Cabecera central inválida.");
    const flags = archive.readUInt16LE(offset + 8);
    const method = archive.readUInt16LE(offset + 10);
    const crc = archive.readUInt32LE(offset + 16);
    const compressed = archive.readUInt32LE(offset + 20);
    const size = archive.readUInt32LE(offset + 24);
    const nameLength = archive.readUInt16LE(offset + 28);
    const extraLength = archive.readUInt16LE(offset + 30);
    const commentLength = archive.readUInt16LE(offset + 32);
    const localOffset = archive.readUInt32LE(offset + 42);
    const name = archive.toString(
      "utf8",
      offset + 46,
      offset + 46 + nameLength,
    );
    if (entries.has(name)) throw new Error(`Entrada ZIP duplicada: ${name}`);
    if (archive.readUInt32LE(localOffset) !== 0x04034b50)
      throw new Error(`Cabecera local inválida: ${name}`);
    const localNameLength = archive.readUInt16LE(localOffset + 26);
    const localExtraLength = archive.readUInt16LE(localOffset + 28);
    const localName = archive.toString(
      "utf8",
      localOffset + 30,
      localOffset + 30 + localNameLength,
    );
    if (localName !== name) throw new Error(`Nombre local distinto: ${name}`);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    const bytes = archive.subarray(start, start + size);
    if (method !== 0 || compressed !== size)
      throw new Error(`Método ZIP no almacenado: ${name}`);
    if (bytes.length !== size) throw new Error(`Datos ZIP truncados: ${name}`);
    if (crc32(bytes) !== crc) throw new Error(`CRC inválido: ${name}`);
    entries.set(name, { name, flags, method, bytes });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  if (offset !== end) throw new Error("Directorio central incompleto.");
  return entries;
}
