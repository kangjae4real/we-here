"use client";

// Replaces the root layout when it fails, so it brings its own document and styles.
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import { ErrorScreen } from "@/features/ui/ErrorScreen";

export default function GlobalError(props: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <title>우리, 여기</title>
        <ErrorScreen {...props} />
      </body>
    </html>
  );
}
