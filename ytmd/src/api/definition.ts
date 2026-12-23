/** The HTTP API definition: groups, endpoints and schemas. Handlers live in `./handlers.ts`. */
import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api"

export const Health = Schema.Struct({ status: Schema.Literal("ok") })
export type Health = typeof Health.Type

export class HealthGroup extends HttpApiGroup.make("health")
  .add(HttpApiEndpoint.get("check", "/health", { success: Health }))
  .prefix("/api") {}

export class Api extends HttpApi.make("ytmd").add(HealthGroup) {}
