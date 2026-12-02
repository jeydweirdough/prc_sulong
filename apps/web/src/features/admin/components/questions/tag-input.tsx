"use client";

import * as React from "react";
import { X } from "lucide-react";
import { MAX_TAG_LENGTH, MAX_TAGS, normalizeTags, parseTagInput } from "@/features/admin/lib/question-schema";
import { TextInput } from "@/shared/ui/field";

/**
 * Tags as removable chips plus a text input. Enter, comma or semicolon adds the typed
 * tag(s); Backspace on an empty input removes the last one. Tags are shown lower-case,
 * as the API stores them.
 */
export function TagInput({
  id,
  value,
  onChange,
  describedBy,
  invalid,
}: {
  id: string;
  value: string[];
  onChange: (tags: string[]) => void;
  describedBy?: string;
  invalid?: boolean;
}) {
  const [draft, setDraft] = React.useState("");
  const [announce, setAnnounce] = React.useState("");

  const commit = (text: string) => {
    const added = parseTagInput(text);
    if (!added.length) return;
    const next = normalizeTags([...value, ...added]);
    onChange(next);
    setDraft("");
    setAnnounce(`Added ${added.join(", ")}. ${next.length} of ${MAX_TAGS} tags.`);
  };
  const remove = (tag: string) => {
    onChange(value.filter((t) => t !== tag));
    setAnnounce(`Removed ${tag}.`);
  };

  return (
    <div className="flex flex-col gap-2">
      {value.length ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Current tags">
          {value.map((t) => (
            <li key={t}>
              <span className="inline-flex items-center gap-0.5 border border-line bg-surface-2 py-0.5 pr-0.5 pl-2.5 text-sm">
                {t}
                <button
                  type="button"
                  onClick={() => remove(t)}
                  aria-label={`Remove tag ${t}`}
                  className="grid size-7 place-items-center text-ink-2 hover:bg-surface hover:text-ink"
                >
                  <X aria-hidden className="size-4" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <TextInput
        id={id}
        value={draft}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        maxLength={MAX_TAG_LENGTH * 4}
        placeholder={value.length >= MAX_TAGS ? "Tag limit reached" : "Type a tag and press Enter"}
        onChange={(e) => {
          const v = e.target.value;
          if (/[,;]/.test(v)) commit(v);
          else setDraft(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit(draft);
          } else if (e.key === "Backspace" && !draft && value.length) {
            remove(value[value.length - 1]);
          }
        }}
        onBlur={() => commit(draft)}
      />
      <p className="sr-only" role="status">
        {announce}
      </p>
    </div>
  );
}
