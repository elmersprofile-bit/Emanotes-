"use client";

import { useEffect } from "react";
import { init } from "@superlog/browser";

const ingestKey = process.env.NEXT_PUBLIC_SUPERLOG_INGEST_KEY;
let started = false;

export function SuperlogBrowser() {
  useEffect(() => {
    if (started || !ingestKey) return;
    started = true;
    init({
      service: "emanotes",
      ingestKey,
      endpoint: "https://superlog.sh/api/ingest",
      environment: process.env.NODE_ENV,
    });
  }, []);

  return null;
}
