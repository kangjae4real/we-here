"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/** Plays every animation, whatever the OS "reduce motion" setting (see `useReducedMotion`). */
export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="never">{children}</MotionConfig>;
}
