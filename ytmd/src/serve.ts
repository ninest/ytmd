/** Entry point: serves the routes with Bun on `PORT`. */
import { BunHttpServer, BunRuntime } from "@effect/platform-bun"
import { Config, Layer } from "effect"
import { HttpRouter } from "effect/http"
import { Routes } from "./routes.ts"

const ServerLayer = BunHttpServer.layerConfig(
  Config.all({ port: Config.Port("PORT").pipe(Config.withDefault(2600)) }),
)

HttpRouter.serve(Routes).pipe(Layer.provide(ServerLayer), Layer.launch, BunRuntime.runMain)
