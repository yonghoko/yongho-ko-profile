"use client";

import { useEffect, useState } from "react";

const start = Date.parse("2027-03-01T00:00:00+09:00");

export function AppointmentPeriod({ upcoming, current }: { upcoming: string; current: string }) {
  const [started, setStarted] = useState(false);
  useEffect(() => {
    setStarted(Date.now() >= start);
  }, []);
  return <time dateTime="2027-03">{started ? current : upcoming}</time>;
}
