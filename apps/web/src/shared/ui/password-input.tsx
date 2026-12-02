"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { ACTIONS } from "@/shared/content";
import { cn } from "@/shared/lib/utils";
import { TextInput } from "./field";

/**
 * Password control with a show/hide toggle. Same token styling as TextInput; the toggle is a
 * 44 px button inside the right edge. It never submits the form, and toggling keeps focus and
 * the caret where they were. Pass `autoComplete` ("current-password" or "new-password").
 */
export function PasswordInput({
  className,
  ref,
  ...props
}: Omit<React.ComponentProps<"input">, "type">) {
  const [visible, setVisible] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const caret = React.useRef<[number | null, number | null] | null>(null);

  const setRefs = React.useCallback(
    (node: HTMLInputElement | null) => {
      inputRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  // Changing the input type can reset the selection in some browsers: put the caret back.
  React.useLayoutEffect(() => {
    const el = inputRef.current;
    const saved = caret.current;
    caret.current = null;
    if (!el || !saved || document.activeElement !== el) return;
    el.setSelectionRange(saved[0], saved[1]);
  }, [visible]);

  const toggle = () => {
    const el = inputRef.current;
    if (el && document.activeElement === el) caret.current = [el.selectionStart, el.selectionEnd];
    setVisible((v) => !v);
  };

  return (
    <div className="relative">
      <TextInput
        {...props}
        ref={setRefs}
        type={visible ? "text" : "password"}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={cn("pr-12", className)}
      />
      <button
        type="button"
        aria-label={ACTIONS.showPassword} // fixed label; aria-pressed carries the state
        aria-pressed={visible}
        aria-controls={props.id}
        disabled={props.disabled}
        // Keep focus in the input when the pointer is used; keyboard users keep focus on the button.
        onMouseDown={(e) => e.preventDefault()}
        onClick={toggle}
        className="motion-state absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-[var(--radius-control)] text-ink-2 hover:text-ink disabled:text-ink-3 [&_svg]:size-5"
      >
        {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
      </button>
    </div>
  );
}
