/**
 * Smoke test for a running server, as CI runs it against the Docker image:
 *
 *   bun scripts/smoke-test.ts http://localhost:2600
 *
 * Waits for `/api/health`, then runs every check in `checks`; each feature adds one.
 */
export {}

const baseUrl = (process.argv[2] ?? "http://localhost:2600").replace(/\/$/, "")
const timeoutMs = 60_000

const assert: (condition: unknown, message: string) => asserts condition = (condition, message) => {
  if (!condition) throw new Error(message)
}

const checks: ReadonlyArray<{ readonly name: string; readonly run: () => Promise<void> }> = [
  {
    name: "GET /api/health returns status ok as JSON",
    run: async () => {
      const response = await fetch(`${baseUrl}/api/health`)
      const body = await response.text()
      assert(response.status === 200, `expected 200, got ${response.status}: ${body}`)
      assert(JSON.parse(body).status === "ok", `unexpected body: ${body}`)
    },
  },
  {
    name: "GET / explains how to use the service",
    run: async () => {
      const response = await fetch(baseUrl)
      const body = await response.text()
      assert(response.status === 200, `expected 200, got ${response.status}: ${body}`)
      assert(body.startsWith("# YTMD"), `unexpected body: ${body}`)
    },
  },
  {
    // Fetches from YouTube, which may withhold the transcript from CI's IPs, so that isn't checked.
    name: "GET /watch?v=… returns a video as Markdown",
    run: async () => {
      const response = await fetch(`${baseUrl}/watch?v=jNQXAC9IVRw`)
      const body = await response.text()
      assert(response.status === 200, `expected 200, got ${response.status}: ${body}`)
      assert(body.startsWith('---\ntitle: "Me at the zoo"\n'), `unexpected body: ${body}`)
      assert(body.includes("\n## Transcript\n"), `no transcript section: ${body}`)
    },
  },
]

const deadline = Date.now() + timeoutMs
while (
  !(await fetch(`${baseUrl}/api/health`).then(
    (response) => response.ok,
    () => false,
  ))
) {
  if (Date.now() > deadline) {
    console.error(`${baseUrl} was not healthy within ${timeoutMs} ms`)
    process.exit(1)
  }
  await Bun.sleep(250)
}

let failed = 0
for (const { name, run } of checks) {
  try {
    await run()
    console.log(`ok    ${name}`)
  } catch (error) {
    failed++
    console.error(`FAIL  ${name}\n      ${error instanceof Error ? error.message : error}`)
  }
}
process.exit(failed === 0 ? 0 : 1)
