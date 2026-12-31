"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import type { StorefrontMode } from "@/lib/storefront-navigation";

const departmentKey = "tophitt-storefront-department";
const departmentEvent = "storefront-department-change";
let memory: StorefrontMode = "retail";

function subscribe(callback: () => void) {
  window.addEventListener(departmentEvent, callback);
  window.addEventListener("storage", callback);
  return () => { window.removeEventListener(departmentEvent, callback); window.removeEventListener("storage", callback); };
}

function snapshot(): StorefrontMode {
  try { return sessionStorage.getItem(departmentKey) === "wholesale" ? "wholesale" : "retail"; }
  catch { return memory; }
}

export function rememberDepartment(mode: StorefrontMode) {
  memory = mode;
  try { sessionStorage.setItem(departmentKey, mode); } catch { /* закрытое хранилище не блокирует навигацию */ }
  window.dispatchEvent(new Event(departmentEvent));
}

export function useStorefrontDepartment(explicitMode?: StorefrontMode) {
  const pathname = usePathname();
  const remembered = useSyncExternalStore(subscribe, snapshot, () => "retail" as const);
  const retailRoute = pathname === "/" || pathname.startsWith("/catalog") || pathname === "/import";
  return explicitMode || (pathname === "/wholesale" ? "wholesale" : retailRoute ? "retail" : remembered);
}
