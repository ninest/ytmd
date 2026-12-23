import { assert, layer } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { HttpServer } from "effect/http"
import { HttpApiTest } from "effect/http-api"
import { Api } from "./definition.ts"
import { HealthHandlers } from "./handlers.ts"

layer(Layer.mergeAll(HealthHandlers, HttpServer.layerServices))("API", (it) => {
  it.effect("reports that it is healthy", () =>
    Effect.gen(function* () {
      const client = yield* HttpApiTest.groups(Api, ["health"])
      assert.deepStrictEqual(yield* client.health.check(), { status: "ok" })
    }),
  )
})
