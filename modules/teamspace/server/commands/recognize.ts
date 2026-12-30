import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { metadata } from "../../logic/attachments";
import { reviewDraft } from "../../logic/insights";
export function windowsReader() {
  if (process.platform !== "win32" || !process.env.SystemRoot)
    throw Error("DISABLED");
  const dot = join(
    process.env.SystemRoot,
    "Microsoft.NET",
    "Framework64",
    "v4.0.30319",
  );
  const dir = mkdtempSync(join(tmpdir(), "vk-ocr-"));
  const exe = join(dir, "reader.exe");
  const namespaces = [
    "Data",
    "Storage",
    "Media",
    "Foundation",
    "Graphics",
    "Globalization",
  ];
  try {
    execFileSync(
      join(dot, "csc.exe"),
      [
        "/nologo",
        "/out:" + exe,
        "/r:" + join(dot, "System.Runtime.dll"),
        "/r:" + join(dot, "System.Runtime.WindowsRuntime.dll"),
        ...namespaces.map(
          (n) =>
            "/r:" +
            join(
              process.env.SystemRoot!,
              "System32",
              "WinMetadata",
              "Windows." + n + ".winmd",
            ),
        ),
        resolve("scripts/people-ocr.cs"),
      ],
      { windowsHide: true, timeout: 30000, stdio: "ignore" },
    );
  } catch {
    throw Error("DISABLED");
  }
  return {
    close() {
      try {
        unlinkSync(exe);
        rmdirSync(dir);
      } catch {
        /* Windows có thể vẫn giữ tệp thực thi */
      }
    },
    async read(bytes: Buffer, mime: string) {
      const ext = (
        {
          "image/png": "png",
          "image/jpeg": "jpg",
          "application/pdf": "pdf",
        } as Record<string, string>
      )[mime];
      if (!ext) throw Error("INVALID_INPUT");
      const file = new File([new Uint8Array(bytes)], "cv." + ext);
      await metadata(file);
      return new Promise<{
        language: string;
        pages: number;
        suggestions: ReturnType<typeof reviewDraft>;
      }>((done, fail) => {
        const proc = spawn(exe, [], {
          windowsHide: true,
          timeout: 30000,
          stdio: ["pipe", "pipe", "ignore"],
        });
        let text = "";
        proc.stdout.setEncoding("utf8");
        proc.stdout.on("data", (s: string) => {
          text += s;
          if (text.length > 65536) proc.kill();
        });
        proc.stdin.on("error", () => fail(Error("INVALID_INPUT")));
        proc.on("error", () => fail(Error("DISABLED")));
        proc.on("close", (status) => {
          const info = text.match(/^([a-zA-Z-]{2,16}) ([123])\r?\n/);
          if (status !== 0 || !info)
            return fail(
              Error(
                status === 4
                  ? "PAGES"
                  : status === 2
                    ? "DISABLED"
                    : "INVALID_INPUT",
              ),
            );
          done({
            language: info[1],
            pages: Number(info[2]),
            suggestions: reviewDraft(text.slice(info[0].length)),
          });
        });
        proc.stdin.end(bytes);
      });
    },
  };
}
