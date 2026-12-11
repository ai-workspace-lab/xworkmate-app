import { deflateRawSync, inflateRawSync } from 'node:zlib'

const LOCAL_FILE_HEADER_SIG = 0x04034b50
const CENTRAL_DIR_HEADER_SIG = 0x02014b50
const EOCD_SIG = 0x06054b50
const METHOD_STORE = 0
const METHOD_DEFLATE = 8

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

export function crc32(data: Buffer): number {
  let crc = 0xffffffff
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]!) & 0xff]! ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

export interface ZipArchiveEntryInput {
  readonly name: string
  readonly data: Buffer | string
}

export interface ZipArchiveEntry {
  readonly name: string
  readonly data: Buffer
  readonly crc32: number
}

function normalizeEntryName(name: string): string {
  const cleaned = name.replace(/\\/g, '/').replace(/^\/+/, '')
  if (!cleaned || cleaned.includes('..') || cleaned.includes('\0')) {
    throw new Error(`Invalid ZIP entry path: "${name}"`)
  }
  return cleaned
}

function dosDateTime(date: Date): { readonly time: number; readonly day: number } {
  const year = Math.max(1980, date.getUTCFullYear())
  const month = date.getUTCMonth() + 1
  const dom = date.getUTCDate()
  const hours = date.getUTCHours()
  const minutes = date.getUTCMinutes()
  const seconds = Math.floor(date.getUTCSeconds() / 2)
  const time = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f)
  const day = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (dom & 0x1f)
  return { time, day }
}

/**
 * Creates a deterministic PKZIP archive using Node's built-in zlib (DeflateRaw / Store).
 */
export function createZipArchive(
  entries: readonly ZipArchiveEntryInput[],
  mtime = new Date(0),
): Buffer {
  const { time, day } = dosDateTime(mtime)
  const localParts: Buffer[] = []
  const centralParts: Buffer[] = []
  let offset = 0

  for (const entry of entries) {
    const name = normalizeEntryName(entry.name)
    const nameBuf = Buffer.from(name, 'utf8')
    const rawData = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, 'utf8')
    const checksum = crc32(rawData)
    const compressed = deflateRawSync(rawData)
    const useDeflate = compressed.length < rawData.length
    const method = useDeflate ? METHOD_DEFLATE : METHOD_STORE
    const payload = useDeflate ? compressed : rawData

    const localHeader = Buffer.alloc(30)
    localHeader.writeUInt32LE(LOCAL_FILE_HEADER_SIG, 0)
    localHeader.writeUInt16LE(20, 4) // version needed (2.0)
    localHeader.writeUInt16LE(0x0800, 6) // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8)
    localHeader.writeUInt16LE(time, 10)
    localHeader.writeUInt16LE(day, 12)
    localHeader.writeUInt32LE(checksum, 14)
    localHeader.writeUInt32LE(payload.length, 18)
    localHeader.writeUInt32LE(rawData.length, 22)
    localHeader.writeUInt16LE(nameBuf.length, 26)
    localHeader.writeUInt16LE(0, 28) // extra length

    localParts.push(localHeader, nameBuf, payload)

    const centralHeader = Buffer.alloc(46)
    centralHeader.writeUInt32LE(CENTRAL_DIR_HEADER_SIG, 0)
    centralHeader.writeUInt16LE(20, 4) // version made by
    centralHeader.writeUInt16LE(20, 6) // version needed
    centralHeader.writeUInt16LE(0x0800, 8) // UTF-8
    centralHeader.writeUInt16LE(method, 10)
    centralHeader.writeUInt16LE(time, 12)
    centralHeader.writeUInt16LE(day, 14)
    centralHeader.writeUInt32LE(checksum, 16)
    centralHeader.writeUInt32LE(payload.length, 20)
    centralHeader.writeUInt32LE(rawData.length, 24)
    centralHeader.writeUInt16LE(nameBuf.length, 28)
    centralHeader.writeUInt16LE(0, 30) // extra length
    centralHeader.writeUInt16LE(0, 32) // comment length
    centralHeader.writeUInt16LE(0, 34) // disk number
    centralHeader.writeUInt16LE(0, 36) // internal attrs
    centralHeader.writeUInt32LE(0, 38) // external attrs
    centralHeader.writeUInt32LE(offset, 42)

    centralParts.push(centralHeader, nameBuf)
    offset += localHeader.length + nameBuf.length + payload.length
  }

  const centralDirBuf = Buffer.concat(centralParts)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(EOCD_SIG, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralDirBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)

  return Buffer.concat([...localParts, centralDirBuf, eocd])
}

/**
 * Reads and verifies CRC32 checksums for all entries in a PKZIP archive buffer.
 */
export function readZipArchive(archive: Buffer): ZipArchiveEntry[] {
  if (archive.length < 22) {
    throw new Error('Invalid ZIP archive: buffer too small')
  }

  // Locate End of Central Directory (search backwards up to 64KB + 22 bytes)
  const minOffset = Math.max(0, archive.length - 65557)
  let eocdOffset = -1
  for (let i = archive.length - 22; i >= minOffset; i--) {
    if (archive.readUInt32LE(i) === EOCD_SIG) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid ZIP archive: End of Central Directory not found')
  }

  const totalEntries = archive.readUInt16LE(eocdOffset + 10)
  const centralDirSize = archive.readUInt32LE(eocdOffset + 12)
  const centralDirOffset = archive.readUInt32LE(eocdOffset + 16)

  if (centralDirOffset + centralDirSize > eocdOffset) {
    throw new Error('Invalid ZIP archive: central directory bounds out of range')
  }

  const entries: ZipArchiveEntry[] = []
  let cdCursor = centralDirOffset

  for (let idx = 0; idx < totalEntries; idx++) {
    if (cdCursor + 46 > centralDirOffset + centralDirSize) {
      throw new Error('Invalid ZIP archive: truncated central directory entry')
    }
    if (archive.readUInt32LE(cdCursor) !== CENTRAL_DIR_HEADER_SIG) {
      throw new Error('Invalid ZIP archive: bad central directory signature')
    }

    const method = archive.readUInt16LE(cdCursor + 10)
    const expectedCrc = archive.readUInt32LE(cdCursor + 16)
    const compressedSize = archive.readUInt32LE(cdCursor + 20)
    const uncompressedSize = archive.readUInt32LE(cdCursor + 24)
    const nameLen = archive.readUInt16LE(cdCursor + 28)
    const extraLen = archive.readUInt16LE(cdCursor + 30)
    const commentLen = archive.readUInt16LE(cdCursor + 32)
    const localHeaderOffset = archive.readUInt32LE(cdCursor + 42)

    const rawName = archive.subarray(cdCursor + 46, cdCursor + 46 + nameLen).toString('utf8')
    const name = normalizeEntryName(rawName)
    cdCursor += 46 + nameLen + extraLen + commentLen

    if (localHeaderOffset + 30 > archive.length) {
      throw new Error(`Invalid ZIP archive: local header out of bounds for "${name}"`)
    }
    if (archive.readUInt32LE(localHeaderOffset) !== LOCAL_FILE_HEADER_SIG) {
      throw new Error(`Invalid ZIP archive: bad local file signature for "${name}"`)
    }

    const localNameLen = archive.readUInt16LE(localHeaderOffset + 26)
    const localExtraLen = archive.readUInt16LE(localHeaderOffset + 28)
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen
    const dataEnd = dataStart + compressedSize

    if (dataEnd > archive.length) {
      throw new Error(`Invalid ZIP archive: compressed payload out of bounds for "${name}"`)
    }

    const payload = archive.subarray(dataStart, dataEnd)
    let data: Buffer
    if (method === METHOD_STORE) {
      data = Buffer.from(payload)
    } else if (method === METHOD_DEFLATE) {
      data = inflateRawSync(payload)
    } else {
      throw new Error(`Unsupported ZIP compression method ${method} for "${name}"`)
    }

    if (data.length !== uncompressedSize) {
      throw new Error(`Corrupted ZIP entry "${name}": size mismatch`)
    }

    const actualCrc = crc32(data)
    if (actualCrc !== expectedCrc) {
      throw new Error(
        `Corrupted ZIP entry "${name}": CRC32 mismatch (expected ${expectedCrc.toString(16)}, got ${actualCrc.toString(16)})`,
      )
    }

    entries.push({ name, data, crc32: actualCrc })
  }

  return entries
}
