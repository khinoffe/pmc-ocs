"use client";

import { motion } from "motion/react";
import { IMAGES } from "../lib/images";

// Shown only while a real request or navigation is in progress.
export function LoadingScreen({ message }: { message: string }) {
  return (
    <motion.div className="loading-screen" role="status" aria-live="polite" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
      <motion.img {...IMAGES.ocsCrest} alt="" initial={{ scale: 0.92 }} animate={{ scale: 1 }} />
      <span className="loading-bar" aria-hidden="true">
        <motion.span initial={{ x: "-100%" }} animate={{ x: "200%" }} transition={{ duration: 1.1, ease: "linear", repeat: Infinity }} />
      </span>
      <p>{message}</p>
    </motion.div>
  );
}
