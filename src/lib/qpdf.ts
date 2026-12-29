// qpdf (WebAssembly): real PDF passwords and permissions.
type Q = { callMain(a: string[]): number; FS: { writeFile(p: string, d: Uint8Array): void; readFile(p: string): Uint8Array } };
type Make = (o: object) => Promise<Q>;
let maker: Promise<Make> | null = null;
const load = () =>
  (maker ??= new Promise<Make>((ok, no) => {
    const s = document.createElement("script");
    s.src = "/vendor/qpdf/qpdf.js";
    s.onload = () => ok((window as unknown as { Module: Make }).Module);
    s.onerror = () => ((maker = null), no(new Error("The PDF lock part couldn't load. Check your connection and try again.")));
    document.head.append(s);
  }));

export async function qpdf(input: Uint8Array, args: string[]): Promise<Uint8Array> {
  const make = await load(), log: string[] = [];
  const q = await make({ locateFile: () => "/vendor/qpdf/qpdf.wasm", noInitialRun: true, print: (s: string) => log.push(s), printErr: (s: string) => log.push(s) });
  q.FS.writeFile("/in.pdf", input);
  let code = 0;
  try {
    code = q.callMain([...args.map((a) => (a === "IN" ? "/in.pdf" : a === "OUT" ? "/out.pdf" : a))]);
  } catch (e) {
    code = (e as { status?: number }).status ?? 2;
  }
  const said = log.join("\n");
  if (/invalid password/i.test(said)) throw new Error("That password doesn't open this PDF.");
  if (code !== 0 && code !== 3) throw new Error(said.replace(/\/in\.pdf:?\s*/g, "").replace(/^qpdf:\s*/gm, "").trim() || (args.some((a) => a.startsWith("--password=")) ? "That password doesn't open this PDF." : "This PDF couldn't be processed. If it has a password, unlock it first."));
  return q.FS.readFile("/out.pdf");
}
