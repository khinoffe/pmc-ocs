"use client";

import { createContext, useContext } from "react";
import type { Session } from "../lib/session";

// Filled by PortalGate so the menu and pages use one confirmed session.
export const SessionContext = createContext<Session | null>(null);
export const useSession = () => useContext(SessionContext);
