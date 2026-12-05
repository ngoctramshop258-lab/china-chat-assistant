import type { Tone } from "@cca/shared-types";

export interface ScenarioField {
  key: string;
  label: string;
  placeholder?: string;
  /** Có thể bỏ trống: phần [ ... ] chứa trường sẽ bị lược bỏ. */
  optional?: boolean;
  /** Giá trị mặc định khi bỏ trống. */
  default?: string;
}

export interface Template {
  vi: string;
  zh: string;
}

export interface Scenario {
  id: string;
  group: "price" | "product" | "shipping" | "after-sales";
  title: string;
  fields: ScenarioField[];
  /** Mẫu câu theo văn phong. Thiếu văn phong nào thì dùng "polite". */
  templates: Partial<Record<Tone, Template>> & { polite: Template };
  /** Câu hỏi bổ sung nên hỏi kèm. */
  followUps?: Template[];
}

/**
 * Mẫu câu viết sẵn và đã soát lại thủ công – chạy offline, không cần dịch vụ dịch.
 * Cú pháp {field} sẽ được thay bằng giá trị người dùng nhập (giữ nguyên số liệu/model).
 * Phần trong [ ... ] bị lược bỏ nếu có trường bên trong để trống.
 */
export const SCENARIOS: Scenario[] = [
  {
    id: "retail-price",
    group: "price",
    title: "Hỏi giá bán lẻ",
    fields: [{ key: "product", label: "Sản phẩm / mẫu", placeholder: "VD: mẫu màu đen", optional: true }],
    templates: {
      polite: { vi: "Xin chào, cho tôi hỏi {product} giá bao nhiêu ạ?", zh: "您好，请问{product}多少钱？" },
      friendly: { vi: "Chào shop, {product} giá bao nhiêu vậy?", zh: "亲，{product}多少钱呀？" },
      professional: { vi: "Xin báo giá bán lẻ của {product}.", zh: "请报一下{product}的零售价。" },
    },
  },
  {
    id: "wholesale-price",
    group: "price",
    title: "Hỏi giá sỉ",
    fields: [
      { key: "qty", label: "Số lượng", placeholder: "VD: 100" },
      { key: "unit", label: "Đơn vị (tiếng Trung)", placeholder: "个 / 件 / 套 / 台", default: "个" },
    ],
    templates: {
      polite: { vi: "Nếu tôi mua {qty} {unit} thì giá sỉ là bao nhiêu ạ?", zh: "如果我买{qty}{unit}，批发价是多少？" },
      friendly: { vi: "Shop ơi, lấy {qty} {unit} thì giá sỉ bao nhiêu?", zh: "亲，拿{qty}{unit}的话批发价多少呀？" },
      professional: { vi: "Vui lòng báo giá sỉ cho số lượng {qty} {unit}, kèm bảng giá theo các mức số lượng.", zh: "请报{qty}{unit}的批发价，并提供不同数量的阶梯价格表。" },
    },
    followUps: [{ vi: "Giá này đã bao gồm phí vận chuyển chưa?", zh: "这个价格包含运费吗？" }],
  },
  {
    id: "bargain",
    group: "price",
    title: "Mặc cả giá",
    fields: [
      { key: "qty", label: "Số lượng", placeholder: "VD: 50" },
      { key: "price", label: "Giá mong muốn (tệ)", placeholder: "VD: 35", optional: true },
    ],
    templates: {
      polite: { vi: "Tôi muốn mua {qty} chiếc, nếu mua số lượng này bạn có thể giảm giá thêm không?", zh: "我想买{qty}个，如果购买这个数量，您可以再给我优惠一些吗？" },
      friendly: { vi: "Shop ơi, mình lấy {qty} cái, bớt cho mình chút nhé?", zh: "亲，我要{qty}个，能再便宜一点吗？" },
      professional: { vi: "Với số lượng {qty} chiếc, mức giá {price} tệ/chiếc có được không?", zh: "按{qty}个的数量，{price}元一个可以吗？" },
      "hard-bargain": { vi: "Tôi lấy {qty} chiếc, giá {price} tệ/chiếc thì tôi đặt ngay. Shop khác báo giá thấp hơn bên bạn, mong bạn cân nhắc.", zh: "我要{qty}个，{price}元一个的话我马上下单。别家报价比您这边低，希望您考虑一下。" },
    },
    followUps: [{ vi: "Nếu đặt hàng lâu dài thì giá có tốt hơn không?", zh: "如果长期合作，价格能更优惠吗？" }],
  },
  {
    id: "moq",
    group: "price",
    title: "Hỏi số lượng tối thiểu",
    fields: [],
    templates: {
      polite: { vi: "Cho tôi hỏi số lượng đặt tối thiểu là bao nhiêu ạ?", zh: "请问最低起订量是多少？" },
      friendly: { vi: "Shop ơi, tối thiểu phải lấy bao nhiêu cái?", zh: "亲，最少要拿多少个？" },
      professional: { vi: "Xin cho biết MOQ và thời gian sản xuất tương ứng.", zh: "请告知起订量以及对应的生产周期。" },
    },
  },
  {
    id: "stock",
    group: "product",
    title: "Hỏi tồn kho",
    fields: [
      { key: "product", label: "Mẫu / màu / size", placeholder: "VD: màu trắng size L", optional: true },
      { key: "qty", label: "Số lượng cần", placeholder: "VD: 20", optional: true },
    ],
    templates: {
      polite: { vi: "Cho tôi hỏi {product} còn hàng không ạ?[ Tôi cần {qty} chiếc.]", zh: "请问{product}还有货吗？[我需要{qty}个。]" },
      friendly: { vi: "Shop ơi, {product} còn hàng không?[ Mình cần {qty} cái.]", zh: "亲，{product}还有货吗？[我要{qty}个。]" },
    },
    followUps: [{ vi: "Nếu đặt hôm nay thì khi nào gửi hàng?", zh: "今天下单的话什么时候发货？" }],
  },
  {
    id: "specs",
    group: "product",
    title: "Hỏi thông số sản phẩm",
    fields: [{ key: "model", label: "Model", placeholder: "VD: DS-2CD1043G0-I", optional: true }],
    templates: {
      polite: { vi: "Bạn có thể gửi cho tôi bảng thông số kỹ thuật chi tiết[ của {model}] không?", zh: "可以发一下[{model}的]详细技术参数吗？" },
      professional: { vi: "Vui lòng gửi thông số kỹ thuật, chứng nhận và sách hướng dẫn[ của model {model}].", zh: "请提供[{model}型号的]技术参数、认证证书和说明书。" },
    },
  },
  {
    id: "material",
    group: "product",
    title: "Hỏi vật liệu",
    fields: [],
    templates: {
      polite: { vi: "Cho tôi hỏi sản phẩm này làm bằng chất liệu gì ạ?", zh: "请问这款产品是什么材质的？" },
      professional: { vi: "Xin cho biết chất liệu cụ thể của từng bộ phận và có giấy kiểm định chất liệu không.", zh: "请告知各部件的具体材质，是否有材质检测报告？" },
    },
  },
  {
    id: "size",
    group: "product",
    title: "Hỏi kích thước",
    fields: [],
    templates: {
      polite: { vi: "Cho tôi hỏi kích thước cụ thể (dài × rộng × cao) và trọng lượng của sản phẩm ạ?", zh: "请问产品的具体尺寸（长×宽×高）和重量是多少？" },
    },
    followUps: [{ vi: "Kích thước và trọng lượng sau khi đóng gói là bao nhiêu?", zh: "包装后的尺寸和重量是多少？" }],
  },
  {
    id: "power",
    group: "product",
    title: "Hỏi công suất",
    fields: [],
    templates: {
      polite: { vi: "Cho tôi hỏi công suất định mức của sản phẩm này là bao nhiêu W ạ?", zh: "请问这款产品的额定功率是多少瓦？" },
    },
  },
  {
    id: "voltage",
    group: "product",
    title: "Hỏi điện áp",
    fields: [{ key: "voltage", label: "Điện áp", placeholder: "220V", default: "220V" }],
    templates: {
      polite: { vi: "Sản phẩm này có phiên bản điện áp {voltage} không? Có hỗ trợ tần số 50Hz không? Có phù hợp sử dụng tại Việt Nam không?", zh: "请问这款产品有{voltage}电压的版本吗？支持50Hz频率吗？适合越南使用吗？" },
      friendly: { vi: "Shop ơi, có bản {voltage} 50Hz không? Mình dùng ở Việt Nam.", zh: "亲，有{voltage} 50Hz的版本吗？我在越南使用。" },
    },
    followUps: [{ vi: "Phích cắm là loại nào? Có thể đổi sang phích cắm chuẩn châu Âu không?", zh: "插头是什么规格的？可以换成欧规插头吗？" }],
  },
  {
    id: "accessories",
    group: "product",
    title: "Hỏi phụ kiện đi kèm",
    fields: [],
    templates: {
      polite: { vi: "Cho tôi hỏi sản phẩm có kèm những phụ kiện gì ạ?", zh: "请问产品配有哪些配件？" },
    },
    followUps: [{ vi: "Có kèm sách hướng dẫn không?", zh: "有附带说明书吗？" }],
  },
  {
    id: "packaging",
    group: "shipping",
    title: "Hỏi đóng gói",
    fields: [],
    templates: {
      polite: { vi: "Hàng được đóng gói như thế nào ạ? Mỗi thùng bao nhiêu chiếc, kích thước và trọng lượng thùng là bao nhiêu?", zh: "请问产品是怎么包装的？一箱装多少个，外箱尺寸和重量是多少？" },
    },
    followUps: [{ vi: "Có thể đóng khung gỗ / gia cố thêm để chống vỡ không?", zh: "可以打木架或者加固包装防止破损吗？" }],
  },
  {
    id: "shipping",
    group: "shipping",
    title: "Hỏi vận chuyển",
    fields: [{ key: "address", label: "Nơi nhận (kho)", placeholder: "VD: 广州 / 凭祥", optional: true }],
    templates: {
      polite: { vi: "Phí vận chuyển[ đến {address}] là bao nhiêu ạ? Bạn gửi qua hãng chuyển phát nào?", zh: "请问[发到{address}的]运费是多少？用哪家快递发货？" },
    },
  },
  {
    id: "delivery-time",
    group: "shipping",
    title: "Hỏi thời gian giao hàng",
    fields: [],
    templates: {
      polite: { vi: "Nếu tôi đặt hôm nay thì khi nào bạn gửi hàng ạ?", zh: "如果我今天下单，什么时候可以发货？" },
      friendly: { vi: "Shop ơi, đặt hôm nay bao giờ gửi vậy?", zh: "亲，今天拍的话什么时候发货呀？" },
      professional: { vi: "Xin cho biết thời gian chuẩn bị hàng và thời gian vận chuyển dự kiến.", zh: "请告知备货时间以及预计的运输时间。" },
    },
    followUps: [{ vi: "Gửi hàng xong vui lòng gửi cho tôi mã vận đơn.", zh: "发货后请把快递单号发给我。" }],
  },
  {
    id: "warranty",
    group: "after-sales",
    title: "Hỏi bảo hành",
    fields: [],
    templates: {
      polite: { vi: "Cho tôi hỏi sản phẩm được bảo hành bao lâu và bảo hành như thế nào ạ?", zh: "请问产品保修多久？怎么保修？" },
      professional: { vi: "Xin cho biết chính sách bảo hành, thời hạn và cách xử lý khi hàng lỗi ở nước ngoài.", zh: "请说明保修政策、保修期限，以及产品在国外出现故障时的处理方式。" },
    },
  },
  {
    id: "complaint",
    group: "after-sales",
    title: "Khiếu nại sản phẩm",
    fields: [{ key: "problem", label: "Vấn đề (tiếng Trung nếu biết)", placeholder: "VD: 外壳破损 (vỏ bị vỡ)" }],
    templates: {
      polite: { vi: "Tôi đã nhận được hàng nhưng sản phẩm bị lỗi: {problem}. Tôi gửi ảnh/video kèm theo, mong bạn kiểm tra và hỗ trợ giúp tôi.", zh: "我已经收到货了，但是产品有问题：{problem}。我发了图片/视频，麻烦您核实一下并帮我处理。" },
      "firm-complaint": { vi: "Hàng tôi nhận bị lỗi: {problem}. Đây là lỗi chất lượng, không phải do tôi sử dụng. Đề nghị bạn đưa ra phương án xử lý (hoàn tiền hoặc đổi hàng) trong hôm nay.", zh: "我收到的货有问题：{problem}。这是质量问题，不是使用造成的。请您今天给出处理方案（退款或者换货）。" },
    },
  },
  {
    id: "refund",
    group: "after-sales",
    title: "Yêu cầu hoàn tiền",
    fields: [{ key: "reason", label: "Lý do (tiếng Trung nếu biết)", placeholder: "VD: 质量问题", optional: true }],
    templates: {
      polite: { vi: "Tôi muốn yêu cầu hoàn tiền[ vì lý do: {reason}]. Mong bạn hỗ trợ.", zh: "我想申请退款[，原因是{reason}]，麻烦您处理一下。" },
      "firm-complaint": { vi: "Tôi yêu cầu hoàn tiền toàn bộ[ vì lý do: {reason}]. Nếu không được giải quyết, tôi sẽ khiếu nại lên nền tảng.", zh: "我要求全额退款[，原因是{reason}]。如果得不到解决，我会向平台投诉。" },
    },
  },
  {
    id: "exchange",
    group: "after-sales",
    title: "Yêu cầu đổi sản phẩm",
    fields: [],
    templates: {
      polite: { vi: "Sản phẩm không đúng như mô tả, tôi muốn đổi sang sản phẩm khác. Phí gửi trả bên nào chịu ạ?", zh: "产品和描述不符，我想换货。退回的运费由哪方承担？" },
      "firm-complaint": { vi: "Sản phẩm không đúng mô tả, tôi yêu cầu đổi hàng và bên bạn chịu toàn bộ phí vận chuyển hai chiều.", zh: "产品与描述不符，我要求换货，来回运费由你们承担。" },
    },
  },
  {
    id: "missing-items",
    group: "after-sales",
    title: "Yêu cầu gửi bù hàng thiếu",
    fields: [
      { key: "ordered", label: "Số lượng đặt", placeholder: "VD: 50" },
      { key: "received", label: "Số lượng nhận", placeholder: "VD: 45" },
    ],
    templates: {
      polite: { vi: "Tôi đặt {ordered} chiếc nhưng chỉ nhận được {received} chiếc. Mong bạn kiểm tra và gửi bù giúp tôi.", zh: "我订了{ordered}个，但只收到了{received}个。麻烦您核实一下，帮我补发。" },
      "firm-complaint": { vi: "Tôi đặt {ordered} chiếc nhưng chỉ nhận được {received} chiếc, đã có ảnh mở hộp làm bằng chứng. Đề nghị gửi bù ngay hoặc hoàn tiền phần thiếu.", zh: "我订了{ordered}个，只收到{received}个，有开箱照片为证。请马上补发，或者退还少发部分的货款。" },
    },
  },
];

export const SCENARIO_GROUPS: Record<Scenario["group"], string> = {
  price: "Giá & số lượng",
  product: "Sản phẩm & thông số",
  shipping: "Đóng gói & vận chuyển",
  "after-sales": "Bảo hành & khiếu nại",
};

export const TONE_LABELS: Record<Tone, string> = {
  polite: "Lịch sự",
  friendly: "Thân thiện",
  professional: "Chuyên nghiệp",
  "hard-bargain": "Mặc cả mạnh",
  "firm-complaint": "Khiếu nại cứng rắn",
};
