import { Fragment, type ReactNode } from 'react'

/**
 * A sentence with a link or code inside: `trParts(tr('Pick it in {link}.'), { link: <Link … /> })`. The whole sentence is one text,
 * because Urdu puts the link somewhere else in it.
 */
export const trParts = (text: string, parts: Record<string, ReactNode>) =>
  text.split(/\{(\w+)\}/).map((piece, i) => <Fragment key={i}>{i % 2 ? parts[piece] : piece}</Fragment>)
