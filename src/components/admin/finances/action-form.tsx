"use client";

import { useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { EXTENSION, sniffType } from "@/lib/ads/files";
import { primaryButton } from "./styles";

const MAX_RECEIPT_BYTES = 10 * 1024 * 1024; // matches the bucket's file_size_limit

/**
 * A form around a server action that keeps what you typed if something is
 * wrong. A file chosen in an input named "receipt" goes straight to private
 * storage as the signed-in administrator, and only its name goes to the action.
 */
export function ActionForm({
  action,
  submit,
  confirm,
  buttonClass = primaryButton,
  className,
  children,
}: {
  action: (form: FormData) => Promise<{ error: string } | undefined>;
  submit: React.ReactNode;
  /** Asked before sending, for things that can't be undone. */
  confirm?: string;
  buttonClass?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const uploaded = useRef<{ file: File; path: string } | null>(null);

  async function uploadReceipt(file: File): Promise<string> {
    // A retry after another field was wrong doesn't send the file again.
    if (uploaded.current?.file === file) return uploaded.current.path;
    const type = sniffType(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
    if (!type) throw new Error("The receipt must be a JPG, PNG, or PDF.");
    if (file.size > MAX_RECEIPT_BYTES) throw new Error("The receipt is over 10 MB. Please use a smaller file.");
    const path = `${crypto.randomUUID()}.${EXTENSION[type]}`;
    const { error: problem } = (await createClient()?.storage.from("finance-receipts").upload(path, file, { contentType: type })) ?? {
      error: new Error("not configured"),
    };
    if (problem) throw new Error("The receipt didn't upload, so nothing was saved. Please try again.");
    uploaded.current = { file, path };
    return path;
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || (confirm && !window.confirm(confirm))) return;
    const form = new FormData(event.currentTarget);
    setError(null);
    start(async () => {
      const file = form.get("receipt");
      form.delete("receipt");
      if (file instanceof File && file.size > 0) {
        try {
          form.set("receipt_path", await uploadReceipt(file));
        } catch (problem) {
          setError((problem as Error).message);
          return;
        }
      }
      const result = await action(form);
      if (result) setError(result.error);
    });
  }

  return (
    <form onSubmit={onSubmit} className={className}>
      {children}
      <div>
        <p role="alert" className={error ? "mb-3 text-sm text-brand" : undefined}>{error}</p>
        <button type="submit" disabled={pending} className={buttonClass}>{pending ? "Saving…" : submit}</button>
      </div>
    </form>
  );
}
