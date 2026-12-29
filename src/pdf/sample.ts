import { canvasBlob, makeCanvas, pdfLib } from "@/lib/helpers";
import { samplePdf } from "@/lib/sample-files";

/** The sample agreement, with a page to fill in and a scanned page. */
export async function sampleDoc(): Promise<File> {
  const L = await pdfLib(), d = await L.PDFDocument.load(await (await samplePdf()).arrayBuffer());
  const b = await d.embedFont(L.StandardFonts.HelveticaBold), t = await d.embedFont(L.StandardFonts.Helvetica), ink = L.rgb(0.1, 0.18, 0.14);
  const p = d.addPage([595, 842]), f = d.getForm();
  p.drawRectangle({ x: 0, y: 812, width: 595, height: 30, color: L.rgb(0.18, 0.5, 0.33) });
  p.drawText("Your details", { x: 56, y: 730, size: 28, font: b, color: ink });
  const look = { borderWidth: 0.75, borderColor: L.rgb(0.45, 0.5, 0.55), backgroundColor: L.rgb(0.965, 0.975, 1) };
  for (const [i, n] of ["Full name", "College", "Email"].entries()) {
    p.drawText(n, { x: 56, y: 682 - i * 46, size: 12, font: t, color: ink });
    const x = f.createTextField(n);
    x.addToPage(p, { x: 180, y: 674 - i * 46, width: 320, height: 24, font: t, ...look });
    x.setFontSize(12);
  }
  p.drawText("Team", { x: 56, y: 544, size: 12, font: t, color: ink });
  const s = f.createDropdown("Team");
  s.setOptions(["Web", "Design", "Support"]);
  s.addToPage(p, { x: 180, y: 536, width: 160, height: 24, font: t, ...look });
  s.setFontSize(12);
  for (const [i, n] of ["I have read the terms", "Send me a copy"].entries()) {
    f.createCheckBox(n).addToPage(p, { x: 56, y: 480 - i * 30, width: 14, height: 14, ...look });
    p.drawText(n, { x: 80, y: 483 - i * 30, size: 12, font: t, color: ink });
  }
  const { canvas, ctx: c } = makeCanvas(1240, 1754);
  c.fillStyle = "#f7f3e8";
  c.fillRect(0, 0, 1240, 1754);
  c.translate(620, 877);
  c.rotate(-0.004);
  c.translate(-620, -877);
  c.fillStyle = "#23211d";
  c.font = "700 58px Georgia, serif";
  c.fillText("Notes from the first meeting", 120, 210);
  c.font = "33px Georgia, serif";
  ["This page is a scan, so its words are only a picture.", "Kitnuvo can read it and make it searchable.", "", "The first project is a new page for visitors.", "Priya will share the designs on Monday.", "The laptop number is 4471 and stays in the office."].forEach((l, i) => c.fillText(l, 120, 320 + i * 62));
  d.addPage([595, 842]).drawImage(await d.embedJpg(await (await canvasBlob(canvas, "image/jpeg", 0.85)).arrayBuffer()), { x: 0, y: 0, width: 595, height: 842 });
  return new File([(await d.save()) as BlobPart], "agreement.pdf", { type: "application/pdf" });
}
