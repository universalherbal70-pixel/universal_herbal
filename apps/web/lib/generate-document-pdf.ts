import { PageSizes, PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";

const [width, height] = PageSizes.A4;
const margin = 48;
const textWidth = width - margin * 2;
const forest = rgb(0.07, 0.23, 0.17);
const ink = rgb(0.13, 0.19, 0.16);
const muted = rgb(0.34, 0.40, 0.37);
const line = rgb(0.84, 0.88, 0.85);

type DocumentDraft = {
  filename: string;
  title: string;
  heading: string;
  organization: string;
  recipient?: string;
  date: string;
  sections: { heading: string; text: string }[];
};

function nativeText(font: PDFFont, text: string) {
  try {
    font.encodeText(text);
    return true;
  } catch {
    return false;
  }
}

export async function generateDocumentPdf(draft: DocumentDraft): Promise<File> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  pdf.setTitle(draft.title);
  pdf.setAuthor(draft.organization);

  let canvas: HTMLCanvasElement | undefined;
  function getCanvas() {
    canvas ??= document.createElement("canvas");
    return canvas;
  }

  function measure(text: string, font: PDFFont, size: number) {
    if (nativeText(font, text)) return font.widthOfTextAtSize(text, size);
    const context = getCanvas().getContext("2d");
    if (!context) throw new Error("This browser could not render all document characters.");
    context.font = `${font === bold ? "bold " : ""}${size}px sans-serif`;
    return context.measureText(text).width;
  }

  function wrap(text: string, font: PDFFont, size: number) {
    const lines: string[] = [];
    for (const paragraph of text.replace(/\r/g, "").split("\n")) {
      let current = "";
      for (const word of paragraph.trim().split(/\s+/)) {
        const combined = current ? `${current} ${word}` : word;
        if (measure(combined, font, size) <= textWidth) {
          current = combined;
          continue;
        }
        if (current) lines.push(current);
        current = "";
        for (const char of word) {
          if (current && measure(current + char, font, size) > textWidth) {
            lines.push(current);
            current = "";
          }
          current += char;
        }
      }
      lines.push(current);
    }
    return lines;
  }

  function addPage() {
    const page = pdf.addPage(PageSizes.A4);
    page.drawRectangle({ x: 0, y: height - 8, width, height: 8, color: forest });
    return page;
  }

  let page = addPage();
  let y = height - 52;

  async function draw(text: string, size: number, font: PDFFont, color = ink) {
    if (!text) return;
    if (nativeText(font, text)) {
      page.drawText(text, { x: margin, y, size, font, color });
      return;
    }
    const canvas = getCanvas();
    const imageWidth = Math.ceil(measure(text, font, size)) + 2;
    const imageHeight = Math.ceil(size * 1.65);
    const scale = 3;
    canvas.width = imageWidth * scale;
    canvas.height = imageHeight * scale;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser could not render all document characters.");
    context.scale(scale, scale);
    context.font = `${font === bold ? "bold " : ""}${size}px sans-serif`;
    context.fillStyle = `rgb(${Math.round(color.red * 255)}, ${Math.round(color.green * 255)}, ${Math.round(color.blue * 255)})`;
    context.fillText(text, 0, size * 1.2);
    const image = await pdf.embedPng(canvas.toDataURL("image/png"));
    page.drawImage(image, { x: margin, y: y + size * 1.2 - imageHeight, width: imageWidth, height: imageHeight });
  }

  async function block(text: string, size: number, font: PDFFont, color = ink) {
    for (const textLine of wrap(text, font, size)) {
      if (y - size < margin + 10) {
        page = addPage();
        y = height - 52;
      }
      y -= size;
      await draw(textLine, size, font, color);
      y -= size * 0.45;
    }
  }

  await block(draft.organization, 11, bold, forest);
  y -= 15;
  await block(draft.heading.toUpperCase(), 10, bold, muted);
  await block(draft.title, 27, bold, forest);
  if (draft.recipient) await block(`Prepared for ${draft.recipient}`, 11, regular, muted);
  await block(draft.date, 11, regular, muted);
  y -= 10;
  page.drawLine({ start: { x: margin, y }, end: { x: width - margin, y }, thickness: 1, color: line });
  y -= 24;

  for (const section of draft.sections) {
    if (y < margin + 55) {
      page = addPage();
      y = height - 52;
    }
    await block(section.heading, 13, bold, forest);
    y -= 3;
    await block(section.text, 11, regular);
    y -= 17;
  }

  const pages = pdf.getPages();
  pages.forEach((current, index) => {
    current.drawLine({ start: { x: margin, y: 40 }, end: { x: width - margin, y: 40 }, thickness: 1, color: line });
    current.drawText(`Page ${index + 1} of ${pages.length}`, { x: margin, y: 24, size: 9, font: regular, color: muted });
  });

  const bytes = new Uint8Array(await pdf.save());
  return new File([bytes], `${draft.filename}.pdf`, { type: "application/pdf" });
}
