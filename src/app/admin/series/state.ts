/** Series form state. Kept out of `actions.ts`, which may only export async
 *  functions under `"use server"`. */
export interface SeriesFormState {
  ok: boolean;
  message: string;
  errors: Record<string, string>;
  /** The slug as saved, so the form's link follows a URL change. */
  slug?: string;
}

export const initialSeriesFormState: SeriesFormState = { ok: true, message: "", errors: {} };
