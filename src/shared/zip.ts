import { crc32 } from "node:zlib";

// Classic ZIP limits. The gallery archive rejects larger packages rather than
// emitting a ZIP64 file with a different, more complex central directory.
const MAX_ARCHIVE_BYTES = 0xff_ff_ff_ff;
const MAX_ENTRY_BYTES = 0xff_ff_ff_ff;
const MAX_ENTRIES = 0xffff;

export class ZipLimitError extends Error {}

export type ZipSource = {
  name: string;
  bytes: number;
  open: () => AsyncIterable<Uint8Array>;
};

type ZipEntry = {
  name: Buffer;
  flags: number;
  bytes: number;
  offset: number;
  open: () => AsyncIterable<Uint8Array>;
};

export type ZipPlan = {
  entries: ZipEntry[];
  totalBytes: number;
  date: Date;
};

function hasControl(value: string) {
  for (const character of value)
    if (character.charCodeAt(0) < 0x20) return true;
  return false;
}

function isAscii(value: string) {
  for (const character of value)
    if (character.charCodeAt(0) > 0x7f) return false;
  return true;
}

function checkedName(name: string) {
  if (
    !name ||
    name.startsWith("/") ||
    name.endsWith("/") ||
    name.includes("\\") ||
    name.includes("//") ||
    hasControl(name) ||
    name.split("/").some((part) => !part || part === "." || part === "..")
  )
    throw new Error("Nombre de archivo ZIP inválido.");
  const bytes = Buffer.from(name, "utf8");
  if (bytes.length > 0xffff)
    throw new Error("Nombre de archivo ZIP demasiado largo.");
  return bytes;
}

export function planZip(sources: ZipSource[], date: Date): ZipPlan {
  if (!Number.isFinite(date.getTime())) throw new Error("Fecha ZIP inválida.");
  if (sources.length > MAX_ENTRIES)
    throw new ZipLimitError("El ZIP supera la cantidad de archivos permitida.");

  const names = new Set<string>();
  const entries: ZipEntry[] = [];
  let localBytes = 0;
  for (const source of sources) {
    const name = checkedName(source.name);
    if (names.has(source.name))
      throw new Error("Nombre de archivo ZIP duplicado.");
    names.add(source.name);
    if (
      !Number.isSafeInteger(source.bytes) ||
      source.bytes < 0 ||
      source.bytes >= MAX_ENTRY_BYTES
    )
      throw new ZipLimitError("Un archivo del ZIP supera el límite de 4 GB.");
    const offset = localBytes;
    entries.push({
      name,
      flags: 0x0008 | (isAscii(source.name) ? 0 : 0x0800),
      bytes: source.bytes,
      offset,
      open: source.open,
    });
    // Local header, name, stored data and the 32-bit data descriptor.
    localBytes += 30 + name.length + source.bytes + 16;
    if (localBytes >= MAX_ARCHIVE_BYTES || offset >= MAX_ARCHIVE_BYTES)
      throw new ZipLimitError("El ZIP supera el límite de 4 GB.");
  }

  let centralBytes = 0;
  for (const entry of entries) centralBytes += 46 + entry.name.length;
  if (centralBytes >= MAX_ARCHIVE_BYTES)
    throw new ZipLimitError("El ZIP supera el límite de 4 GB.");
  const totalBytes = localBytes + centralBytes + 22;
  if (totalBytes >= MAX_ARCHIVE_BYTES)
    throw new ZipLimitError("El ZIP supera el límite de 4 GB.");

  return { entries, totalBytes, date };
}

function dosDateTime(date: Date) {
  const year = Math.min(2107, Math.max(1980, date.getFullYear()));
  return {
    time:
      (date.getHours() << 11) |
      (date.getMinutes() << 5) |
      (date.getSeconds() >> 1),
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

function localHeader(name: Buffer, flags: number, time: number, date: number) {
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(flags, 6);
  header.writeUInt16LE(0, 8);
  header.writeUInt16LE(time, 10);
  header.writeUInt16LE(date, 12);
  header.writeUInt32LE(0, 14);
  header.writeUInt32LE(0, 18);
  header.writeUInt32LE(0, 22);
  header.writeUInt16LE(name.length, 26);
  header.writeUInt16LE(0, 28);
  return Buffer.concat([header, name]);
}

function dataDescriptor(crc: number, bytes: number) {
  const descriptor = Buffer.alloc(16);
  descriptor.writeUInt32LE(0x08074b50, 0);
  descriptor.writeUInt32LE(crc, 4);
  descriptor.writeUInt32LE(bytes, 8);
  descriptor.writeUInt32LE(bytes, 12);
  return descriptor;
}

type WrittenEntry = {
  name: Buffer;
  flags: number;
  crc: number;
  bytes: number;
  offset: number;
};

function centralHeader(entry: WrittenEntry, time: number, date: number) {
  const header = Buffer.alloc(46);
  header.writeUInt32LE(0x02014b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(20, 6);
  header.writeUInt16LE(entry.flags, 8);
  header.writeUInt16LE(0, 10);
  header.writeUInt16LE(time, 12);
  header.writeUInt16LE(date, 14);
  header.writeUInt32LE(entry.crc, 16);
  header.writeUInt32LE(entry.bytes, 20);
  header.writeUInt32LE(entry.bytes, 24);
  header.writeUInt16LE(entry.name.length, 28);
  header.writeUInt16LE(0, 30);
  header.writeUInt16LE(0, 32);
  header.writeUInt16LE(0, 34);
  header.writeUInt16LE(0, 36);
  header.writeUInt32LE(0, 38);
  header.writeUInt32LE(entry.offset, 42);
  return Buffer.concat([header, entry.name]);
}

function endOfCentralDirectory(count: number, size: number, offset: number) {
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(count, 8);
  end.writeUInt16LE(count, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return end;
}

export async function* zipStream(plan: ZipPlan): AsyncGenerator<Buffer> {
  const stamp = dosDateTime(plan.date);
  const written: WrittenEntry[] = [];
  let offset = 0;

  for (const entry of plan.entries) {
    if (offset !== entry.offset)
      throw new Error("El desplazamiento planificado del ZIP no coincide.");
    const header = localHeader(entry.name, entry.flags, stamp.time, stamp.date);
    yield header;
    offset += header.length;

    let crc = 0;
    let bytes = 0;
    for await (const chunk of entry.open()) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      if (!buffer.length) continue;
      bytes += buffer.length;
      if (bytes > entry.bytes)
        throw new Error("El archivo ZIP cambió de tamaño.");
      crc = crc32(buffer, crc);
      yield buffer;
      offset += buffer.length;
    }
    if (bytes !== entry.bytes)
      throw new Error("El archivo ZIP cambió de tamaño.");
    const descriptor = dataDescriptor(crc, bytes);
    yield descriptor;
    offset += descriptor.length;
    written.push({
      name: entry.name,
      flags: entry.flags,
      crc,
      bytes,
      offset: entry.offset,
    });
  }

  const directoryOffset = offset;
  let directoryBytes = 0;
  for (const entry of written) {
    const header = centralHeader(entry, stamp.time, stamp.date);
    yield header;
    directoryBytes += header.length;
  }
  const end = endOfCentralDirectory(
    written.length,
    directoryBytes,
    directoryOffset,
  );
  if (directoryOffset + directoryBytes + end.length !== plan.totalBytes)
    throw new Error("El tamaño planificado del ZIP no coincide.");
  yield end;
}
