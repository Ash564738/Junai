const INVALID_CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;
const UNICODE_SPACES = /[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g;

export function cleanSheetText(value: string): string {
  return value
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(UNICODE_SPACES, " ")
    .replace(INVALID_CONTROL_CHARACTERS, "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

export function cleanSheetCell(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const cleaned = cleanSheetText(String(value));
  return cleaned === "" ? null : cleaned;
}

export function parseSheetListCell(value: string | null): string[] {
  if (!value) return [];
  const items: string[] = [];
  let item = "";
  let quote: "'" | '"' | null = null;

  const pushItem = () => {
    const cleaned = cleanSheetText(item);
    if (cleaned) items.push(cleaned);
    item = "";
  };

  for (let index = 0; index < value.length; index++) {
    const character = value[index];
    if ((character === "'" || character === '"') && (quote === null || quote === character)) {
      if (quote === character && value[index + 1] === character) {
        item += character + character;
        index++;
      } else {
        quote = quote === character ? null : character;
        item += character;
      }
      continue;
    }
    if (quote === null && /[,;|，、；\n]/u.test(character)) {
      pushItem();
      continue;
    }
    item += character;
  }
  pushItem();
  return items;
}
