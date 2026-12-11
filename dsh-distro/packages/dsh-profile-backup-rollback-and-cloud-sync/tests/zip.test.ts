import { describe, expect, it } from 'vitest'
import { createZipArchive, crc32, readZipArchive } from '../src/index.js'

describe('Pure-Node ZIP Archive', () => {
  it('round-trips files with CRC32 verification', () => {
    const manifest = JSON.stringify({ hello: 'world', repeat: 'abc'.repeat(200) })
    const archive = createZipArchive([
      { name: 'manifest.json', data: manifest },
      { name: 'compatibility.json', data: '{}' },
    ])

    const entries = readZipArchive(archive)
    expect(entries).toHaveLength(2)
    expect(entries[0]!.name).toBe('manifest.json')
    expect(entries[0]!.data.toString('utf8')).toBe(manifest)
    expect(entries[0]!.crc32).toBe(crc32(Buffer.from(manifest, 'utf8')))
    expect(entries[1]!.name).toBe('compatibility.json')
    expect(entries[1]!.data.toString('utf8')).toBe('{}')
  })

  it('rejects corrupted CRC32 payloads and invalid traversal paths', () => {
    const archive = createZipArchive([{ name: 'a.txt', data: 'hello world' }])
    // Corrupt last byte before EOCD (inside central directory CRC or data)
    const tampered = Buffer.from(archive)
    // Flip a byte in the local data area (after 30 + 5 bytes)
    tampered[36] = tampered[36]! ^ 0xff
    expect(() => readZipArchive(tampered)).toThrow(/CRC32 mismatch|Corrupted|Invalid/)

    expect(() => createZipArchive([{ name: '../escape.txt', data: 'x' }])).toThrow(
      /Invalid ZIP entry path/,
    )
  })
})
