/** Entry point: serves the API on `PORT`. */
import { BunHttpServer, BunRuntime } from "@effect/platform-bun"
import { Config, Layer } from "effect"
import { HttpRouter } from "effect/http"
import { ApiRoutes } from "./api/handlers.ts"

const ServerLayer = BunHttpServer.layerConfig(
  Config.all({ port: Config.Port("PORT").pipe(Config.withDefault(2600)) }),
)

HttpRouter.serve(ApiRoutes).pipe(Layer.provide(ServerLayer), Layer.launch, BunRuntime.runMain)
