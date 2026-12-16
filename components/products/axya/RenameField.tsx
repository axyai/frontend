"use client";

import { useEffect, useRef } from "react";
import { cn } from "@razzui/ui/lib/utils";
import { fileNameField } from "@/components/lists/ResourceList";

/* The inline name field for Axya's rows and titles (the rail's projects and recent chats, the Chats list, the Project page's title and knowledge files), on the kit's `.file-name-field`. It behaves as ResourceList's private rename field does: focus and select on mount; Enter keeps the name, Escape keeps the old one, leaving the field keeps what was typed; a blur in the first 300ms is ignored and focus put back, because a menu that opened the rename returns focus to its trigger as it closes; it reports once. `onDone` gets the trimmed name, or null when nothing should change (Escape, or an emptied field). */
export function RenameField({
  value,
  label,
  className,
  allowEmpty = false,
  placeholder,
  onDone,
}: {
  value: string;
  /* For a value that may be cleared (a description): an empty field ends with "" rather than counting as no change. */
  allowEmpty?: boolean;
  placeholder?: string;
  /* Accessible name, such as "Chat title". */
  label: string;
  className?: string;
  onDone: (name: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const opened = useRef(0);
  const finished = useRef(false);
  useEffect(() => {
    opened.current = performance.now();
    input.current?.focus();
    input.current?.select();
  }, []);
  const finish = (name: string | null) => {
    if (finished.current) return;
    finished.current = true;
    if (name === null) return onDone(null);
    const next = name.trim();
    onDone((next || allowEmpty) && next !== value ? next : null);
  };
  return (
    <input
      ref={input}
      aria-label={label}
      className={cn("min-w-0", fileNameField, className)}
      defaultValue={value}
      placeholder={placeholder}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          finish(event.currentTarget.value);
        }
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          finish(null);
        }
      }}
      onBlur={(event) => {
        if (performance.now() - opened.current < 300) {
          requestAnimationFrame(() => input.current?.focus());
          return;
        }
        finish(event.currentTarget.value);
      }}
    />
  );
}
