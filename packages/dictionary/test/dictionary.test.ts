import { describe, expect, it } from "vitest";
import { CATEGORIES, Dictionary, builtinTerms, foldVietnamese } from "../src";

describe("Từ điển kỹ thuật thương mại", () => {
  const d = new Dictionary();
  it("đủ 12 nhóm, mỗi nhóm có thuật ngữ", () => {
    expect(CATEGORIES).toHaveLength(12);
    for (const c of d.categories()) expect(c.count).toBeGreaterThan(10);
  });
  it("không có thuật ngữ trùng id", () => {
    const ids = builtinTerms().map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("tra cứu tiếng Trung và tiếng Việt không dấu", () => {
    expect(d.search("坑距")[0]!.vi).toContain("tâm xả");
    expect(d.search("cong suat")[0]!.zh).toBe("功率");
    expect(foldVietnamese("Điện áp")).toBe("dien ap");
  });
  it("tìm thuật ngữ trong câu, ưu tiên cụm dài nhất", () => {
    const m = d.findInText("额定功率1500W，欧规插头，304不锈钢");
    const zh = m.map((x) => x.term.zh);
    expect(zh).toContain("额定功率");
    expect(zh).not.toContain("功率");
    expect(zh).toContain("欧规插头");
    expect(zh).toContain("304不锈钢");
  });
  it("người dùng sửa / xóa / thêm thuật ngữ", () => {
    const dd = new Dictionary();
    const t = dd.search("插头")[0]!;
    dd.apply([
      { ...t, vi: "phích cắm (đã xác nhận)", origin: "user", version: 1 },
      { id: "u1", zh: "防爆", vi: "chống cháy nổ", category: "electric-equipment", confirmed: true, favorite: true, origin: "user", createdAt: 1, updatedAt: 1, version: 1 },
    ]);
    expect(dd.get(t.id)!.vi).toBe("phích cắm (đã xác nhận)");
    expect(dd.search("chong chay no")[0]!.zh).toBe("防爆");
    expect(dd.search("", { favoritesOnly: true }).map((x) => x.id)).toEqual(["u1"]);
    dd.apply([{ ...dd.get("u1")!, deleted: true }]);
    expect(dd.get("u1")).toBeUndefined();
  });
});
