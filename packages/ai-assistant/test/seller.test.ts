import { describe, expect, it } from "vitest";
import { SCENARIOS, buildSellerAssistMessages, composeMessage, parseAssistOutput, suggestScenarios } from "../src";

describe("Smart Seller Mode – mẫu câu offline", () => {
  it("có đủ 19 tình huống theo Phần 4", () => {
    expect(SCENARIOS).toHaveLength(19);
  });
  it("mặc cả 50 chiếc khớp ví dụ trong yêu cầu", () => {
    const r = composeMessage("bargain", "polite", { qty: "50" });
    expect(r.zh).toBe("我想买50个，如果购买这个数量，您可以再给我优惠一些吗？");
    expect(r.vi).toBe("Tôi muốn mua 50 chiếc, nếu mua số lượng này bạn có thể giảm giá thêm không?");
    expect(r.missing).toEqual([]);
  });
  it("hỏi điện áp 220V khớp ví dụ, kèm câu hỏi bổ sung", () => {
    const r = composeMessage("voltage", "polite", {});
    expect(r.zh).toBe("请问这款产品有220V电压的版本吗？支持50Hz频率吗？适合越南使用吗？");
    expect(r.followUps.length).toBeGreaterThan(0);
  });
  it("lược bỏ phần tùy chọn khi để trống, giữ nguyên khi có giá trị", () => {
    expect(composeMessage("specs", "polite", {}).zh).toBe("可以发一下详细技术参数吗？");
    expect(composeMessage("specs", "polite", { model: "DS-2CD1043G0-I" }).zh).toBe("可以发一下DS-2CD1043G0-I的详细技术参数吗？");
    expect(composeMessage("stock", "polite", {}).zh).toBe("请问还有货吗？");
  });
  it("báo thiếu trường bắt buộc", () => {
    expect(composeMessage("missing-items", "polite", { ordered: "50" }).missing).toEqual(["received"]);
  });
  it("văn phong không có sẵn => dùng lịch sự", () => {
    expect(composeMessage("moq", "hard-bargain").usedTone).toBe("polite");
  });
  it("mọi mẫu câu đều điền được (không còn {field} hay [ ])", () => {
    for (const s of SCENARIOS) {
      const vals = Object.fromEntries(s.fields.map((f) => [f.key, "X1"]));
      for (const tone of Object.keys(s.templates)) {
        const r = composeMessage(s.id, tone as never, vals);
        expect(r.zh).not.toMatch(/[{}\[\]]/);
        expect(r.vi).not.toMatch(/[{}\[\]]/);
      }
    }
  });
  it("gợi ý kịch bản từ câu tiếng Việt", () => {
    const s = suggestScenarios("Shop có loại 220V không?");
    expect(s[0]!.scenarioId).toBe("voltage");
    expect(s[0]!.values.voltage).toBe("220V");
    expect(suggestScenarios("Mua 50 chiếc có giảm giá không")[0]!.scenarioId).toBe("bargain");
    expect(suggestScenarios("hàng bị thiếu, gửi bù giúp")[0]!.scenarioId).toBe("missing-items");
  });
  it("AI prompt + đọc JSON trả về", () => {
    const msgs = buildSellerAssistMessages({ intentVi: "Shop có loại 220V không?", tone: "polite", history: [{ from: "seller", zh: "亲，在的" }] });
    expect(msgs[0]!.content).toMatch(/never send/i);
    expect(msgs).toHaveLength(3);
    const out = parseAssistOutput('```json\n{"zh":"有220V的吗？","vi":"Có loại 220V không?","followUps":[{"zh":"支持50Hz吗？","vi":"Có 50Hz không?"}]}\n```');
    expect(out.zh).toBe("有220V的吗？");
    expect(out.followUps).toHaveLength(1);
    expect(() => parseAssistOutput("xin lỗi")).toThrow();
  });
});
