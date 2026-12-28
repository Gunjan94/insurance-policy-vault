#!/usr/bin/env python3
"""Regenerates the PDF (prose and table), DOCX and TXT policy fixtures used by the Playwright tests.

Standard library only. The wording is fictitious. Run: npm run fixtures
"""
import pathlib
import zipfile

OUT = pathlib.Path(__file__).resolve().parent.parent / "e2e" / "fixtures"

TRAVEL = """Aerolink Annual Travel Shield
Policy name: Annual Travel Shield
Insurer: Aerolink General Insurance Ltd
Policy number: AL-ATS-204518

Benefits
Emergency medical expenses overseas: up to S$300,000 per insured person
Trip cancellation: up to S$5,000 per trip
Baggage and personal belongings: up to S$2,500
Flight delay: S$80 for every 6 hours of delay, up to S$400

Waiting periods
Waiting period for trip cancellation cover: 7 days after purchase

Not covered
- Adventure sports such as skiing or bungee jumping
- Travel against medical advice
- War, terrorism or civil unrest

Policy dates
Policy period: 2026-03-01 to 2027-02-28
Renewal date: 2027-02-28
"""

HEALTH = """Lotus Basic Hospital Cover
Policy name: Basic Hospital Cover
Insurer: Lotus Health Insurance Pte Ltd
Policy number: LT-BH-771203

Coverage limits
Annual limit: S$500,000 per policy year
Hospital room and board: up to S$250 per day
Surgery: up to S$15,000 per procedure

Waiting periods
Waiting period for pre-existing conditions: 36 months
Waiting period for maternity: 10 months

Exclusions
- Cosmetic surgery
- Experimental treatment
- Self-inflicted injury

Renewal
Renewal date: 15 June 2027
Grace period: 30 days after the premium due date.
"""

# Tab-separated cells are drawn in two columns, as a benefit schedule table is in a real PDF.
TABLE = """Gold Travel and Health Policy - Policy Schedule
Benefit\tLimit
Annual Limit\tS$100,000
Baggage\tS$3,000
Trip cancellation\tS$5,000
Waiting period\t30 days
Maternity waiting period\t10 months
Renewal date\t1 Mar 2027
Pre-existing conditions\tNot covered
"""

LIFE = """Pinewood Term Life 10
Policy name: Term Life 10
Insurer: Pinewood Life Assurance Co. Ltd
Policy number: PW-TL-990812

Benefits
Death benefit: S$300,000 payable to the nominated beneficiary.
Critical illness benefit: up to S$100,000 as an accelerated payment.

Waiting periods
Suicide exclusion period: 12 months from the policy start date.

Exclusions
- Suicide within 12 months of the policy start date
- Death while committing a criminal act

Policy dates
Policy period: 01/04/2026 to 31/03/2036
Next premium due date: 01/04/2027
"""


def pdf_escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def make_pdf(text: str) -> bytes:
    lines = text.split("\n")
    per_page = 48
    pages = [lines[i : i + per_page] for i in range(0, len(lines), per_page)]
    objects = []  # index i holds object number i + 1

    def add(body: bytes) -> int:
        objects.append(body)
        return len(objects)

    font_id = add(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
    # Reserve ids: pages tree is added after the page objects, so build placeholders first.
    pages_id = len(objects) + 1 + 2 * len(pages)
    page_ids = []
    for page_lines in pages:
        stream_parts = []
        y = 800
        for line in page_lines:
            for column, cell in enumerate(line.split("\t")):
                if cell.strip():
                    stream_parts.append(f"BT /F1 11 Tf {50 + 270 * column} {y} Td ({pdf_escape(cell)}) Tj ET")
            y -= 15
        stream = "\n".join(stream_parts).encode("latin-1")
        content_id = add(b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream")
        page_id = add(
            f"<< /Type /Page /Parent {pages_id} 0 R /MediaBox [0 0 595 842] "
            f"/Resources << /Font << /F1 {font_id} 0 R >> >> /Contents {content_id} 0 R >>".encode()
        )
        page_ids.append(page_id)
    kids = " ".join(f"{pid} 0 R" for pid in page_ids)
    assert add(f"<< /Type /Pages /Kids [{kids}] /Count {len(page_ids)} >>".encode()) == pages_id
    catalog_id = add(f"<< /Type /Catalog /Pages {pages_id} 0 R >>".encode())

    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for index, body in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{index} 0 obj\n".encode() + body + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n".encode()
    out += b"0000000000 65535 f \n"
    for offset in offsets:
        out += f"{offset:010d} 00000 n \n".encode()
    out += f"trailer\n<< /Size {len(objects) + 1} /Root {catalog_id} 0 R >>\nstartxref\n".encode()
    out += f"{xref}\n%%EOF\n".encode()
    return bytes(out)


def xml_escape(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def make_docx(path: pathlib.Path, text: str) -> None:
    paragraphs = "".join(
        f'<w:p><w:r><w:t xml:space="preserve">{xml_escape(line)}</w:t></w:r></w:p>' for line in text.split("\n")
    )
    document = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        f"<w:body>{paragraphs}</w:body></w:document>"
    )
    content_types = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/word/document.xml" '
        'ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
        "</Types>"
    )
    rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" '
        'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
        'Target="word/document.xml"/></Relationships>'
    )
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", content_types)
        archive.writestr("_rels/.rels", rels)
        archive.writestr("word/document.xml", document)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "travel-policy.pdf").write_bytes(make_pdf(TRAVEL))
    (OUT / "table-policy.pdf").write_bytes(make_pdf(TABLE))
    make_docx(OUT / "health-policy.docx", HEALTH)
    (OUT / "life-policy.txt").write_text(LIFE, encoding="utf-8")
    print("Wrote fixtures to", OUT)


if __name__ == "__main__":
    main()
