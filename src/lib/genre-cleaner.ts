const NOISE_PREFIX = /^(?:tag(?:\s+(?:phụ|tự thêm))?|thể loại|genre|cp)\s*[:：]\s*/i;

export function normalizeGenreKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLocaleLowerCase("vi")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function cleanCandidate(value: string): string | null {
  let tag = value
    .normalize("NFC")
    .replace(/[_]+/g, " ")
    .replace(/^[\s\-*•·▪◦]+/u, "")
    .replace(NOISE_PREFIX, "")
    .replace(/[“”‘’"'()[\]{}]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s.,:;!?…→]+|[\s.,:;!?…→]+$/gu, "")
    .trim();

  if (!tag) return null;
  const key = normalizeGenreKey(tag);
  if (/^(?:cp|tag tu them|tag phu|tac gia de tag)(?:\s|$)/.test(key)) return null;
  if (/de tui de tim|tac gia de tag|khong han la/.test(key)) return null;
  if (tag.length > 90 || tag.split(/\s+/).length > 12) return null;
  if (!/[\p{L}\p{N}]/u.test(tag)) return null;
  return tag;
}

export function cleanGenreTags(values: readonly (string | null | undefined)[]): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  for (const raw of values) {
    if (!raw) continue;
    const normalized = raw.normalize("NFKC");
    const hashParts = normalized.includes("#")
      ? normalized.split(/#(?=\S)/u).filter(Boolean)
      : [normalized];

    for (const hashPart of hashParts) {
      for (const part of hashPart.split(/[\r\n,;|，、；/]+/u)) {
        const candidate = cleanCandidate(part);
        if (!candidate) continue;
        const key = normalizeGenreKey(candidate);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        result.push(candidate);
      }
    }
  }

  return result;
}
