import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { describe, expect, it } from "vitest"
import { generateDbTypes } from "../scripts/generate-db-types"

describe("safe database type generation", () => {
  it.each([
    "process.stderr.write('generation failed'); process.exit(1)",
    "process.stdout.write('')",
    "process.stdout.write('Need to install packages. Ok to proceed?')",
  ])("preserves the existing file when generation fails: %s", async (script) => {
    const dir = await mkdtemp(join(tmpdir(), "ms-types-"))
    const targetPath = join(dir, "types.ts")
    try {
      await writeFile(targetPath, "existing types\n")
      await expect(generateDbTypes({
        targetPath, command: process.execPath, args: ["-e", script],
      })).rejects.toThrow()
      expect(await readFile(targetPath, "utf8")).toBe("existing types\n")
      expect(await readdir(dir)).toEqual(["types.ts"])
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it("atomically replaces types only after successful valid output", async () => {
    const dir = await mkdtemp(join(tmpdir(), "ms-types-"))
    const targetPath = join(dir, "types.ts")
    const generated = "export type Database = { public: {} }\n"
    try {
      await writeFile(targetPath, "old")
      await generateDbTypes({
        targetPath, command: process.execPath,
        args: ["-e", `process.stdout.write(${JSON.stringify(generated)})`],
      })
      expect(await readFile(targetPath, "utf8")).toBe(generated)
      expect(await readdir(dir)).toEqual(["types.ts"])
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
