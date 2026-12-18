'use client'

import Image from 'next/image'
import { useState } from 'react'

export function WelcomeSplash() {
  const [done, setDone] = useState(false)
  if (done) return null

  return (
    <div
      className="splash pointer-events-none fixed inset-0 z-[60] flex items-center justify-center bg-primary/95"
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) setDone(true)
      }}
      aria-hidden="true"
    >
      <div className="splash-card flex flex-col items-center gap-5 px-6 text-center">
        <div className="relative">
          <div className="absolute -top-2 left-1/2 flex -translate-x-1/2 gap-3">
            {[0, 0.6, 1.2].map((delay) => (
              <span
                key={delay}
                className="splash-steam h-10 w-2 rounded-full bg-primary-foreground/60 blur-sm"
                style={{ animationDelay: `${delay}s` }}
              />
            ))}
          </div>
          <Image
            src="/images/brand/yuva-logo.png"
            alt=""
            width={168}
            height={168}
            priority
            className="size-40 rounded-full bg-white p-1 ring-4 ring-secondary"
          />
        </div>
        <p className="font-display text-2xl font-semibold text-primary-foreground text-balance">Tastes like home</p>
        <button
          type="button"
          onClick={() => setDone(true)}
          className="pointer-events-auto rounded-full px-4 py-2 text-sm text-primary-foreground/80 underline underline-offset-4 hover:text-primary-foreground"
        >
          Skip
        </button>
      </div>
    </div>
  )
}
