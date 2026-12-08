import type { ReactNode } from 'react'

/** The felt ground every screen sits on (spec §3.6). */
export function Felt({ children }: { children?: ReactNode }) {
  return (
    <>
      <div className="layer felt-lamp" />
      <div className="layer felt-weave" />
      <div className="layer felt-vignette" />
      {children}
    </>
  )
}
