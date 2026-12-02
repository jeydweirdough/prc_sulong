import { WifiOff } from "lucide-react";

/** Explains why a form's submit is disabled while offline. */
export function OfflineNote({
  id,
  children,
}: {
  id: string;
  children: React.ReactNode;
}) {
  return (
    <p
      id={id}
      className="flex items-center gap-1.5 text-sm text-ink-2"
      role="status"
    >
      <WifiOff aria-hidden className="size-4 shrink-0" />
      {children}
    </p>
  );
}
