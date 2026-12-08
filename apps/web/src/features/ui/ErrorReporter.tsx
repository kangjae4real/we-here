"use client";

import { useEffect } from "react";
import { listenForErrors } from "@/lib/report";

/** Mounted once in the root layout: sends uncaught browser errors to the API. */
export function ErrorReporter() {
  useEffect(listenForErrors, []);
  return null;
}
