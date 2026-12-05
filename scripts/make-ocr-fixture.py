"""Tạo ảnh kiểm thử OCR tiếng Trung (giống ảnh thông số sản phẩm). Chạy: python3 scripts/make-ocr-fixture.py"""
import sys
from PIL import Image, ImageDraw, ImageFont

out = sys.argv[1] if len(sys.argv) > 1 else "tests/fixtures/ocr-spec.png"
font = ImageFont.truetype("/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc", 40)
lines = ["产品参数", "额定电压：220V", "额定功率：1500W", "型号：XR-500", "现货，今天下单明天发货"]
img = Image.new("RGB", (900, 70 * len(lines) + 40), "white")
d = ImageDraw.Draw(img)
for i, t in enumerate(lines):
    d.text((30, 25 + i * 70), t, fill="black", font=font)
img.save(out)
print(out)
