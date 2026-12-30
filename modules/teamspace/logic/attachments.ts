import { type Attachment, fileSchema } from "./people-data";
export async function metadata(file: File): Promise<Attachment> {
  if (!file.size || file.size > 10485760)
    throw Error("Tệp trống hoặc vượt 10 MB.");
  const ext = file.name.split(".").pop()?.toLowerCase();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const starts = (...n: number[]) => n.every((x, i) => bytes[i] === x);
  const valid =
    ext === "pdf"
      ? starts(37, 80, 68, 70, 45)
      : ext === "png"
        ? starts(137, 80, 78, 71, 13, 10, 26, 10)
        : ext === "jpg" || ext === "jpeg"
          ? starts(255, 216, 255)
          : (ext === "xlsx" || ext === "docx") &&
            starts(80, 75, 3, 4) &&
            new TextDecoder()
              .decode(bytes)
              .includes(
                ext === "xlsx" ? "xl/workbook.xml" : "word/document.xml",
              );
  if (!valid)
    throw Error(
      "Tệp khác định dạng đã chọn. Dùng PDF, DOCX, XLSX, PNG hoặc JPG.",
    );
  const digest = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
  return fileSchema.parse({
    ext,
    size: bytes.length,
    digest,
    key: crypto.randomUUID(),
  });
}
