"use client";

import { useSyncExternalStore } from "react";

const start = Date.parse("2027-03-01T00:00:00+09:00");
function subscribe(refresh: () => void) {
  window.addEventListener("focus", refresh);
  return () => window.removeEventListener("focus", refresh);
}

export function AppointmentPeriod({ upcoming, current }: { upcoming: string; current: string }) {
  const started = useSyncExternalStore(subscribe, () => Date.now() >= start, () => false);
  return <time dateTime="2027-03">{started ? current : upcoming}</time>;
}
