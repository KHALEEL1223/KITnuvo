"use client";

// Privacy meter: watches every network call the page makes and counts bytes SENT.
// Your files are processed in the browser, so this should stay at 0 B.
import { useSyncExternalStore } from "react";
import { embedded, here, root } from "./bridge";

type Ev = { at: number; kind: "upload" | "download"; url: string; bytes: number; note: string };
type State = { uploaded: number; requests: number; modelBytes: number; events: Ev[] };

let state: State = { uploaded: 0, requests: 0, modelBytes: 0, events: [] };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const push = (e: Ev) => {
  state = { ...state, events: [e, ...state.events].slice(0, 60) };
};

function bodySize(body: unknown): number {
  if (body == null) return 0;
  if (typeof body === "string") return new Blob([body]).size;
  if (body instanceof Blob) return body.size;
  if (body instanceof ArrayBuffer) return body.byteLength;
  if (ArrayBuffer.isView(body)) return body.byteLength;
  if (body instanceof URLSearchParams) return body.toString().length;
  if (body instanceof FormData) {
    let n = 0;
    body.forEach((v) => (n += typeof v === "string" ? v.length : v.size));
    return n;
  }
  return 0;
}

function record(url: string, bytes: number, how: string) {
  if (embedded) root().kitPrivacy?.(url, bytes, how);
  state = { ...state, requests: state.requests + 1, uploaded: state.uploaded + bytes };
  if (bytes > 0) push({ at: Date.now(), kind: "upload", url, bytes, note: how });
  emit();
}

let installed = false;
export function installPrivacyMeter() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  here().kitPrivacy = record;
  here().kitModel = addModelDownload;
  const f = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!/^(data|blob):/.test(url)) record(url, bodySize(init?.body), "fetch");
    return f(input, init);
  };
  const send = XMLHttpRequest.prototype.send;
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest & { _u?: string }, m: string, u: string | URL, ...rest: unknown[]) {
    this._u = String(u);
    return (open as (...a: unknown[]) => void).call(this, m, u, ...rest);
  } as typeof open;
  XMLHttpRequest.prototype.send = function (this: XMLHttpRequest & { _u?: string }, body?: Document | XMLHttpRequestBodyInit | null) {
    record(this._u ?? "", body instanceof Document ? 0 : bodySize(body), "xhr");
    return send.call(this, body as XMLHttpRequestBodyInit);
  };
  if (navigator.sendBeacon) {
    const b = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url: string | URL, data?: BodyInit | null) => (record(String(url), bodySize(data), "beacon"), b(url, data));
  }
}

export function addModelDownload(bytes: number, note: string) {
  if (bytes <= 0) return;
  if (embedded) root().kitModel?.(bytes, note);
  state = { ...state, modelBytes: state.modelBytes + bytes };
  push({ at: Date.now(), kind: "download", url: "huggingface.co", bytes, note });
  emit();
}

export function usePrivacy() {
  return useSyncExternalStore(
    (fn) => (subs.add(fn), () => subs.delete(fn)),
    () => state,
    () => state,
  );
}
