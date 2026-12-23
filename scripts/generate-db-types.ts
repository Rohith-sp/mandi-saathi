import { execFile } from "node:child_process"
import { mkdtemp, rename, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { promisify } from "node:util"

const exec = promisify(execFile)

/** Generate first; a failed CLI must never truncate the working schema types. */
export async function generateDbTypes({
  targetPath = resolve("lib/supabase/types.ts"),
  command = "npx",
  args = ["-y", "supabase", "gen", "types", "typescript", "--remote"],
}: {
  targetPath?: string
  command?: string
  args?: string[]
} = {}): Promise<void> {
  const { stdout } = await exec(command, args, {
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
    timeout: 120_000,
    windowsHide: true,
  })
  if (!/export\s+(?:type|interface)\s+Database\b/.test(stdout)) {
    throw new Error("CLI did not return database types; original file left unchanged")
  }
  const temp = await mkdtemp(join(dirname(targetPath), ".db-types-"))
  try {
    const generatedPath = join(temp, "types.ts")
    await writeFile(generatedPath, stdout, { mode: 0o600 })
    await rename(generatedPath, targetPath)
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}

if (require.main === module) {
  generateDbTypes().then(
    () => console.log("Database types regenerated successfully."),
    () => {
      // Avoid printing CLI arguments or environment values in CI output.
      console.error("Type generation failed; existing types preserved. Check Supabase login/link and retry.")
      process.exitCode = 1
    },
  )
}
