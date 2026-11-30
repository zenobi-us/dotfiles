// Owns clipboard feedback; the matching data attributes also support offline guide controls.
import { Slot } from "@radix-ui/react-slot";
import { useEffect, useRef, useState } from "react";
import type { ComponentPropsWithRef, MouseEvent, ReactElement } from "react";
import { copyLabels, copyMessages, copyText } from "../../lib/clipboard";
import type { CopyState } from "../../lib/clipboard";
import { cx } from "../../lib/cx";

export interface CopyButtonProps extends ComponentPropsWithRef<"button"> {
  value: string;
  asChild?: boolean;
}

/** Use asChild with one native button to preserve its content, handlers, and ref. */
export function CopyButton(props: CopyButtonProps): ReactElement {
  // A new source gets fresh feedback and invalidates any pending result for the old source.
  return <CopyButtonControl key={props.value} {...props} />;
}

function CopyButtonControl(props: CopyButtonProps): ReactElement {
  const [state, setState] = useState<CopyState>("idle");
  const pending = useRef<object | null>(null);
  const Component = props.asChild ? Slot : "button";
  const buttonProps: Partial<CopyButtonProps> = { ...props };
  delete buttonProps.value;
  delete buttonProps.asChild;

  useEffect(() => {
    return () => {
      pending.current = null;
    };
  }, []);

  async function handleClick(event: MouseEvent<HTMLButtonElement>): Promise<void> {
    props.onClick?.(event);
    if (
      event.defaultPrevented ||
      props.disabled ||
      event.currentTarget.disabled ||
      event.currentTarget.getAttribute("aria-disabled") === "true" ||
      pending.current
    ) {
      return;
    }

    // State updates are batched; the ref blocks another click before the pending render.
    const request = {};
    pending.current = request;
    setState("pending");

    let nextState: CopyState;
    try {
      await copyText(props.value);
      nextState = "success";
    } catch {
      nextState = "error";
    }

    if (pending.current !== request) return;
    pending.current = null;
    setState(nextState);
  }

  return (
    <>
      <Component
        {...buttonProps}
        type={props.type ?? "button"}
        className={cx("copy-button", props.className)}
        aria-busy={state === "pending" || props["aria-busy"]}
        aria-disabled={state === "pending" || props.disabled || props["aria-disabled"]}
        data-copy-value={props.value}
        data-copy-state={state}
        data-copy-default-label={props.children === undefined ? "true" : undefined}
        onClick={handleClick}
      >
        {props.children === undefined ? copyLabels[state] : props.children}
      </Component>
      <span role="status" aria-live="polite" className="copy-status" data-copy-status="" data-copy-state={state}>
        {copyMessages[state]}
      </span>
    </>
  );
}
