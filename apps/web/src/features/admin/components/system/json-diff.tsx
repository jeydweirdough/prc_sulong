"use client";

import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { StatusTag } from "@/shared/ui/status-tag";
import { cn } from "@/shared/lib/utils";

export type DiffKind = "changed" | "added" | "removed" | "same";

export interface DiffRow {
  key: string;
  before: unknown;
  after: unknown;
  kind: DiffKind;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Top-level key diff of two JSON values. Non-object values diff under the key "(value)". */
export function diffJson(before: unknown, after: unknown): DiffRow[] {
  if (!isObj(before) && !isObj(after)) {
    const same = JSON.stringify(before) === JSON.stringify(after);
    return [{ key: "(value)", before, after, kind: same ? "same" : before == null ? "added" : after == null ? "removed" : "changed" }];
  }
  const b = isObj(before) ? before : {};
  const a = isObj(after) ? after : {};
  const keys = Array.from(new Set([...Object.keys(b), ...Object.keys(a)])).sort();
  return keys.map((key) => {
    const inB = key in b;
    const inA = key in a;
    const kind: DiffKind = !inB ? "added" : !inA ? "removed" : JSON.stringify(b[key]) === JSON.stringify(a[key]) ? "same" : "changed";
    return { key, before: b[key], after: a[key], kind };
  });
}

function pretty(v: unknown): string {
  if (v === undefined) return "–";
  if (typeof v === "string") return v;
  return JSON.stringify(v, null, 2);
}

const KIND_LABEL: Record<Exclude<DiffKind, "same">, string> = { changed: "Changed", added: "Added", removed: "Removed" };

/** Before/after table. Changed keys carry a text tag, not color alone. */
export function JsonDiff({ before, after, caption }: { before: unknown; after: unknown; caption: string }) {
  const rows = diffJson(before, after);
  const changed = rows.filter((r) => r.kind !== "same").length;
  if (before == null && after == null) return <p className="text-sm text-ink-2">No before or after data was recorded.</p>;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-ink-2">
        {changed === 0 ? "No field changed." : `${changed} ${changed === 1 ? "field" : "fields"} changed.`}
      </p>
      <div className="border border-line bg-surface">
        <Table className="table-fixed">
          <TableCaption>{caption}</TableCaption>
          <TableHeader className="border-b border-line bg-surface-2 text-xs">
            <TableRow>
              <TableHead scope="col" className="w-[24%]">Field</TableHead>
              <TableHead scope="col" className="w-[38%]">Before</TableHead>
              <TableHead scope="col" className="w-[38%]">After</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.key} className={cn(r.kind !== "same" && "bg-primary-soft/50")}>
                <TableHead scope="row" className="font-normal break-words text-ink">
                  <code className="text-xs font-semibold">{r.key}</code>
                  {r.kind !== "same" ? (
                    <span className="mt-1 block">
                      <StatusTag tone={r.kind === "removed" ? "danger" : r.kind === "added" ? "success" : "primary"} icon={null}>
                        {KIND_LABEL[r.kind]}
                      </StatusTag>
                    </span>
                  ) : null}
                </TableHead>
                <TableCell>
                  <pre className="max-h-64 overflow-auto font-mono text-xs break-words whitespace-pre-wrap text-ink-2">{pretty(r.before)}</pre>
                </TableCell>
                <TableCell>
                  <pre className={cn("max-h-64 overflow-auto font-mono text-xs break-words whitespace-pre-wrap", r.kind === "same" ? "text-ink-2" : "font-semibold text-ink")}>
                    {pretty(r.after)}
                  </pre>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
