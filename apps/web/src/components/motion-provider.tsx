"use client";

import { MotionConfig } from "motion/react";

// reducedMotion="user" turns off movement for people who ask their device to reduce it.
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user" transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>{children}</MotionConfig>;
}
