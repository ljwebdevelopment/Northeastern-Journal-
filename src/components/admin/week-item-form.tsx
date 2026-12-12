"use client";

import { useId, useState } from "react";
import { inputClasses } from "@/components/admin/profile-fields";
import { deleteWeekItem, saveWeekItem, setWeekItemHidden } from "@/app/admin/this-week/actions";
import {
  WEEK_ITEM_LOCATION_MAX,
  WEEK_ITEM_TEXT_MAX,
  formatWeekItemWhen,
  type WeekItem,
} from "@/lib/content/week-items";

/** A published article an item can link to. */
export interface ArticleOption {
  title: string;
  href: string;
}

type LinkMode = "none" | "article" | "outside";

const buttonPrimary =
  "inline-flex min-h-10 items-center rounded-full bg-brand px-5 text-sm font-semibold text-brand-foreground hover:opacity-90";
const buttonQuiet =
  "inline-flex min-h-10 items-center rounded-full border border-border px-4 text-sm font-semibold text-muted hover:border-brand hover:text-brand";

/** Add or edit one item. The link is either an article on the site or an outside URL. */
export function WeekItemForm({
  item,
  articles,
  onCancel,
}: {
  item?: WeekItem;
  articles: ArticleOption[];
  onCancel?: () => void;
}) {
  const uid = useId();
  const [text, setText] = useState(item?.text ?? "");
  const startMode: LinkMode = !item?.url
    ? "none"
    : articles.some((a) => a.href === item.url)
      ? "article"
      : "outside";
  const [mode, setMode] = useState<LinkMode>(startMode);
  const [articleHref, setArticleHref] = useState(startMode === "article" ? item!.url! : "");
  const [outsideUrl, setOutsideUrl] = useState(startMode === "outside" ? item!.url! : "");
  const url = mode === "article" ? articleHref : mode === "outside" ? outsideUrl : "";
  const left = WEEK_ITEM_TEXT_MAX - text.length;

  return (
    <form action={saveWeekItem} className="grid gap-4 sm:grid-cols-[11rem_9rem_1fr]">
      {item && <input type="hidden" name="id" value={item.id} />}
      <input type="hidden" name="url" value={url} />

      <div>
        <label htmlFor={`${uid}-date`} className="text-sm font-semibold">
          Date
        </label>
        <input
          id={`${uid}-date`}
          name="date"
          type="date"
          required
          defaultValue={item?.date}
          className={`mt-1.5 ${inputClasses}`}
        />
      </div>
      <div>
        <label htmlFor={`${uid}-time`} className="text-sm font-semibold">
          Time <span className="font-normal text-muted">(optional)</span>
        </label>
        <input
          id={`${uid}-time`}
          name="time"
          type="time"
          defaultValue={item?.time ?? ""}
          className={`mt-1.5 ${inputClasses}`}
        />
      </div>
      <div className="sm:col-span-1">
        <label htmlFor={`${uid}-location`} className="text-sm font-semibold">
          Location <span className="font-normal text-muted">(optional)</span>
        </label>
        <input
          id={`${uid}-location`}
          name="location"
          type="text"
          maxLength={WEEK_ITEM_LOCATION_MAX}
          defaultValue={item?.location ?? ""}
          placeholder="Tahlequah City Hall"
          className={`mt-1.5 ${inputClasses}`}
        />
      </div>

      <div className="sm:col-span-3">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={`${uid}-text`} className="text-sm font-semibold">
            Text
          </label>
          <span
            id={`${uid}-count`}
            className={`text-xs tabular-nums ${left <= 10 ? "font-semibold text-accent" : "text-muted"}`}
          >
            {text.length}/{WEEK_ITEM_TEXT_MAX}
          </span>
        </div>
        <input
          id={`${uid}-text`}
          name="text"
          type="text"
          required
          maxLength={WEEK_ITEM_TEXT_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-describedby={`${uid}-count`}
          placeholder="Health insurance sign-up deadline for Jan. 1 coverage"
          className={`mt-1.5 ${inputClasses}`}
        />
      </div>

      <fieldset className="sm:col-span-3">
        <legend className="text-sm font-semibold">
          Link <span className="font-normal text-muted">(optional)</span>
        </legend>
        <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {(
            [
              ["none", "No link"],
              ["article", "An article on the site"],
              ["outside", "Outside link"],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="inline-flex min-h-8 items-center gap-2">
              <input
                type="radio"
                name={`${uid}-mode`}
                checked={mode === value}
                onChange={() => setMode(value)}
              />
              {label}
            </label>
          ))}
        </div>
        {mode === "article" && (
          <select
            aria-label="Article"
            required
            value={articleHref}
            onChange={(e) => setArticleHref(e.target.value)}
            className={`mt-2 ${inputClasses}`}
          >
            <option value="">Choose an article…</option>
            {articles.map((a) => (
              <option key={a.href} value={a.href}>
                {a.title}
              </option>
            ))}
          </select>
        )}
        {mode === "outside" && (
          <input
            aria-label="Outside link"
            type="text"
            inputMode="url"
            required
            value={outsideUrl}
            onChange={(e) => setOutsideUrl(e.target.value)}
            placeholder="https://…"
            className={`mt-2 ${inputClasses}`}
          />
        )}
      </fieldset>

      <div className="flex flex-wrap gap-3 sm:col-span-3">
        <button type="submit" className={buttonPrimary}>
          {item ? "Save changes" : "Add event"}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className={buttonQuiet}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

/** One item in the newsroom list: what it says, and Edit / Hide / Delete. */
export function WeekItemRow({
  item,
  status,
  articles,
}: {
  item: WeekItem;
  status: { label: string; tone: string };
  articles: ArticleOption[];
}) {
  const [editing, setEditing] = useState(false);

  return (
    <li className="rounded-2xl border border-border bg-surface p-5">
      <p className={`text-xs font-semibold uppercase tracking-wide ${status.tone}`}>{status.label}</p>
      {editing ? (
        <div className="mt-4">
          <WeekItemForm item={item} articles={articles} onCancel={() => setEditing(false)} />
        </div>
      ) : (
        <>
          <p className={`mt-2 text-sm leading-snug ${item.hidden ? "text-muted" : ""}`}>
            <span className="font-semibold">{formatWeekItemWhen(item)}</span> — {item.text}
          </p>
          {(item.location || item.url) && (
            <p className="mt-1 text-xs text-muted">
              {item.location}
              {item.location && item.url && " · "}
              {item.url && (
                <a href={item.url} target="_blank" rel="noopener noreferrer" className="underline">
                  {item.url}
                </a>
              )}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => setEditing(true)} className={buttonQuiet}>
              Edit
            </button>
            <form action={setWeekItemHidden}>
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="hidden" value={String(!item.hidden)} />
              <button type="submit" className={buttonQuiet}>
                {item.hidden ? "Show on homepage" : "Hide"}
              </button>
            </form>
            <form
              action={deleteWeekItem}
              onSubmit={(e) => {
                if (!window.confirm(`Delete "${item.text}"? This can't be undone. To take it off the homepage but keep it, use Hide instead.`)) {
                  e.preventDefault();
                }
              }}
            >
              <input type="hidden" name="id" value={item.id} />
              <button
                type="submit"
                className="inline-flex min-h-10 items-center rounded-full border border-border px-4 text-sm font-semibold text-muted hover:border-red-500 hover:text-red-600"
              >
                Delete
              </button>
            </form>
          </div>
        </>
      )}
    </li>
  );
}
