import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PasswordInput } from "./password-input";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("PasswordInput", () => {
  it("toggles between hidden and shown without submitting the form", () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    act(() =>
      root.render(
        <form onSubmit={onSubmit}>
          <PasswordInput id="pw" autoComplete="current-password" defaultValue="secret-123" />
        </form>,
      ),
    );
    const input = host.querySelector("input")!;
    const toggle = host.querySelector("button")!;

    expect(input.type).toBe("password");
    expect(input.autocomplete).toBe("current-password");
    expect(toggle.type).toBe("button");
    expect(toggle.getAttribute("aria-label")).toBe("Show password");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(toggle.getAttribute("aria-controls")).toBe("pw");

    act(() => toggle.click());
    expect(input.type).toBe("text");
    expect(toggle.getAttribute("aria-label")).toBe("Show password");
    expect(toggle.getAttribute("aria-pressed")).toBe("true");

    act(() => toggle.click());
    expect(input.type).toBe("password");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("keeps focus and caret in the input when toggled", () => {
    act(() => root.render(<PasswordInput id="pw" defaultValue="abcdef" />));
    const input = host.querySelector("input")!;
    const toggle = host.querySelector("button")!;
    input.focus();
    input.setSelectionRange(2, 4);

    act(() => {
      // Pointer down on the toggle must not steal focus.
      const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
      toggle.dispatchEvent(down);
      expect(down.defaultPrevented).toBe(true);
      toggle.click();
    });

    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([2, 4]);
  });
});
