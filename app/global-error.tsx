"use client";

import { ErrorScreen } from "@/components/ui/ErrorScreen";
import "./globals.css";

export default function GlobalError() {
  return (
    <html lang="hi">
      <body>
        <ErrorScreen kind="error" />
      </body>
    </html>
  );
}
