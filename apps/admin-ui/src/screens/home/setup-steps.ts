// Which steps of the setup checklist are done. Worked out from the shop's own data, so a step ticks itself off wherever the
// seller did it, and there is nothing to store or keep in sync. Sharing is the exception: only the seller's browser knows it.
export type StepId = 'product' | 'payment' | 'delivery' | 'whatsapp' | 'share'

type SetupFacts = {
  /** Products customers can see that have a photo */
  productsReady: number
  paymentReady: boolean
  deliveryReady: boolean
  whatsappNumber: string | null
  shared: boolean
  orders: number
}

export function setupSteps(facts: SetupFacts): { id: StepId; done: boolean }[] {
  return [
    { id: 'product', done: facts.productsReady > 0 },
    { id: 'payment', done: facts.paymentReady },
    { id: 'delivery', done: facts.deliveryReady },
    { id: 'whatsapp', done: Boolean(facts.whatsappNumber) },
    { id: 'share', done: facts.shared || facts.orders > 0 },
  ]
}

const NEEDED: StepId[] = ['product', 'payment', 'delivery']

/** What a shop can't sell well without is done: the rest is worth doing, not needed */
export const readyToSell = (steps: { id: StepId; done: boolean }[]) =>
  steps.every((step) => step.done || !NEEDED.includes(step.id))

/** Nothing left to say: every step is done, or the shop is selling already and only extras are left */
export const setupFinished = (steps: { id: StepId; done: boolean }[], orders: number) =>
  steps.every((step) => step.done) || (orders > 0 && readyToSell(steps))
