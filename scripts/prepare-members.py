"""Extract the supplied registers into private, reviewable import data.

PDF serial numbers are LM numbers, as confirmed by the association owner.
Install scripts/import-requirements.txt; output is deliberately gitignored.
"""
import argparse
import csv
import json
import re
from collections import Counter
from pathlib import Path

from openpyxl import load_workbook
from pypdf import PdfReader


def phone(value):
    digits = re.sub(r"\D", "", str(value or ""))
    if digits.startswith("00"):
        digits = digits[2:]
    if digits.startswith("630") and len(digits) == 13:
        digits = "63" + digits[3:]
    if len(digits) == 10:
        digits = "91" + digits
    return "+" + digits if 8 <= len(digits) <= 15 else ""


def placeholder(name):
    return re.sub(r"[^a-z]", "", name.lower()) in ("", "mrx", "mrxx", "xxxxx", "xxx", "unknown")


def prepare(pdf_path, workbook_path, output):
    members = {}
    for page_no, page in enumerate(PdfReader(pdf_path).pages, 1):
        text = page.extract_text().replace("\r", " ")
        starts = list(re.finditer(r"(?m)^\s*(\d{1,3})\s+(\d{2}-[A-Za-z]{3}-\d{2})\s+", text))
        for i, match in enumerate(starts):
            serial = int(match[1])
            raw = text[match.end():starts[i + 1].start() if i + 1 < len(starts) else len(text)]
            amount = re.search(r"(\d+\.\d{2})\b", raw)
            if not amount:
                raise ValueError(f"No membership fee for PDF serial {serial}")
            detail = re.sub(r"\s+", " ", raw[:amount.start()]).strip()
            batch = re.search(r"Batch\s*(?:No)?\s*:?\s*((?:19|20)\d{2})\b", detail, re.I)
            batch_start = re.search(r"\bBatch\b", detail, re.I)
            name = detail[:batch_start.start()].strip() if batch_start else detail
            phones = re.findall(r"(?<!\d)(?:\+91[ -]?)?[6-9]\d{9}(?!\d)", detail)
            emails = re.findall(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}", detail)
            key = f"LM-{serial}"
            if key in members:
                raise ValueError(f"Duplicate PDF serial {serial}")
            members[key] = {
                "membershipNumber": key, "name": name,
                "batchyear": int(batch[1]) if batch else None,
                "phone": phone(phones[0]) if len(phones) == 1 else "",
                "email": emails[0] if emails else "", "address": "",
                "membershipDate": __import__("datetime").datetime.strptime(match[2], "%d-%b-%y").date().isoformat(),
                "membershipFee": float(amount[1]), "offlineEventPayments": [],
                "sources": [{"file": Path(pdf_path).name, "page": page_no, "serial": serial, "raw": detail}],
            }
    if sorted(int(k[3:]) for k in members) != list(range(1, 607)):
        raise ValueError("Expected every PDF serial from 1 through 606 exactly once")

    workbook = load_workbook(workbook_path, data_only=True)
    for sheet in workbook:
        for row_no, row in enumerate(sheet.values, 1):
            if row_no <= 2 or not isinstance(row[2], (int, float)):
                continue
            number = f"LM-{int(row[2])}"
            name = " ".join(str(v).strip() for v in row[3:6] if v)
            member = members.setdefault(number, {"membershipNumber": number, "sources": [], "offlineEventPayments": []})
            # Explicit LM register enriches PDF rows; the event sheet can fill gaps.
            is_membership = sheet.title.startswith("Lifetime")
            values = {"name": name, "batchyear": int(row[6]) if row[6] else None,
                      "phone": phone(row[7]), "email": str(row[8] or "").strip(), "address": str(row[9] or "").strip()}
            for field, value in values.items():
                if value and (is_membership or not member.get(field)):
                    member[field] = value
            source = {"file": Path(workbook_path).name, "sheet": sheet.title, "row": row_no,
                      "receiptNumber": str(row[1]), "date": row[0].date().isoformat(),
                      "membershipFee": row[13] or 0, "eventFee": row[14] or 0}
            member["sources"].append(source)
            if is_membership:
                member["membershipDate"] = source["date"]
                member["membershipFee"] = float(row[13] or 0)
            if row[14]:
                member["offlineEventPayments"].append({"eventId": "grand-reunion-2027", "amount": float(row[14]),
                    "date": source["date"], "receiptNumber": source["receiptNumber"], "sourceSheet": sheet.title})

    records = sorted(members.values(), key=lambda m: int(m["membershipNumber"][3:]))
    counts = Counter()
    for member in records:
        for field in ("name", "phone", "email", "address"):
            member.setdefault(field, "")
        member.setdefault("batchyear", None)
        issues = []
        if placeholder(member["name"]):
            issues.append("missing_name")
        if not member["phone"]:
            issues.append("missing_phone")
        member["claimEnabled"] = not issues
        member["issues"] = issues
        counts.update(issues)
    if [int(m["membershipNumber"][3:]) for m in records] != list(range(1, 649)):
        raise ValueError("Expected complete LM-1 through LM-648 register")
    report = {"total": len(records), "claimReady": sum(m["claimEnabled"] for m in records),
              "needsDetails": sum(not m["claimEnabled"] for m in records), **dict(counts),
              "offlineEventPayments": [{"membershipNumber": m["membershipNumber"], **p} for m in records for p in m["offlineEventPayments"]]}
    output.mkdir(parents=True, exist_ok=True)
    (output / "members.json").write_text(json.dumps({"schemaVersion": 1, "members": records}, indent=2))
    (output / "import-report.json").write_text(json.dumps(report, indent=2))
    with (output / "members-review.csv").open("w", newline="") as f:
        fields = ["membershipNumber", "name", "batchyear", "phone", "email", "claimEnabled", "issues"]
        writer = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        writer.writerows({**m, "issues": "; ".join(m["issues"])} for m in records)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--pdf", required=True)
    parser.add_argument("--workbook", required=True)
    parser.add_argument("--output", type=Path, default=Path("private-data"))
    args = parser.parse_args()
    prepare(args.pdf, args.workbook, args.output)
