import type { GlossaryTerm } from "@cca/shared-types";
import { BUILTIN_TERMS } from "./builtin-terms";
import { CATEGORIES } from "./categories";

/** Bỏ dấu tiếng Việt để tìm kiếm không phân biệt dấu. */
export function foldVietnamese(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

/** id ổn định cho từ gốc để đồng bộ/ghi đè không bị nhân bản. */
export function builtinId(zh: string, category: string): string {
  return `builtin:${category}:${zh}`;
}

export function builtinTerms(): GlossaryTerm[] {
  const out: GlossaryTerm[] = [];
  for (const [category, rows] of Object.entries(BUILTIN_TERMS)) {
    for (const [zh, vi, explanation] of rows) {
      out.push({
        id: builtinId(zh, category),
        zh,
        vi,
        category,
        explanation,
        confirmed: true,
        favorite: false,
        origin: "builtin",
        createdAt: 0,
        updatedAt: 0,
        version: 0,
      });
    }
  }
  return out;
}

export interface TermMatch {
  term: GlossaryTerm;
  /** vị trí trong văn bản gốc */
  start: number;
  end: number;
}

export class Dictionary {
  private terms = new Map<string, GlossaryTerm>();

  constructor(terms: GlossaryTerm[] = builtinTerms()) {
    for (const t of terms) this.terms.set(t.id, t);
  }

  /** Gộp bản ghi của người dùng (sửa/xóa/thêm) lên trên từ điển gốc. */
  apply(overrides: GlossaryTerm[]) {
    for (const t of overrides) {
      if (t.deleted) this.terms.delete(t.id);
      else this.terms.set(t.id, t);
    }
  }

  all(): GlossaryTerm[] {
    return [...this.terms.values()];
  }

  get(id: string) {
    return this.terms.get(id);
  }

  categories() {
    return CATEGORIES.map((c) => ({ ...c, count: this.all().filter((t) => t.category === c.id).length }));
  }

  search(query: string, opts: { category?: string; favoritesOnly?: boolean; limit?: number } = {}): GlossaryTerm[] {
    const q = query.trim();
    const fq = foldVietnamese(q);
    const res: { t: GlossaryTerm; score: number }[] = [];
    for (const t of this.terms.values()) {
      if (opts.category && t.category !== opts.category) continue;
      if (opts.favoritesOnly && !t.favorite) continue;
      let score = 0;
      if (!q) score = 1;
      else if (t.zh === q) score = 100;
      else if (t.zh.includes(q)) score = 60 - (t.zh.length - q.length);
      else if (q.includes(t.zh)) score = 40;
      else {
        const fv = foldVietnamese(t.vi);
        if (fv === fq) score = 90;
        else if (fv.startsWith(fq)) score = 70;
        else if (fv.includes(fq)) score = 50;
      }
      if (score > 0) {
        if (t.origin === "user") score += 5;
        if (t.favorite) score += 3;
        res.push({ t, score });
      }
    }
    res.sort((a, b) => b.score - a.score || a.t.zh.length - b.t.zh.length);
    return res.slice(0, opts.limit ?? 50).map((r) => r.t);
  }

  /**
   * Tìm thuật ngữ xuất hiện trong văn bản tiếng Trung (khớp dài nhất trước, không chồng lấn).
   * Dùng để chú thích bản dịch và gửi glossary cho AI.
   */
  findInText(zhText: string): TermMatch[] {
    const sorted = this.all()
      .filter((t) => t.zh.length >= 2 || t.origin === "user")
      .sort((a, b) => b.zh.length - a.zh.length);
    const taken = new Array<boolean>(zhText.length).fill(false);
    const out: TermMatch[] = [];
    for (const term of sorted) {
      let from = 0;
      for (;;) {
        const i = zhText.indexOf(term.zh, from);
        if (i < 0) break;
        const end = i + term.zh.length;
        let free = true;
        for (let k = i; k < end; k++) if (taken[k]) free = false;
        if (free) {
          for (let k = i; k < end; k++) taken[k] = true;
          out.push({ term, start: i, end });
        }
        from = i + 1;
      }
    }
    return out.sort((a, b) => a.start - b.start);
  }
}
