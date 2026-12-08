"use client";

import { ErrorScreen } from "@/features/ui/ErrorScreen";

export default function ErrorPage(props: {
  error: unknown;
  retry: () => void;
}) {
  return <ErrorScreen {...props} />;
}
