import { createORPCClient, onError } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import type { InferRouterInputs, InferRouterOutputs, RouterClient } from '@orpc/server'
import { createTanstackQueryUtils } from '@orpc/tanstack-query'
import type { Router } from '@shopnex/api/router'
import { trError } from './server-errors'

const link = new RPCLink({
  url: () => `${window.location.origin}/api/rpc`,
  // Every screen shows `error.message` as it is, so it is put in the person's language once, here
  interceptors: [
    onError((error) => {
      if (error instanceof Error) error.message = trError(error.message)
    }),
  ],
})

export const client: RouterClient<Router> = createORPCClient(link)
export const orpc = createTanstackQueryUtils(client)

/** Procedure outputs, e.g. `Outputs['admin']['customers']['get']` */
export type Outputs = InferRouterOutputs<Router>
/** Procedure inputs, e.g. `Inputs['admin']['orders']['list']` */
export type Inputs = InferRouterInputs<Router>
