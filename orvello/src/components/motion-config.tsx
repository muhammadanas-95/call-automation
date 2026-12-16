"use client";

import { MotionConfig as Base } from "motion/react";

/** Respects the OS "reduce motion" setting for every animation in the app. */
export function MotionConfig({ children }: { children: React.ReactNode }) {
  return <Base reducedMotion="user">{children}</Base>;
}
