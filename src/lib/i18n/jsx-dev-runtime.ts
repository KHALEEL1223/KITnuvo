import * as D from "react/jsx-dev-runtime";
import { active } from "./core";
import { fix } from "./jsx-runtime";
export type { JSX } from "react";
export const Fragment = D.Fragment;
type Dev = (t: unknown, p: Record<string, unknown>, ...r: unknown[]) => unknown;
export const jsxDEV: Dev = (t, p, ...r) => (D as unknown as { jsxDEV: Dev }).jsxDEV(t, active() ? fix(t, p) : p, ...r);
