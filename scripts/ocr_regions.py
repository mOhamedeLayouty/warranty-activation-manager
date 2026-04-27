#!/usr/bin/env python3

import json
import os
import re
import subprocess
import sys
import tempfile

from PIL import Image, ImageFilter, ImageOps


ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩"
WESTERN_DIGITS = "0123456789"
ID_DIGIT_WHITELIST = WESTERN_DIGITS + ARABIC_DIGITS
PLATE_LETTER_WHITELIST = "ابتثجحخدذرزسشصضطظعغفقكلمنهويأةئى" + "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
ADDRESS_HINTS = ["ش", "شارع", "الهرم", "الجيزة", "الجيزه", "طالبيه", "الطالبية", "حدائق", "الأهرام", "الاهرام"]
HEADING_HINTS = [
    "جمهورية", "مصر", "العربية", "وزارة", "الداخلية", "ادارة", "إدارة", "مرور", "وحده", "وحدة",
    "بطاقة", "تحقيق", "الشخصية", "رخصة", "تسيير", "ملاكي", "ملاكى", "ممثل", "خدمة", "العملاء",
    "شركة", "اوتو", "ايجيبت", "التجاره", "التجارة", "سارية", "حتى", "نهاية", "الترخيص", "تاريخ", "التحرير",
]


ID_FRONT_BOXES = {
    "textblock": (0.420, 0.160, 0.990, 0.680),
    "id_number": (0.458, 0.724, 0.934, 0.834),
}

ID_BACK_BOXES = {
    "id_number": (0.468, 0.137, 0.754, 0.216),
    "job_title": (0.545, 0.205, 0.744, 0.287),
    "company_name": (0.470, 0.285, 0.744, 0.360),
}

CARD_FRONT_BOXES = {
    "plate": (0.090, 0.165, 0.565, 0.365),
    "name": (0.400, 0.240, 0.960, 0.430),
    "address": (0.400, 0.468, 0.936, 0.590),
}

CARD_BACK_BOXES = {
    "chassis": (0.565, 0.205, 0.870, 0.320),
    "engine": (0.565, 0.305, 0.870, 0.425),
}


def normalize_digits(value: str) -> str:
    mapping = {a: str(i) for i, a in enumerate(ARABIC_DIGITS)}
    return "".join(mapping.get(ch, ch) for ch in str(value or ""))


def unique(values):
    seen = set()
    result = []
    for value in values:
        value = str(value or "").strip()
        if not value or value in seen:
            continue
        seen.add(value)
        result.append(value)
    return result


def clean_lines(text: str):
    return [
        normalize_digits(line).replace("\\", " ").replace("_", " ").strip(" ;:,.|[]{}()")
        for line in str(text or "").splitlines()
        if line.strip()
    ]


def crop_rel(img: Image.Image, box):
    w, h = img.size
    x1, y1, x2, y2 = box
    return img.crop((int(w * x1), int(h * y1), int(w * x2), int(h * y2)))


def prep_text(img: Image.Image, scale: int = 3, threshold: int | None = None) -> Image.Image:
    gray = ImageOps.autocontrast(img.convert("L"))
    gray = gray.resize((gray.width * scale, gray.height * scale))
    gray = gray.filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.SHARPEN)
    if threshold is not None:
        gray = gray.point(lambda p: 255 if p > threshold else 0)
    return gray


def prep_digits(img: Image.Image, scale: int = 6, threshold: int = 150) -> Image.Image:
    gray = ImageOps.autocontrast(img.convert("L"))
    gray = gray.resize((gray.width * scale, gray.height * scale))
    gray = gray.filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.SHARPEN).filter(ImageFilter.SHARPEN)
    return gray.point(lambda p: 255 if p > threshold else 0)


def ocr_image(img: Image.Image, lang: str = "ara+eng", psm: int = 6, whitelist: str = "") -> str:
    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as temp:
        temp_path = temp.name
    try:
        img.save(temp_path)
        cmd = ["tesseract", temp_path, "stdout", "-l", lang, "--psm", str(psm)]
        if whitelist:
            cmd.extend(["-c", f"tessedit_char_whitelist={whitelist}"])
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=20)
        return proc.stdout.strip()
    finally:
        try:
            os.unlink(temp_path)
        except OSError:
            pass


def clean_arabic_field(value: str, keep_dash: bool = False) -> str:
    text = normalize_digits(value or "")
    if keep_dash:
        text = re.sub(r"[^\u0600-\u06FF0-9\- ]+", " ", text)
    else:
        text = re.sub(r"[^\u0600-\u06FF ]+", " ", text)
    text = re.sub(r"\s+", " ", text).strip(" -")
    return text


def clean_address_line(value: str) -> str:
    line = clean_arabic_field(value, keep_dash=True)
    line = re.sub(r"\b\d+\b", " ", line)
    line = re.sub(r"\s+", " ", line).strip(" -")
    return line


def choose_name(parts):
    cleaned = [clean_arabic_field(part) for part in parts if clean_arabic_field(part)]
    return " ".join(cleaned).strip()


def choose_address(lines):
    cleaned = [clean_address_line(line) for line in lines if clean_address_line(line)]
    return " - ".join(unique(cleaned[:2])).strip()


def pick_best_name_candidate(candidates):
    cleaned = unique([clean_arabic_field(candidate) for candidate in candidates if clean_arabic_field(candidate)])
    ranked = sorted(cleaned, key=lambda value: ((len(re.findall(r"[\u0600-\u06FF]{2,}", value)), len(value))), reverse=True)
    return ranked[0] if ranked else ""


def pick_best_address_candidate(candidates):
    cleaned = unique([clean_address_line(candidate) for candidate in candidates if clean_address_line(candidate)])
    ranked = sorted(cleaned, key=len, reverse=True)
    return ranked[0] if ranked else ""


def digit_candidates_from_texts(texts):
    candidates = []
    for text in texts:
        normalized = normalize_digits(text)
        digits = re.sub(r"[^\d]", "", normalized)
        if digits:
            candidates.append(digits)
        candidates.extend(re.findall(r"[23]?\d{5,16}", normalized))

    def score(value: str):
        weight = len(value)
        if re.fullmatch(r"[23]\d{13}", value):
            weight += 100
        elif 12 <= len(value) <= 15:
            weight += 20
        return weight

    return unique(sorted(candidates, key=score, reverse=True))


def detect_card_region(img: Image.Image) -> Image.Image:
    gray = img.convert("L")
    w, h = gray.size
    row_start = int(h * 0.28)
    row_hits = []
    for y in range(row_start, h):
        bright = sum(1 for x in range(w) if gray.getpixel((x, y)) > 175)
        if bright > w * 0.23:
            row_hits.append(y)
    if not row_hits:
        bbox = ImageOps.autocontrast(gray).point(lambda p: 255 if p > 150 else 0).getbbox()
        return img.crop(bbox) if bbox else img.copy()
    y1 = max(0, min(row_hits) - 25)
    y2 = min(h, max(row_hits) + 25)
    col_hits = []
    for x in range(w):
        bright = sum(1 for y in range(y1, y2) if gray.getpixel((x, y)) > 175)
        if bright > (y2 - y1) * 0.24:
            col_hits.append(x)
    if not col_hits:
        return img.crop((0, y1, w, y2))
    x1 = max(0, min(col_hits) - 20)
    x2 = min(w, max(col_hits) + 20)
    return img.crop((x1, y1, x2, y2))


def choose_name_and_address(text: str):
    lines = clean_lines(text)
    name_lines = []
    address_lines = []
    for line in lines:
        words = re.findall(r"[\u0600-\u06FF]{2,}", line)
        if not words:
            continue
        if any(hint in line for hint in ADDRESS_HINTS) or line.startswith("ش"):
            address_lines.append(line)
            continue
        if any(hint in line for hint in HEADING_HINTS):
            continue
        name_lines.append(line)
    return choose_name(name_lines[:2]), choose_address(address_lines[:2])


def parse_vehicle_numbers(texts):
    candidates = [normalize_digits(text or "").upper() for text in texts]
    joined = "\n".join(candidates)
    chassis = ""
    engine = ""
    for line in clean_lines(joined):
        if "شاسيه" in line:
            match = re.search(r"\b\d{8,17}\b", line)
            if match:
                chassis = match.group(0)
        if "موتور" in line:
            match = re.search(r"\b[A-Z]{1,4}\d{3,8}\b", line)
            if match:
                engine = match.group(0)
    if not chassis:
        found = re.findall(r"\b\d{8,17}\b", joined)
        if found:
            chassis = max(found, key=len)
    if not engine:
        found = re.findall(r"\b[A-Z]{1,4}\d{3,8}\b", joined)
        if found:
            engine = max(found, key=len)
    return chassis, engine


def extract_plate_boxes(img: Image.Image):
    gray = img.convert("L")
    top = int(img.height * 0.15)
    bottom = int(img.height * 0.90)
    groups = []
    current = None
    for x in range(img.width):
        dark = sum(1 for y in range(top, bottom) if gray.getpixel((x, y)) < 175)
        if dark > (bottom - top) * 0.45:
            if current is None:
                current = [x, x]
            else:
                current[1] = x
        elif current:
            groups.append(tuple(current))
            current = None
    if current:
        groups.append(tuple(current))
    lines = [(start + end) // 2 for start, end in groups if end - start <= 10]
    if len(lines) < 4:
        return []
    chars = []
    for left, right in zip(lines[:-1], lines[1:]):
        if right - left < 20:
            continue
        crop = img.crop((left + 2, top, right - 2, bottom))
        chars.append(crop)
    return chars


def plate_candidates(img: Image.Image):
    whole_text = ocr_image(prep_text(img, 4), lang="ara+eng", psm=6)
    box_texts = []
    for box in extract_plate_boxes(img):
        digit_text = ocr_image(prep_digits(box, 8, 170), lang="eng+ara", psm=10, whitelist=ID_DIGIT_WHITELIST)
        letter_text = ocr_image(prep_text(box, 8, 180), lang="ara+eng", psm=10, whitelist=PLATE_LETTER_WHITELIST)
        merged = normalize_digits(f"{digit_text} {letter_text}")
        merged = "".join(re.findall(r"[\u0600-\u06FF0-9A-Z]", merged))
        if merged:
            box_texts.append(merged)
    digits = "".join(re.findall(r"\d+", " ".join(box_texts)))
    letters = "".join(re.findall(r"[\u0600-\u06FFA-Z]+", " ".join(box_texts)))
    candidates = []
    if digits or letters:
        candidates.append(" ".join(part for part in [digits, letters] if part))
    if whole_text:
        normalized = normalize_digits(whole_text)
        digits = "".join(re.findall(r"\d+", normalized))
        letters = "".join(re.findall(r"[\u0600-\u06FFA-Z]+", normalized))
        if digits or letters:
            candidates.append(" ".join(part for part in [digits, letters] if part))
    return {
        "wholeText": whole_text,
        "boxText": " ".join(box_texts),
        "candidates": unique(candidates),
    }


def run(doc_type: str, src_path: str):
    img = ImageOps.exif_transpose(Image.open(src_path)).convert("RGB")
    regions = {}
    field_candidates = {}

    if doc_type == "national_id_front":
        textblock = crop_rel(img, ID_FRONT_BOXES["textblock"])
        text_variants = [
            ocr_image(prep_text(textblock, 4), lang="ara+eng", psm=6),
            ocr_image(prep_text(textblock, 5), lang="ara+eng", psm=11),
        ]
        digits_crop = crop_rel(img, ID_FRONT_BOXES["id_number"])
        digit_texts = [
            ocr_image(prep_digits(digits_crop, 8, 160), lang="eng+ara", psm=7, whitelist=ID_DIGIT_WHITELIST),
            ocr_image(prep_digits(digits_crop, 8, 185), lang="eng+ara", psm=13, whitelist=ID_DIGIT_WHITELIST),
            ocr_image(prep_text(digits_crop, 7, 185), lang="eng+ara", psm=7, whitelist=ID_DIGIT_WHITELIST),
        ]
        name, address = choose_name_and_address("\n".join(text_variants))
        regions["textblock"] = {"texts": text_variants}
        regions["id_number"] = {"candidates": digit_candidates_from_texts(digit_texts)}
        if name:
            field_candidates.setdefault("customerNameAr", []).append(name)
        if address:
            field_candidates.setdefault("customerAddressAr", []).append(address)
        field_candidates.setdefault("nationalId", []).extend(regions["id_number"]["candidates"])

    elif doc_type == "national_id_back":
        number_crop = crop_rel(img, ID_BACK_BOXES["id_number"])
        digit_texts = [
            ocr_image(prep_digits(number_crop, 8, 155), lang="eng+ara", psm=7, whitelist=ID_DIGIT_WHITELIST + "/"),
            ocr_image(prep_digits(number_crop, 7, 180), lang="eng+ara", psm=13, whitelist=ID_DIGIT_WHITELIST + "/"),
            ocr_image(prep_text(number_crop, 6, 185), lang="eng+ara", psm=7, whitelist=ID_DIGIT_WHITELIST + "/"),
        ]
        job_title_text = ocr_image(prep_text(crop_rel(img, ID_BACK_BOXES["job_title"]), 5, 185), lang="ara", psm=7)
        company_name_text = ocr_image(prep_text(crop_rel(img, ID_BACK_BOXES["company_name"]), 5, 185), lang="ara", psm=7)
        job_title = clean_arabic_field(job_title_text)
        company_name = clean_arabic_field(company_name_text)
        regions["id_number"] = {"candidates": digit_candidates_from_texts(digit_texts)}
        regions["job_title"] = {"text": job_title_text}
        regions["company_name"] = {"text": company_name_text}
        field_candidates.setdefault("nationalId", []).extend(regions["id_number"]["candidates"])
        if job_title:
            field_candidates.setdefault("jobTitleAr", []).append(job_title)
        if company_name:
            field_candidates.setdefault("companyNameAr", []).append(company_name)

    elif doc_type == "car_license_front":
        card = detect_card_region(img)
        plate_crop = crop_rel(card, CARD_FRONT_BOXES["plate"])
        name_crop = crop_rel(card, CARD_FRONT_BOXES["name"])
        address_crop = crop_rel(card, CARD_FRONT_BOXES["address"])
        plate = plate_candidates(plate_crop)
        name_variants = [
            ocr_image(prep_text(name_crop, 3), lang="ara", psm=7),
            ocr_image(prep_text(name_crop, 3), lang="ara+eng", psm=6),
            ocr_image(prep_text(name_crop, 4), lang="ara+eng", psm=11),
        ]
        address_variants = [
            ocr_image(prep_text(address_crop, 3), lang="ara+eng", psm=6),
            ocr_image(prep_text(address_crop, 4), lang="ara+eng", psm=11),
        ]
        name_candidates = [choose_name_and_address(text)[0] or choose_name([text]) for text in name_variants]
        address_candidates = [choose_name_and_address(text)[1] or choose_address([text]) for text in address_variants]
        name = pick_best_name_candidate(name_candidates)
        address = pick_best_address_candidate(address_candidates)
        regions["card"] = {"size": list(card.size)}
        regions["name"] = {"texts": name_variants}
        regions["address"] = {"texts": address_variants}
        regions["plate"] = plate
        if name:
            field_candidates.setdefault("licenseOwnerNameAr", []).append(name)
            field_candidates.setdefault("customerNameAr", []).append(name)
        if address:
            field_candidates.setdefault("licenseAddressAr", []).append(address)
            field_candidates.setdefault("customerAddressAr", []).append(address)
        field_candidates.setdefault("plateNumber", []).extend(plate["candidates"])

    elif doc_type == "car_license_back":
        card = detect_card_region(img)
        chassis_crop = crop_rel(card, CARD_BACK_BOXES["chassis"])
        engine_crop = crop_rel(card, CARD_BACK_BOXES["engine"])
        chassis_texts = [
            ocr_image(prep_text(chassis_crop, 3), lang="eng+ara", psm=6),
            ocr_image(prep_text(chassis_crop, 4), lang="eng", psm=7, whitelist=WESTERN_DIGITS),
        ]
        engine_texts = [
            ocr_image(prep_text(engine_crop, 3), lang="eng+ara", psm=6),
            ocr_image(prep_text(engine_crop, 4), lang="eng", psm=7, whitelist="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"),
        ]
        vehicle_text = "\n".join(chassis_texts + engine_texts)
        chassis, engine = parse_vehicle_numbers([vehicle_text])
        regions["card"] = {"size": list(card.size)}
        regions["chassis"] = {"texts": chassis_texts}
        regions["engine"] = {"texts": engine_texts}
        if chassis:
            field_candidates.setdefault("chassisNumber", []).append(chassis)
            field_candidates.setdefault("vin", []).append(chassis)
        if engine:
            field_candidates.setdefault("engineNumber", []).append(engine)

    return {"regions": regions, "fieldCandidates": {k: unique(v) for k, v in field_candidates.items()}}


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print(json.dumps({"error": "usage: ocr_regions.py <doc_type> <src_path>"}))
        sys.exit(1)
    result = run(sys.argv[1], sys.argv[2])
    print(json.dumps(result, ensure_ascii=False))
