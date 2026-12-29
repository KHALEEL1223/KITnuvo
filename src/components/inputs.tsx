"use client";

import { AnimatePresence, motion, Reorder } from "motion/react";
import { Camera, FileText, GripVertical, Mic, Square, Upload, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { formatBytes, readText } from "@/lib/helpers";
import { dur, ease } from "@/lib/motion";
import type { FileItem, InputSpec, Item, OptionField, Options } from "@/lib/types";
import { Button, Input, Label, Range, Select, Toggle, cx, inputCls } from "./ui";

function Thumb({ f }: { f: FileItem }) {
  const url = useMemo(() => (f.blob.type.startsWith("image/") ? URL.createObjectURL(f.blob) : null), [f.blob]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className="size-10 rounded-lg object-cover" />
  ) : (
    <span className="grid size-10 place-items-center rounded-lg bg-surface text-[10px] font-bold uppercase text-muted">{f.name.split(".").pop()?.slice(0, 4)}</span>
  );
}

function Recorder({ onDone }: { onDone: (f: FileItem) => void }) {
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    if (!rec) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [rec]);
  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: r.mimeType || "audio/webm" });
        onDone({ kind: "file", blob, name: `recording-${new Date().toLocaleTimeString().replace(/\W/g, "")}.webm` });
        setRec(null);
      };
      r.start();
      setSecs(0);
      setRec(r);
    } catch {
      toast.error("Microphone permission was blocked.");
    }
  };
  return rec ? (
    <Button variant="danger" onClick={() => rec.stop()}>
      <Square className="size-3.5 fill-current" /> Stop · {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}
    </Button>
  ) : (
    <Button variant="soft" onClick={start}>
      <Mic className="size-4" /> Record
    </Button>
  );
}

export function InputArea({ spec, items, setItems }: { spec: InputSpec; items: Item[]; setItems: (i: Item[]) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  if (spec.kind === "none") return null;

  if (spec.kind === "text") {
    const value = items.find((i) => i.kind === "text")?.text ?? "";
    return (
      <div>
        <div className="relative">
          <textarea
            value={value}
            onChange={(e) => setItems([{ kind: "text", text: e.target.value }])}
            placeholder={spec.placeholder}
            rows={9}
            data-dropzone
            spellCheck={false}
            className={cx(inputCls, "h-auto min-h-48 resize-y py-3 leading-relaxed")}
            onDragOver={(e) => e.preventDefault()}
            onDrop={async (e) => {
              const f = e.dataTransfer.files[0];
              if (f) {
                e.preventDefault();
                e.stopPropagation();
                setItems([{ kind: "text", text: await readText(f), name: f.name }]);
              }
            }}
          />
          <span className="tabular pointer-events-none absolute bottom-2 right-3 text-[11px] text-muted">
            {value.split(/\s+/).filter(Boolean).length} words · {value.length} chars
          </span>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <input ref={fileRef} type="file" accept=".txt,.md,.csv,.json,.sql,.log,text/*" hidden onChange={async (e) => e.target.files?.[0] && setItems([{ kind: "text", text: await readText(e.target.files[0]), name: e.target.files[0].name }])} />
          <Button size="sm" variant="soft" onClick={() => fileRef.current?.click()}>
            <FileText className="size-3.5" /> Open text file
          </Button>
          {spec.sample && (
            <Button size="sm" variant="ghost" onClick={() => setItems([{ kind: "text", text: spec.sample! }])}>
              Try a sample
            </Button>
          )}
          {value && (
            <Button size="sm" variant="ghost" onClick={() => setItems([])}>
              Clear
            </Button>
          )}
        </div>
      </div>
    );
  }

  const files = items.filter((i): i is FileItem => i.kind === "file");
  const add = (list: FileList | File[]) => {
    const fs = [...list].map((f) => ({ kind: "file" as const, blob: f, name: f.name }));
    if (!fs.length) return;
    setItems(spec.multiple ? [...files, ...fs] : [fs[0]]);
  };
  return (
    <div className="space-y-3">
      <input ref={fileRef} type="file" accept={spec.accept} multiple={spec.multiple} hidden onChange={(e) => (e.target.files && add(e.target.files), (e.target.value = ""))} />
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => (e.target.files && add(e.target.files), (e.target.value = ""))} />
      <motion.button
        type="button"
        data-dropzone
        onClick={() => fileRef.current?.click()}
        onDragOver={(e) => (e.preventDefault(), e.stopPropagation(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOver(false);
          add(e.dataTransfer.files);
        }}
        animate={{ scale: over ? 1.01 : 1 }}
        transition={{ duration: dur.fast, ease }}
        className={cx(
          "flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-4 text-center transition-colors",
          files.length ? "py-5" : "py-12",
          over ? "border-brand-500 bg-brand-500/10" : "border-line hover:border-brand-400/60 hover:bg-surface",
        )}
      >
        <span className="grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-cyan-glow text-white shadow-lg shadow-brand-500/30">
          <Upload className="size-5" />
        </span>
        <span className="font-medium">{files.length ? (spec.multiple ? "Add more files" : "Replace file") : `Drop ${spec.label ?? "files"} here`}</span>
        <span className="text-xs text-muted">or click to browse · paste with Ctrl+V · stays on your device</span>
      </motion.button>
      {(spec.camera || spec.record) && (
        <div className="flex flex-wrap gap-2">
          {spec.camera && (
            <Button size="sm" variant="soft" onClick={() => camRef.current?.click()}>
              <Camera className="size-3.5" /> Use camera
            </Button>
          )}
          {spec.record && <Recorder onDone={(f) => setItems([f])} />}
        </div>
      )}
      {files.length > 0 && (
        <Reorder.Group axis="y" values={files} onReorder={(v) => setItems(v)} className="space-y-1.5">
          <AnimatePresence initial={false}>
            {files.map((f) => (
              <Reorder.Item key={f.name + f.blob.size + (f.blob as File).lastModified} value={f} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: dur.base, ease }} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2 pr-3">
                {spec.multiple && files.length > 1 && <GripVertical className="size-4 shrink-0 cursor-grab text-muted" />}
                <Thumb f={f} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium" translate="no">{f.name}</div>
                  <div className="tabular text-xs text-muted">{formatBytes(f.blob.size)}</div>
                </div>
                <button aria-label={`Remove ${f.name}`} onClick={() => setItems(files.filter((x) => x !== f))} className="rounded-lg p-1 text-muted hover:bg-[var(--line)] hover:text-fg">
                  <X className="size-4" />
                </button>
              </Reorder.Item>
            ))}
          </AnimatePresence>
        </Reorder.Group>
      )}
      {spec.multiple && files.length > 1 && <p className="text-xs text-muted">Drag to reorder.</p>}
    </div>
  );
}

/** A size in KB with a KB / MB switch. Any number is allowed. */
function SizeField({ label, value, onChange, picks = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 25000] }: { label: string; value: number; onChange: (kb: number) => void; picks?: number[] }) {
  const [unit, setUnit] = useState<"KB" | "MB">(value >= 1000 ? "MB" : "KB");
  const shown = unit === "MB" ? +(value / 1000).toFixed(3) : value;
  const [draft, setDraft] = useState(String(shown));
  useEffect(() => {
    setDraft((d) => (Number(d) === shown ? d : String(shown)));
  }, [shown]);
  return (
    <div>
      <Label>{label}</Label>
      <div className="flex gap-1.5">
        <Input
          aria-label={label}
          inputMode="decimal"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            const n = Number(e.target.value);
            if (n > 0) onChange(unit === "MB" ? n * 1000 : n);
          }}
          className="tabular min-w-0 flex-1"
        />
        <div className="flex rounded-xl border border-line bg-surface p-0.5">
          {(["KB", "MB"] as const).map((u) => (
            <button key={u} type="button" aria-pressed={unit === u} onClick={() => (setUnit(u), Number(draft) > 0 && onChange(u === "MB" ? Number(draft) * 1000 : Number(draft)))} className={cx("rounded-lg px-2.5 text-xs font-semibold transition", unit === u ? "bg-brand-600 text-white" : "text-muted hover:text-fg")}>
              {u}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {picks.map((k) => (
          <button key={k} type="button" onClick={() => (setUnit(k >= 1000 ? "MB" : "KB"), onChange(k))} className={cx("rounded-lg border px-2 py-0.5 text-[11.5px] font-medium transition", value === k ? "border-brand-500 bg-brand-500/15 text-fg" : "border-line text-muted hover:text-fg")}>
            {k >= 1000 ? `${k / 1000} MB` : `${k} KB`}
          </button>
        ))}
      </div>
    </div>
  );
}

export function OptionsForm({ fields, values, onChange }: { fields: OptionField[]; values: Options; onChange: (v: Options) => void }) {
  const set = (k: string, v: string | number | boolean) => onChange({ ...values, [k]: v });
  // Hide options that don't apply to the current mode.
  const hidden = (f: OptionField) => (f.when ? !f.when.slice(1).includes(String(values[f.when[0]])) : (f.key === "percent" && values.by === "px") || ((f.key === "w" || f.key === "h") && values.by === "percent"));
  return (
    <div className="space-y-3.5">
      {fields
        .filter((f) => !hidden(f))
        .map((f) => {
          const v = values[f.key] ?? f.default;
          if (f.type === "select")
            return (
              <label key={f.key} className="block">
                <Label>{f.label}</Label>
                <Select value={String(v)} onChange={(x) => set(f.key, x)}>
                  {f.choices.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </Select>
              </label>
            );
          if (f.type === "toggle") return <Toggle key={f.key} label={f.label} hint={f.hint} checked={!!v} onChange={(x) => set(f.key, x)} />;
          if (f.type === "range") return <Range key={f.key} label={f.label} value={Number(v)} min={f.min} max={f.max} step={f.step} suffix={f.suffix} onChange={(x) => set(f.key, x)} />;
          if (f.type === "number")
            return (
              <label key={f.key} className="block">
                <Label>{f.label}</Label>
                <div className="relative">
                  <Input type="number" value={Number(v)} min={f.min} max={f.max} step={f.step} onChange={(e) => set(f.key, +e.target.value)} className="tabular pr-20" />
                  {f.suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">{f.suffix}</span>}
                </div>
              </label>
            );
          if (f.type === "size") return <SizeField key={f.key} label={f.label} value={Number(v)} picks={f.picks} onChange={(x) => set(f.key, x)} />;
          if (f.type === "color")
            return (
              <label key={f.key} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-[13px] font-medium text-muted">{f.label}</span>
                <span className="flex items-center gap-2 rounded-xl border border-line bg-[var(--glass-strong)] py-1 pl-1 pr-2.5 font-mono text-xs">
                  <input type="color" value={String(v)} onChange={(e) => set(f.key, e.target.value)} className="size-7 cursor-pointer rounded-lg border-0 bg-transparent p-0" />
                  {String(v)}
                </span>
              </label>
            );
          if (f.type === "area")
            return (
              <label key={f.key} className="block">
                <Label>{f.label}</Label>
                <textarea value={String(v)} rows={f.rows ?? 4} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} className={cx(inputCls, "h-auto resize-y py-2.5 leading-relaxed")} />
              </label>
            );
          return (
            <label key={f.key} className="block">
              <Label>{f.label}</Label>
              <Input value={String(v)} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />
            </label>
          );
        })}
    </div>
  );
}
