import { norm } from "../../../lib/crm/relations";
import { commands as agents, type Agent } from "./attention";

// Preserve everything before the command, including earlier mentions.
export function assistantCommand(text: string) {
  for (const match of text.matchAll(/(?:^|\s)@(\S+)/gu)) {
    const token = match[1].toLowerCase();
    const agent = agents.find((a) => a.toLowerCase() === token);
    if (agent)
      return {
        agent,
        draft: text.slice(0, match.index).trimEnd(),
        question: text.slice(match.index + match[0].length).trim(),
      };
  }
}
export function unfinishedCommand(text: string): boolean {
  return [...text.matchAll(/(?:^|\s)@(\S*)/gu)].some((m) =>
    agents.some(
      (agent: Agent) =>
        agent.toLowerCase().startsWith(m[1].toLowerCase()) &&
        m[1].length < agent.length,
    ),
  );
}
export function promiseIn(text: string) {
  const words = " " + norm(text).replaceAll("-", " ") + " ";
  if (
    /\b(khong|dung|da|huy|chua)\s+(the |can |phai |se )?(gui|goi|hen|kiem tra|bao lai)\b/.test(
      words,
    )
  )
    return false;
  return (
    /\b(se|hen|hom nay|sang|trua|chieu|toi nay|mai|tuan sau|lat nua|\d{1,2}h\d{0,2})\b/.test(
      words,
    ) &&
    /\b(gui|goi|lien he|phan hoi|bao lai|kiem tra|chuyen|giao|tra loi|cap nhat|gap|den|trao doi)\b/.test(
      words,
    )
  );
}
export function reminderTime(local: string, now: number) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(local)) return;
  const date = Date.parse(local + ":00+07:00");
  if (
    !Number.isFinite(date) ||
    date <= now ||
    new Date(date + 7 * 3600000).toISOString().slice(0, 16) !== local
  )
    return;
  return new Date(date).toISOString();
}

export function reviewRisks(
  text: string,
  files: string[],
  linked: string[],
  drawing?: number,
  obsolete = false,
) {
  const source = [text, ...files].join(" ");
  const words = norm(source).replaceAll("-", " ");
  const warnings: string[] = [];
  if (
    /\b(noi bo|khong gui khach|chi luu hanh|gia von|luong nhan vien|mat khau|ma xac thuc|loi nhuan|bao mat)\b/.test(
      words,
    )
  )
    warnings.push(
      "Có nội dung có thể dành riêng cho nội bộ. Kiểm tra và loại bỏ trước khi gửi.",
    );
  const codes =
    source.toUpperCase().match(/\b(?:KH|TN|CH|BG|DH|ĐH)-\d+\b/gu) ?? [];
  if (codes.some((code) => !linked.includes(code)))
    warnings.push(
      "Có mã hồ sơ chưa đối chiếu được với cuộc trò chuyện này. Kiểm tra lại khách và công trình.",
    );
  const version = [...words.matchAll(/\b(?:v|phien ban)\s*(\d+)\b/g)];
  if (obsolete || (drawing && version.some((m) => Number(m[1]) < drawing)))
    warnings.push(
      "Có thể đang dùng bản vẽ cũ. Đối chiếu bản hiện hành" +
        (drawing ? " v" + drawing : "") +
        " với kỹ thuật.",
    );
  else if (files.length || version.length)
    warnings.push(
      "Kiểm tra đúng tệp, phiên bản và quyền chia sẻ. Chưa kiểm tra nội dung tệp.",
    );
  return warnings;
}
