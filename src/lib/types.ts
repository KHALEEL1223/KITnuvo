// Core data model. Every tool takes Items in and gives Items out,
// which is what lets any tool be chained into a workflow.

export type TextItem = {
  kind: "text";
  text: string;
  name?: string;
  /** How the text should be shown. */
  format?: "plain" | "json" | "code" | "markdown";
  /** Optional rich view of the same result. */
  view?:
    | { type: "flashcards"; cards: { q: string; a: string }[] }
    | { type: "palette"; colors: string[] }
    | { type: "table"; head: string[]; rows: (string | number)[][] }
    | { type: "stats"; stats: { label: string; value: string }[] };
};

export type FileItem = { kind: "file"; blob: Blob; name: string };

export type Item = TextItem | FileItem;

/** `when: ["mode", "a", "b"]` shows the field only while options.mode is "a" or "b". */
export type OptionField = { when?: string[] } & (
  | { key: string; label: string; type: "select"; groups?: boolean; choices: { value: string; label: string }[]; default: string }
  | { key: string; label: string; type: "number"; min?: number; max?: number; step?: number; default: number; suffix?: string }
  | { key: string; label: string; type: "range"; min: number; max: number; step?: number; default: number; suffix?: string }
  | { key: string; label: string; type: "toggle"; default: boolean; hint?: string }
  /** File size in KB, with a KB/MB switch and quick picks. No upper limit. */
  | { key: string; label: string; type: "size"; default: number; picks?: number[] }
  | { key: string; label: string; type: "color"; default: string }
  | { key: string; label: string; type: "area"; default: string; placeholder?: string; rows?: number }
  | { key: string; label: string; type: "text"; default: string; placeholder?: string }
);

export type Options = Record<string, string | number | boolean>;

export type InputSpec =
  | { kind: "text"; placeholder?: string; sample?: string }
  | { kind: "files"; accept: string; multiple?: boolean; label?: string; record?: boolean; camera?: boolean }
  | { kind: "none" };

export type OutputKind = "text" | "image" | "pdf" | "audio" | "files";

export type RunContext = {
  /** Report progress 0..1 plus a short status line. */
  progress: (value: number, status?: string) => void;
  signal: AbortSignal;
};

export type Tool = {
  id: string;
  name: string;
  category: CategoryId;
  /** Also listed in these sections. */
  also?: CategoryId[];
  /** Shown on cards; one short sentence. */
  blurb: string;
  /** Extra words for search and plain-English requests. */
  keywords: string[];
  /** Generic tools declare input/output and a run(); app tools set `app` instead. */
  input?: InputSpec;
  output?: OutputKind;
  options?: OptionField[];
  /** Uses an on-device AI model that downloads once. */
  ai?: { model: string; size: string };
  /** Overrides the "Works with" label. */
  works?: string;
  /** Result refreshes by itself while typing or changing settings. On by default for quick text tools and calculators. */
  live?: boolean;
  badge?: "new" | "star" | "ai" | "india";
  /** Runs when the user presses Run (or a workflow reaches this step). */
  run?: (items: Item[], options: Options, ctx: RunContext) => Promise<Item[]>;
  /** Interactive mini-app (calculators, planners, testers). Lazy-loaded. */
  app?: () => Promise<{ default: React.ComponentType }>;
};

export type CategoryId =
  | "ai"
  | "voice"
  | "images"
  | "pdf"
  | "data"
  | "developer"
  | "text"
  | "design"
  | "files"
  | "utilities"
  | "business"
  | "social"
  | "security"
  | "media"
  | "video"
  | "audio"
  | "student";

/** `group` says which files go through together: one by one, one folder at a time, or all at once. */
export type Workflow = { id: string; name: string; steps: { toolId: string; options?: Options }[]; builtin?: boolean; blurb?: string; group?: "each" | "folder" | "all"; naming?: string };
