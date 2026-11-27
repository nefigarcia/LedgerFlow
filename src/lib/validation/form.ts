import { z } from "zod";

/**
 * Boolean from a FormData value. Unlike z.coerce.boolean() (which is
 * Boolean(value), so the string "false" becomes true), only true, "true",
 * "on" and "1" count as true; anything else, including a missing field, is false.
 */
export const formBoolean = z.preprocess(
  (v) => v === true || v === "true" || v === "on" || v === "1",
  z.boolean(),
);
