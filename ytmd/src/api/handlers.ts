/** Implementations of the endpoints in `./definition.ts`. */
import { Effect, Layer } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { Api } from "./definition.ts"

export const HealthHandlers = HttpApiBuilder.group(
  Api,
  "health",
  Effect.fn(function* (handlers) {
    return handlers.handle("check", () => Effect.succeed({ status: "ok" as const }))
  }),
)

export const ApiRoutes = HttpApiBuilder.layer(Api).pipe(Layer.provide(HealthHandlers))
