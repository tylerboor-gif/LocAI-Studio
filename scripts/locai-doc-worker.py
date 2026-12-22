#!/usr/bin/env python3
"""v6.8.8.9 session 3, Gate D1 — the document worker. Runs on Python 3.9 or later (macOS's own python3 is 3.9).

Reads and writes Word (.docx), PowerPoint (.pptx), Excel (.xlsx), Markdown and text files as numbered parts, for the
launcher's document service (scripts/locai-doc-service.mjs), which supervises it. Loopback HTTP only, a per-spawn token,
bounded bodies; Python at ~/locai-docs/.venv/bin/python with python-docx 1.2.0, python-pptx 1.0.2 and openpyxl 3.1.5
(checked at start: anything missing or another version is DOCS_NOT_INSTALLED).

A file is numbered parts (D1.2):
  Word   paragraphs of the body, and each table cell (its paragraphs joined by a line break), in reading order; and
         (v6.8.8.9 s9, 0.5) each section's header and footer paragraphs and cells and every text box's paragraphs, each
         marked by where it sits ("where": header, footer or text box, with its section): the first section's headers
         first, then the body, then its footers, then later sections' headers and footers, then text boxes;
  deck   per slide, each text box's paragraphs (in shape order, groups opened), each table cell, then the notes' paragraphs;
  sheet  per sheet, each cell that holds something: its value, or its formula as written ("=SUM(B2:B4)");
  text   Markdown and plain text: blocks separated by blank lines.

An edit changes text and nothing else (D1.4): a paragraph's new text goes into its first run (so its font and style stay)
and its other runs are emptied; styles, layout, pictures and every other part are untouched. A formula is written as a
formula and never evaluated. A sheet holding charts or pictures is refused, because openpyxl would drop them.

Safety (D1.5): the original is never written; a new copy goes beside it ("<name> v2.<ext>", then v3) or where the service
says, and never over an existing file. The service decides which folders may be read and written (the standing consent
`documents-write`); this worker refuses macro files, files over the size bounds and zip contents past their bounds, and
fetches nothing a file links to (none of the three libraries fetches; external links are kept as they are).

Read back (D1.6): after a write the copy is opened again; every part must hold what the edit meant (the changed parts
their new text, every other part as it was, and the count of parts as expected). On a mismatch the copy is removed and the
failure is reported.
"""
import copy
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PROTOCOL = "locai-docs/1"
REQUIRED = {"python-docx": "1.2.0", "python-pptx": "1.0.2", "openpyxl": "3.1.5"}
# The Shelf's bounds (src/utils/knowing/extractionLimits.ts SHELF_LIMITS): 25 MB a file, 60 s a parse; a zip's contents at
# most 16 times the file bound (its maxTotalBytes rule) and 10,000 entries.
MAX_FILE_BYTES = 25 * 1024 * 1024
MAX_UNZIPPED_BYTES = MAX_FILE_BYTES * 16
MAX_ZIP_ENTRIES = 10_000
MAX_READ_CHARS = 6000
MAX_BODY_BYTES = 2 * 1024 * 1024
MAX_CHANGES = 200
MAX_PART_CHARS = 20_000
MAX_CREATE_PARTS = 2000
OP_DEADLINE_S = 60

KINDS = {".docx": "word", ".pptx": "deck", ".xlsx": "sheet", ".md": "markdown", ".markdown": "markdown", ".txt": "text"}
MACRO_EXTS = {".docm", ".dotm", ".pptm", ".potm", ".ppsm", ".xlsm", ".xltm", ".xlam", ".xlsb"}


class DocError(Exception):
    def __init__(self, code, message, status=422):
        super().__init__(message)
        self.code, self.status = code, status


# ── the libraries ──────────────────────────────────────────────────────────────────────────────────────────────────
def installed():
    """Which of the three libraries are installed, at which version; and whether all are the pinned ones."""
    from importlib import metadata
    found = {}
    for name in REQUIRED:
        try:
            found[name] = metadata.version(name)
        except metadata.PackageNotFoundError:
            found[name] = None
    ok = all(found[n] == v for n, v in REQUIRED.items())
    return {"ok": ok, "versions": found, "required": REQUIRED}


def kind_of(path):
    ext = os.path.splitext(path)[1].lower()
    if ext in MACRO_EXTS:
        raise DocError("MACRO_REFUSED", "Files with macros are not opened.", 422)
    if ext == ".pdf":
        raise DocError("PDF_READ_IN_PAGE", "A PDF is read by the page, not this worker.", 422)
    k = KINDS.get(ext)
    if not k:
        raise DocError("UNSUPPORTED_TYPE", f"{ext or '(none)'} files are not read; Word, PowerPoint, Excel, Markdown and text are.", 422)
    return k


def check_file(path, kind):
    """The size bounds, and for an Office file its zip: entry count, unzipped size, and no macros inside."""
    try:
        size = os.path.getsize(path)
    except OSError:
        raise DocError("NOT_FOUND", "That file is not there.", 404)
    if size > MAX_FILE_BYTES:
        raise DocError("TOO_LARGE", f"The file is {size:,} bytes; the limit is {MAX_FILE_BYTES:,}.", 413)
    if kind in ("word", "deck", "sheet"):
        try:
            with zipfile.ZipFile(path) as z:
                infos = z.infolist()
        except zipfile.BadZipFile:
            raise DocError("NOT_AN_OFFICE_FILE", "The file is not a Word, PowerPoint or Excel file.", 422)
        if len(infos) > MAX_ZIP_ENTRIES or sum(i.file_size for i in infos) > MAX_UNZIPPED_BYTES:
            raise DocError("TOO_LARGE", "The file unpacks past the size bound.", 413)
        names = [i.filename.lower() for i in infos]
        if any(n.endswith("vbaproject.bin") or n.endswith("vbadata.xml") for n in names):
            raise DocError("MACRO_REFUSED", "The file holds macros, so it is not opened.", 422)
        return names
    return []


# ── Word ───────────────────────────────────────────────────────────────────────────────────────────────────────────
def _docx():
    import docx
    return docx


def story_units(story, where=None, table_base=0):
    """One story's parts in reading order (the body, a header or a footer): ("paragraph", paragraph, meta) or
    ("cell", cell, meta). `where` marks a header's or a footer's parts; the body's have none."""
    from docx.table import Table
    from docx.text.paragraph import Paragraph
    out, t = [], table_base
    for block in story.iter_inner_content():
        if isinstance(block, Paragraph):
            out.append(("paragraph", block, dict(where) if where else None))
        elif isinstance(block, Table):
            t += 1
            seen = set()
            for r, row in enumerate(block.rows):
                for c, cell in enumerate(row.cells):
                    if id(cell._tc) in seen:   # a merged cell is one part
                        continue
                    seen.add(id(cell._tc))
                    out.append(("cell", cell, {**(where or {}), "table": t, "row": r + 1, "col": c + 1}))
    return out, t


W_NS = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
MC_FALLBACK = "{http://schemas.openxmlformats.org/markup-compatibility/2006}Fallback"


def text_box_units(element, parent, where):
    """v6.8.8.9 s9 (0.5): the paragraphs of every text box in a story (a shape's text, read once: the copy Word keeps for
    older readers, under mc:Fallback, is left out; a text box inside another is read with the outer one)."""
    from docx.text.paragraph import Paragraph
    def under(el, tag, stop):
        a = el.getparent()
        while a is not None and a is not stop:
            if a.tag == tag:
                return True
            a = a.getparent()
        return False
    out = []
    for box in element.iter(W_NS + "txbxContent"):
        if under(box, MC_FALLBACK, element) or under(box, W_NS + "txbxContent", element):
            continue
        for p in box.iter(W_NS + "p"):
            out.append(("paragraph", Paragraph(p, parent), dict(where)))
    return out


def section_stories(document):
    """Each section's headers and footers that hold their own text (one linked to the section before shows that one's,
    and is not read again; reading a linked one would add a definition, so it is never touched)."""
    settings_even = False
    try:
        settings_even = bool(document.settings.odd_and_even_pages_header_footer)
    except Exception:
        settings_even = False
    out = []
    for n, section in enumerate(document.sections, start=1):
        for side in ("header", "footer"):
            which = [("default", getattr(section, side))]
            if section.different_first_page_header_footer:
                which.append(("first page", getattr(section, f"first_page_{side}")))
            if settings_even:
                which.append(("even pages", getattr(section, f"even_page_{side}")))
            for name, story in which:
                if story.is_linked_to_previous:
                    continue
                out.append((n, side, name, story))
    return out


def word_units(document):
    """Every part in reading order (D1.2, 0.5): the first section's headers, the body, the first section's footers, later
    sections' headers and footers, then text boxes (the body's, then the headers' and footers')."""
    stories = section_stories(document)
    t = 0
    out = []
    def mark(n, side, name):
        return {"where": side, "section": n, **({"which": name} if name != "default" else {})}
    for n, side, name, story in stories:
        if n == 1 and side == "header":
            units, t = story_units(story, mark(n, side, name), t)
            out.extend(units)
    body, t = story_units(document, None, t)
    out.extend(body)
    for n, side, name, story in stories:
        if not (n == 1 and side == "header"):
            units, t = story_units(story, mark(n, side, name), t)
            out.extend(units)
    out.extend(text_box_units(document.element.body, document, {"where": "text box", "in": "body"}))
    for n, side, name, story in stories:
        out.extend(text_box_units(story._element, story, {"where": "text box", "in": side, "section": n}))
    return out


def word_text(unit):
    kind, obj, _ = unit
    return obj.text if kind == "paragraph" else "\n".join(p.text for p in obj.paragraphs)


def word_parts(document):
    parts = []
    for i, u in enumerate(word_units(document), start=1):
        p = {"id": i, "kind": u[0], "text": word_text(u)}
        if u[0] == "paragraph":
            try:
                style = getattr(u[1].style, "name", None)
            except Exception:
                style = None
            if style:
                p["style"] = style
        meta = u[2]
        if isinstance(meta, dict):
            p.update(meta)
        parts.append(p)
    return parts


def set_paragraph_text(paragraph, text):
    """The new text in the paragraph's first run (its font kept); every other run, hyperlinks' included, emptied."""
    runs = []
    for item in paragraph.iter_inner_content():
        if hasattr(item, "runs"):          # a hyperlink
            runs.extend(item.runs)
        else:
            runs.append(item)
    if not runs:
        paragraph.add_run(text)
        return
    runs[0].text = text
    for r in runs[1:]:
        r.text = ""


def word_edit(document, changes):
    """Apply changes by part id (ids are the original's); returns the expected parts after them."""
    units = word_units(document)
    parts = word_parts(document)
    expected = [dict(p) for p in parts]
    inserted_after = {}
    removed = set()
    for ch in changes:
        pid = ch["part"]
        if pid < 1 or pid > len(units):
            raise DocError("NO_SUCH_PART", f"There is no part {pid}.")
        kind, obj, _ = units[pid - 1]
        op = ch["op"]
        if op == "text":
            if kind == "paragraph":
                set_paragraph_text(obj, ch["text"])
            else:
                paras = obj.paragraphs
                set_paragraph_text(paras[0], ch["text"])
                for extra in paras[1:]:
                    extra._p.getparent().remove(extra._p)
            expected[pid - 1]["text"] = ch["text"]
        elif op == "insert":
            if kind != "paragraph":
                raise DocError("CANNOT_INSERT_HERE", "A new part can follow a paragraph, not a table cell.")
            anchor = inserted_after.get(pid, obj)
            new_p = copy.deepcopy(obj._p)
            anchor_el = anchor._p if hasattr(anchor, "_p") else anchor
            anchor_el.addnext(new_p)
            from docx.text.paragraph import Paragraph
            para = Paragraph(new_p, obj._parent)
            set_paragraph_text(para, ch["text"])
            inserted_after[pid] = para
            expected_new = {"kind": "paragraph", "text": ch["text"], "after": pid, **(units[pid - 1][2] or {})}
            expected.append(expected_new)
        elif op == "remove":
            if kind != "paragraph":
                raise DocError("CANNOT_REMOVE_HERE", "A table cell cannot be removed; give it new text instead.")
            container = obj._p.getparent()
            if units[pid - 1][2] and len([c for c in container if c.tag == obj._p.tag]) <= 1:   # 0.5: a header, footer or text box keeps one paragraph: emptied instead
                set_paragraph_text(obj, "")
                expected[pid - 1]["text"] = ""
            else:
                container.remove(obj._p)
                removed.add(pid)
        else:
            raise DocError("BAD_CHANGE", f"Unknown change {op}.")
    return ordered_expected(expected, removed)


def ordered_expected(expected, removed):
    """The parts in their new order: originals (less the removed), each followed by what was inserted after it."""
    originals = [p for p in expected if "after" not in p]
    news = [p for p in expected if "after" in p]
    out = []
    for p in originals:
        if p["id"] not in removed:
            out.append(p)
        out.extend({k: v for k, v in n.items() if k != "after"} for n in news if n["after"] == p["id"])
    return out


# ── Deck ───────────────────────────────────────────────────────────────────────────────────────────────────────────
def deck_units(prs):
    """Per slide: each text box's paragraphs (groups opened), each table cell, then the notes' paragraphs."""
    out = []

    def shapes(seq):
        for sh in seq:
            if getattr(sh, "shape_type", None) is not None and sh.shape_type == 6:   # MSO_SHAPE_TYPE.GROUP
                yield from shapes(sh.shapes)
            else:
                yield sh

    for s, slide in enumerate(prs.slides, start=1):
        for sh in shapes(slide.shapes):
            if getattr(sh, "has_text_frame", False) and sh.has_text_frame:
                for para in sh.text_frame.paragraphs:
                    out.append(("paragraph", para, {"slide": s, "shape": sh.name}, sh.text_frame))
            elif getattr(sh, "has_table", False) and sh.has_table:
                for r, row in enumerate(sh.table.rows):
                    for c, cell in enumerate(row.cells):
                        if cell.is_spanned:
                            continue
                        out.append(("cell", cell, {"slide": s, "shape": sh.name, "row": r + 1, "col": c + 1}, cell.text_frame))
        if slide.has_notes_slide:
            frame = slide.notes_slide.notes_text_frame
            if frame is not None:
                for para in frame.paragraphs:
                    out.append(("notes", para, {"slide": s}, frame))
    return out


def deck_text(unit):
    kind, obj = unit[0], unit[1]
    return obj.text if kind == "cell" else "".join(r.text for r in obj.runs) if obj.runs else _para_text(obj)


def _para_text(para):
    try:
        return para.text
    except Exception:
        return ""


def deck_parts(prs):
    return [{"id": i, "kind": u[0], "text": _para_text(u[1]) if u[0] != "cell" else u[1].text, **u[2]} for i, u in enumerate(deck_units(prs), start=1)]


def set_pptx_paragraph(para, text):
    runs = list(para.runs)
    if not runs:
        para.add_run().text = text
        return
    runs[0].text = text
    for r in runs[1:]:
        r._r.getparent().remove(r._r)


def deck_edit(prs, changes):
    units = deck_units(prs)
    parts = deck_parts(prs)
    expected = [dict(p) for p in parts]
    inserted_after, removed = {}, set()
    for ch in changes:
        pid = ch["part"]
        if pid < 1 or pid > len(units):
            raise DocError("NO_SUCH_PART", f"There is no part {pid}.")
        kind, obj, _, frame = units[pid - 1]
        op = ch["op"]
        if op == "text":
            if kind == "cell":
                paras = obj.text_frame.paragraphs
                set_pptx_paragraph(paras[0], ch["text"])
                for extra in paras[1:]:
                    extra._p.getparent().remove(extra._p)
            else:
                set_pptx_paragraph(obj, ch["text"])
            expected[pid - 1]["text"] = ch["text"]
        elif op == "insert":
            if kind == "cell":
                raise DocError("CANNOT_INSERT_HERE", "A new part can follow a paragraph, not a table cell.")
            anchor = inserted_after.get(pid, obj._p)
            new_p = copy.deepcopy(obj._p)
            anchor.addnext(new_p)
            from pptx.text.text import _Paragraph
            para = _Paragraph(new_p, obj._parent)
            set_pptx_paragraph(para, ch["text"])
            inserted_after[pid] = new_p
            expected.append({**{k: v for k, v in parts[pid - 1].items() if k not in ("id", "text")}, "text": ch["text"], "after": pid})
        elif op == "remove":
            if kind == "cell":
                raise DocError("CANNOT_REMOVE_HERE", "A table cell cannot be removed; give it new text instead.")
            siblings = [p for p in frame.paragraphs]
            if len(siblings) <= 1:   # a text box keeps one paragraph: emptied instead
                set_pptx_paragraph(obj, "")
                expected[pid - 1]["text"] = ""
            else:
                obj._p.getparent().remove(obj._p)
                removed.add(pid)
        else:
            raise DocError("BAD_CHANGE", f"Unknown change {op}.")
    return ordered_expected(expected, removed)


# ── Sheet ──────────────────────────────────────────────────────────────────────────────────────────────────────────
CELL_REF = re.compile(r"^[A-Z]{1,3}[1-9][0-9]{0,6}$")


def sheet_parts(wb):
    parts, i = [], 0
    for ws in wb.worksheets:
        for row in ws.iter_rows():
            for cell in row:
                if cell.value is None or cell.value == "":
                    continue
                i += 1
                v = cell.value
                formula = isinstance(v, str) and cell.data_type == "f"
                text = v if isinstance(v, str) else (v.isoformat() if hasattr(v, "isoformat") else str(v) if not hasattr(v, "text") else str(v.text))
                parts.append({"id": i, "kind": "cell", "sheet": ws.title, "cell": cell.coordinate, "text": text, **({"formula": True} if formula else {})})
    return parts


def sheet_drawings(names):
    return any(n.startswith("xl/drawings/") or n.startswith("xl/charts/") or n.startswith("xl/media/") for n in names)


def sheet_edit(wb, changes):
    parts = sheet_parts(wb)
    by_id = {p["id"]: p for p in parts}
    expected = {(p["sheet"], p["cell"]): dict(p) for p in parts}
    for ch in changes:
        if "part" in ch and ch["part"] is not None:
            p = by_id.get(ch["part"])
            if p is None:
                raise DocError("NO_SUCH_PART", f"There is no part {ch['part']}.")
            sheet, ref = p["sheet"], p["cell"]
        else:
            sheet, ref = str(ch.get("sheet") or wb.worksheets[0].title), str(ch.get("cell") or "").upper()
            if not CELL_REF.match(ref):
                raise DocError("BAD_CHANGE", "A cell is named like B3.")
        if sheet not in wb.sheetnames:
            raise DocError("NO_SUCH_PART", f"There is no sheet {sheet[:40]}.")
        cell = wb[sheet][ref]
        op = ch["op"]
        if op == "remove":
            cell.value = None
            expected.pop((sheet, ref), None)
            continue
        if op not in ("text", "insert"):
            raise DocError("BAD_CHANGE", f"Unknown change {op}.")
        if ch.get("formula") is not None:
            f = str(ch["formula"]).strip()
            f = f if f.startswith("=") else "=" + f
            cell.value = f          # written as a formula; never evaluated here
            expected[(sheet, ref)] = {"kind": "cell", "sheet": sheet, "cell": ref, "text": f, "formula": True}
        else:
            v = ch.get("value", ch.get("text"))
            if isinstance(v, bool) or v is None:
                raise DocError("BAD_CHANGE", "A cell's value is a number or text.")
            cell.value = v
            if isinstance(v, str):
                cell.data_type = "s"   # text that starts with "=" stays text
            expected[(sheet, ref)] = {"kind": "cell", "sheet": sheet, "cell": ref, "text": v if isinstance(v, str) else str(v)}
    return expected


# ── Markdown and text ──────────────────────────────────────────────────────────────────────────────────────────────
BLOCK_SPLIT = re.compile(r"(\n[ \t]*\n+)")


def text_blocks(raw):
    """Blocks and the separators after them (the last has none), so untouched blocks are written back exactly; a final
    line break is kept apart."""
    body = raw[:-1] if raw.endswith("\n") else raw
    pieces = BLOCK_SPLIT.split(body)
    return [(b, s) for b, s in zip(pieces[0::2], pieces[1::2] + [""])]


def text_parts(raw):
    return [{"id": i, "kind": "block", "text": b} for i, (b, _) in enumerate(text_blocks(raw), start=1)]


def text_edit(raw, changes):
    blocks = text_blocks(raw)
    expected = [dict(p) for p in text_parts(raw)]
    inserted, removed, texts = {}, set(), [b for b, _ in blocks]
    for ch in changes:
        pid = ch["part"]
        if pid < 1 or pid > len(blocks):
            raise DocError("NO_SUCH_PART", f"There is no part {pid}.")
        if ch["op"] != "remove" and BLOCK_SPLIT.search(ch.get("text", "")):
            raise DocError("BAD_CHANGE", "One part holds one block; add another part for another block.")
        if ch["op"] == "text":
            texts[pid - 1] = ch["text"]
            expected[pid - 1]["text"] = ch["text"]
        elif ch["op"] == "insert":
            inserted.setdefault(pid, []).append(ch["text"])
            expected.append({"kind": "block", "text": ch["text"], "after": pid})
        elif ch["op"] == "remove":
            removed.add(pid)
        else:
            raise DocError("BAD_CHANGE", f"Unknown change {ch['op']}.")
    out = []
    for i, (_, sep) in enumerate(blocks, start=1):
        if i not in removed:
            out.append([texts[i - 1], sep])
        out.extend([t, ""] for t in inserted.get(i, []))
    for o in out[:-1]:
        o[1] = o[1] or "\n\n"
    if out:
        out[-1][1] = ""
    return "".join(b + s for b, s in out) + ("\n" if raw.endswith("\n") else ""), ordered_expected(expected, removed)


# ── open, parts, save ──────────────────────────────────────────────────────────────────────────────────────────────
def open_doc(path, kind):
    names = check_file(path, kind)
    if kind == "word":
        return _docx().Document(path), names
    if kind == "deck":
        from pptx import Presentation
        return Presentation(path), names
    if kind == "sheet":
        from openpyxl import load_workbook
        return load_workbook(path, keep_links=True, keep_vba=False), names   # external links kept as they are, never fetched
    with open(path, "r", encoding="utf-8", errors="replace", newline="") as f:
        return f.read(), names


def parts_of(doc, kind):
    if kind == "word":
        return word_parts(doc)
    if kind == "deck":
        return deck_parts(doc)
    if kind == "sheet":
        return sheet_parts(doc)
    return text_parts(doc)


def outline(parts, kind):
    if kind == "word":
        heads = [p["text"] for p in parts if p["kind"] == "paragraph" and re.match(r"^(Heading|Title)", p.get("style") or "") and p["text"].strip()]
        return heads[:40]
    if kind == "deck":
        seen, out = set(), []
        for p in parts:
            if p["kind"] == "paragraph" and p["slide"] not in seen and p["text"].strip():
                seen.add(p["slide"])
                out.append(f"Slide {p['slide']}: {p['text'][:80]}")
        return out[:40]
    if kind == "sheet":
        names = []
        for p in parts:
            if p["sheet"] not in names:
                names.append(p["sheet"])
        return names[:40]
    return [p["text"][:80] for p in parts if p["text"].lstrip().startswith("#")][:40]


VERSION_TAIL = re.compile(r"^(.*) v(\d{1,4})$")


def next_version(path):
    """<name> v2.<ext> beside the file (a file already named "… vN" goes to the next free number)."""
    folder, base = os.path.split(path)
    stem, ext = os.path.splitext(base)
    m = VERSION_TAIL.match(stem)
    root, n = (m.group(1), int(m.group(2)) + 1) if m else (stem, 2)
    while n < 10000:
        candidate = os.path.join(folder, f"{root} v{n}{ext}")
        if not os.path.exists(candidate):
            return candidate
        n += 1
    raise DocError("TARGET_EXISTS", "No free version name is left beside the file.", 409)


def save_new(write, target):
    """Write to a temporary file in the target's folder, then link it into place: an existing file is never replaced."""
    folder = os.path.dirname(target) or "."
    if os.path.exists(target):
        raise DocError("TARGET_EXISTS", "A file of that name is already there; nothing was written over it.", 409)
    fd, tmp = tempfile.mkstemp(prefix=".locai-doc-", suffix=os.path.splitext(target)[1], dir=folder)
    os.close(fd)
    try:
        write(tmp)
        try:
            os.link(tmp, target)
        except FileExistsError:
            raise DocError("TARGET_EXISTS", "A file of that name is already there; nothing was written over it.", 409)
    finally:
        try:
            os.unlink(tmp)
        except OSError:
            pass


def saver(doc, kind):
    if kind in ("word", "deck", "sheet"):
        return lambda p: doc.save(p)

    def write_text(p):
        with open(p, "w", encoding="utf-8", newline="") as f:
            f.write(doc)
    return write_text


def compare(expected, got, kind):
    """D1.6: every part as the edit meant it, and no other part moved."""
    if kind == "sheet":
        have = {(p["sheet"], p["cell"]): p["text"] for p in got}
        want = {k: v["text"] for k, v in expected.items()}
        if have != want:
            wrong = sorted(set(have.items()) ^ set(want.items()))[:3]
            return f"{len(wrong)} cell(s) differ after the write, e.g. {wrong[0][0][0] if wrong else ''}!{wrong[0][0][1] if wrong else ''}"
        return None
    if len(expected) != len(got):
        return f"the copy has {len(got)} parts where {len(expected)} were expected"
    for i, (e, g) in enumerate(zip(expected, got), start=1):
        if e["text"] != g["text"]:
            return f"part {i} reads back differently"
    return None


def edit(path, changes, target=None):
    kind = kind_of(path)
    changes = clean_changes(changes, kind)
    doc, names = open_doc(path, kind)
    if kind == "sheet" and sheet_drawings(names):
        raise DocError("SHEET_HAS_DRAWINGS", "This sheet holds charts or pictures that would be lost, so LocAI does not change it.", 422)
    before = parts_of(doc, kind)
    if kind == "word":
        expected = word_edit(doc, changes)
    elif kind == "deck":
        expected = deck_edit(doc, changes)
    elif kind == "sheet":
        expected = sheet_edit(doc, changes)
    else:
        doc, expected = text_edit(doc, changes)
    out = target or next_version(path)
    if target and os.path.exists(target):
        raise DocError("TARGET_EXISTS", "A file of that name is already there; nothing was written over it.", 409)
    if kind_of(out) != kind:
        raise DocError("BAD_TARGET", "The copy keeps the original's kind of file.")
    save_new(saver(doc, kind), out)
    return read_back(out, kind, expected, before_count=len(before), changed=len(changes))


def read_back(out, kind, expected, before_count, changed):
    try:
        again, _ = open_doc(out, kind)
        problem = compare(expected, parts_of(again, kind), kind)
    except DocError:
        raise
    except Exception as e:
        problem = f"the copy could not be opened again ({str(e)[:120]})"
    if problem:
        try:
            os.unlink(out)
        except OSError:
            pass
        raise DocError("READ_BACK_FAILED", f"LocAI checked the copy and {problem}, so it removed the copy.", 500)
    count = len(expected)
    return {"ok": True, "path": out, "name": os.path.basename(out), "kind": kind, "partsBefore": before_count, "partsAfter": count, "partsChanged": changed}


# v6.8.8.10 s1 (0.4). Cause (Ty's 12-20 Gemma edit, BAD_CHANGE twice): a small model names a change's fields its own way
# (new_text, part_id) or writes the list out as JSON text. Those harmless forms are read as the schema's own, the same names
# the page reads (src/utils/tai/turn/tools.ts DOCUMENT_CHANGE_ALIASES); an alias is used only when the field itself is absent.
# A refusal now says which change and which field, never the document's text.
CHANGE_ALIASES = {"part": ("part_id", "partId", "id", "number", "index"), "text": ("new_text", "newText", "content", "replacement")}
OP_ALIASES = {"replace": "text", "edit": "text", "update": "text", "change": "text", "delete": "remove", "add": "insert"}


def change_list(changes):
    """The changes as a list: as given, from JSON text, or one change given alone."""
    if isinstance(changes, str):
        try:
            changes = json.loads(changes)
        except ValueError:
            raise DocError("BAD_CHANGE", "The changes came as text that is not a list.")
    if isinstance(changes, dict):
        changes = [changes]
    return changes


# v6.8.8.10 s2 (0.3). Cause (Ty's 12-20 Gemma edit, tai-mxw7ucne: three edits refused "An edit is a list of 1 to 200
# changes."): the call gave no `changes` list. The page reads the other list names and one flat edit as the list
# (src/utils/tai/turn/tools.ts documentCallChanges); this reads the same, so the two never disagree.
CHANGES_KEYS = ("edits", "change", "updates", "modifications")
CALL_FIELDS = frozenset(("kind", "from", "format", "name", "parts", "changes", "path", "target", "conversation") + CHANGES_KEYS)


def call_changes(body):
    """A call's changes: `changes`, else the first other list name that gives any, else one flat edit made of the call's own
    part and text fields (a part named by `part` or one of its aliases). Nothing found: None (clean_changes refuses it)."""
    if not isinstance(body, dict):
        return None
    for k in ("changes",) + CHANGES_KEYS:
        if body.get(k) is None:
            continue
        try:
            got = change_list(body[k])
        except DocError:
            continue
        if isinstance(got, list) and got:
            return got
    if not any(body.get(k) is not None for k in ("part",) + CHANGE_ALIASES["part"]):
        return body.get("changes")
    return [{k: v for k, v in body.items() if k not in CALL_FIELDS}]


def clean_changes(changes, kind):
    changes = change_list(changes)
    if not isinstance(changes, list) or not changes or len(changes) > MAX_CHANGES:
        raise DocError("BAD_CHANGE", f"An edit is a list of 1 to {MAX_CHANGES} changes.")
    out = []
    for i, ch in enumerate(changes, 1):
        if not isinstance(ch, dict):
            raise DocError("BAD_CHANGE", f"Change {i} is not an object.")
        ch = dict(ch)
        for own, others in CHANGE_ALIASES.items():
            if ch.get(own) is None:
                for a in others:
                    if ch.get(a) is not None:
                        ch[own] = ch[a]
                        break
        op = ch.get("op") or "text"
        op = OP_ALIASES.get(op.lower(), op) if isinstance(op, str) else op
        if op not in ("text", "insert", "remove"):
            raise DocError("BAD_CHANGE", f"Change {i}: unknown op {str(op)[:20]}.")
        c = {"op": op}
        if kind != "sheet" or ch.get("part") is not None:
            try:
                c["part"] = int(ch.get("part"))
            except (TypeError, ValueError):
                keys = ", ".join(sorted(str(k)[:20] for k in ch.keys())[:8]) or "none"
                raise DocError("BAD_CHANGE", f"Change {i} names no part by number (its fields: {keys}).")
        for k in ("sheet", "cell", "formula"):
            if ch.get(k) is not None:
                c[k] = str(ch[k])[:MAX_PART_CHARS]
        if "value" in ch and kind == "sheet":
            c["value"] = ch["value"] if isinstance(ch["value"], (int, float)) and not isinstance(ch["value"], bool) else str(ch["value"])[:MAX_PART_CHARS]
        if op != "remove" and kind != "sheet":
            t = ch.get("text")
            if not isinstance(t, str):
                raise DocError("BAD_CHANGE", f"Change {i} (part {c.get('part')}) gives no new text.")
            c["text"] = t[:MAX_PART_CHARS]
        elif op != "remove" and "value" not in c and "formula" not in c:
            t = ch.get("text")
            if not isinstance(t, str):
                raise DocError("BAD_CHANGE", "A cell's change gives its value or its formula.")
            c["value"] = t[:MAX_PART_CHARS]
        out.append(c)
    return out


def inspect(path):
    kind = kind_of(path)
    doc, names = open_doc(path, kind)
    parts = parts_of(doc, kind)
    out = {"ok": True, "kind": kind, "parts": len(parts), "outline": outline(parts, kind), "chars": sum(len(p["text"]) for p in parts)}
    if kind == "sheet" and sheet_drawings(names):
        out["drawings"] = True
    return out


def read(path, start=1, max_chars=MAX_READ_CHARS):
    kind = kind_of(path)
    doc, _ = open_doc(path, kind)
    parts = parts_of(doc, kind)
    start = max(1, int(start or 1))
    max_chars = max(200, min(MAX_READ_CHARS, int(max_chars or MAX_READ_CHARS)))
    out, used = [], 0
    for p in parts[start - 1:]:
        size = len(p["text"]) + 24
        if out and used + size > max_chars:
            break
        if not out and size > max_chars:   # one long part is cut, and says so
            p = {**p, "text": p["text"][: max_chars - 40], "cut": True}
            size = max_chars
        out.append(p)
        used += size
    nxt = start + len(out)
    return {"ok": True, "kind": kind, "parts": out, "total": len(parts), "next": nxt if nxt <= len(parts) else None}


# ── create ─────────────────────────────────────────────────────────────────────────────────────────────────────────
def create(target, kind, parts):
    if os.path.exists(target):
        raise DocError("TARGET_EXISTS", "A file of that name is already there; nothing was written over it.", 409)
    if kind_of(target) != kind:
        raise DocError("BAD_TARGET", "The file's name does not match its kind.")
    if not isinstance(parts, list) or not parts or len(parts) > MAX_CREATE_PARTS:
        raise DocError("BAD_CHANGE", f"A new file is a list of 1 to {MAX_CREATE_PARTS} parts.")
    expected = []
    if kind == "word":
        doc = _docx().Document()
        for p in parts:
            t, k = str(p.get("text", ""))[:MAX_PART_CHARS], p.get("kind", "paragraph")
            if k == "heading":
                doc.add_heading(t, level=max(0, min(4, int(p.get("level", 1) or 1))))
            elif k == "bullet":
                doc.add_paragraph(t, style="List Bullet")
            else:
                doc.add_paragraph(t)
            expected.append({"text": t})
    elif kind == "deck":
        from pptx import Presentation
        doc = Presentation()
        slides = {}
        for p in parts:
            n = max(1, int(p.get("slide", 1) or 1))
            slides.setdefault(n, []).append(p)
        for n in sorted(slides):
            items = slides[n]
            title = next((str(x.get("text", "")) for x in items if x.get("kind") == "title"), "")
            body = [str(x.get("text", "")) for x in items if x.get("kind") != "title"]
            slide = doc.slides.add_slide(doc.slide_layouts[1])
            slide.shapes.title.text = title[:MAX_PART_CHARS]
            expected.append({"text": title[:MAX_PART_CHARS]})
            frame = slide.placeholders[1].text_frame
            for i, t in enumerate(body or [""]):
                para = frame.paragraphs[0] if i == 0 else frame.add_paragraph()
                para.text = t[:MAX_PART_CHARS]
                expected.append({"text": t[:MAX_PART_CHARS]})
    elif kind == "sheet":
        from openpyxl import Workbook
        doc = Workbook()
        first = True
        exp = {}
        for p in parts:
            sheet = str(p.get("sheet") or "Sheet1")[:31]
            if sheet not in doc.sheetnames:
                if first:
                    doc.active.title = sheet
                else:
                    doc.create_sheet(sheet)
            first = False
            ref = str(p.get("cell", "")).upper()
            if not CELL_REF.match(ref):
                raise DocError("BAD_CHANGE", "A cell is named like B3.")
            if p.get("formula") is not None:
                f = str(p["formula"]).strip()
                f = f if f.startswith("=") else "=" + f
                doc[sheet][ref] = f
                exp[(sheet, ref)] = {"text": f}
            else:
                v = p.get("value", p.get("text", ""))
                v = v if isinstance(v, (int, float)) and not isinstance(v, bool) else str(v)[:MAX_PART_CHARS]
                doc[sheet][ref] = v
                if isinstance(v, str):
                    doc[sheet][ref].data_type = "s"
                if v != "":
                    exp[(sheet, ref)] = {"text": v if isinstance(v, str) else str(v)}
        expected = exp
    else:
        texts = [str(p.get("text", ""))[:MAX_PART_CHARS] for p in parts]
        doc = "\n\n".join(texts) + "\n"
        expected = [{"text": t} for t in texts]
    save_new(saver(doc, kind), target)
    if kind == "deck":   # a deck's parts include its layout's own empty paragraphs: compare what was written, in order
        again, _ = open_doc(target, kind)
        got = [p["text"] for p in deck_parts(again) if p["kind"] == "paragraph"]
        if got != [e["text"] for e in expected]:
            os.unlink(target)
            raise DocError("READ_BACK_FAILED", "LocAI checked the new deck and it reads back differently, so it removed it.", 500)
        return {"ok": True, "path": target, "name": os.path.basename(target), "kind": kind, "partsBefore": 0, "partsAfter": len(got), "partsChanged": len(got)}
    return read_back(target, kind, expected, before_count=0, changed=len(parts))


# ── export ─────────────────────────────────────────────────────────────────────────────────────────────────────────
def export_route():
    """Word and Markdown to PDF with what macOS has and no new package: textutil (Word to HTML) and cupsfilter (HTML, or
    plain text, to PDF). Null where either is missing (Linux, or a Mac without them)."""
    tu, cf = shutil.which("textutil"), shutil.which("cupsfilter")
    return {"textutil": tu, "cupsfilter": cf} if tu and cf else None


BULLET = re.compile(r"^\s*[-*+]\s+")


def md_html(text):
    import html
    out = []
    for block in [b for b in re.split(r"\n[ \t]*\n+", text) if b.strip()]:
        lines = block.split("\n")
        if all(re.match(r"^\s*[-*+]\s+", ln) for ln in lines):
            items = [html.escape(BULLET.sub("", ln)) for ln in lines]   # no backslash inside an f-string: Python 3.9 (macOS's own) refuses it
            out.append("<ul>" + "".join("<li>" + x + "</li>" for x in items) + "</ul>")
            continue
        m = re.match(r"^(#{1,6})\s+(.*)$", block)
        if m and len(lines) == 1:
            n = len(m.group(1))
            out.append(f"<h{n}>{html.escape(m.group(2))}</h{n}>")
        else:
            out.append("<p>" + "<br>".join(html.escape(ln) for ln in lines) + "</p>")
    return "<!DOCTYPE html><html><head><meta charset='utf-8'></head><body>" + "".join(out) + "</body></html>"


def export(path, target=None):
    kind = kind_of(path)
    if kind not in ("word", "markdown", "text"):
        raise DocError("EXPORT_UNSUPPORTED", "PDF out is for Word and Markdown in this build.")
    route = export_route()
    if not route:
        raise DocError("EXPORT_UNAVAILABLE", "This Mac has no textutil and cupsfilter, so LocAI cannot make a PDF.", 501)
    check_file(path, kind)
    out = target or os.path.splitext(path)[0] + ".pdf"
    if os.path.exists(out):
        out = next_version(out)
    with tempfile.TemporaryDirectory(prefix="locai-doc-export-") as tmp:
        page = os.path.join(tmp, "page.html")
        if kind == "word":
            subprocess.run([route["textutil"], "-convert", "html", "-output", page, path], check=True, timeout=OP_DEADLINE_S, capture_output=True)
        else:
            with open(path, "r", encoding="utf-8", errors="replace") as f, open(page, "w", encoding="utf-8") as g:
                g.write(md_html(f.read()))
        used = "html"
        r = subprocess.run([route["cupsfilter"], page], timeout=OP_DEADLINE_S, capture_output=True)
        pdf = r.stdout
        if r.returncode != 0 or not pdf.startswith(b"%PDF"):
            plain = os.path.join(tmp, "page.txt")
            subprocess.run([route["textutil"], "-convert", "txt", "-output", plain, page], check=True, timeout=OP_DEADLINE_S, capture_output=True)
            r = subprocess.run([route["cupsfilter"], plain], timeout=OP_DEADLINE_S, capture_output=True)
            pdf, used = r.stdout, "text"
        if r.returncode != 0 or not pdf.startswith(b"%PDF"):
            raise DocError("EXPORT_FAILED", "macOS could not make the PDF.", 500)

        def write(p):
            with open(p, "wb") as f:
                f.write(pdf)
        save_new(write, out)
    return {"ok": True, "path": out, "name": os.path.basename(out), "kind": "pdf", "route": used, "bytes": len(pdf)}


STARTED = time.perf_counter()   # v6.8.8.9 s3: the worker reports how long its start took (its first line, startMs)


# ── the server ─────────────────────────────────────────────────────────────────────────────────────────────────────
def handle(op, body):
    if op == "inspect":
        return inspect(str(body["path"]))
    if op == "read":
        return read(str(body["path"]), body.get("from", 1), body.get("maxChars", MAX_READ_CHARS))
    if op == "edit":
        return edit(str(body["path"]), call_changes(body), body.get("target"))   # v6.8.8.10 s2 (0.3)
    if op == "create":
        return create(str(body["target"]), str(body.get("kind", "")), body.get("parts"))
    if op == "export":
        return export(str(body["path"]), body.get("target"))
    raise DocError("UNKNOWN_OP", "Unknown operation.", 404)


def serve(token, port=0):
    lib = installed()
    lock = threading.Lock()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def send_json(self, status, obj):
            data = json.dumps(obj).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def authorized(self):
            return secrets.compare_digest(self.headers.get("X-LocAI-Docs-Token", ""), token)

        def do_GET(self):
            if not self.authorized():
                return self.send_json(403, {"ok": False, "code": "auth"})
            if self.path == "/health":
                return self.send_json(200, {"ok": True, "protocol": PROTOCOL, "installed": lib, "export": bool(export_route())})
            self.send_json(404, {"ok": False, "code": "not-found"})

        def do_POST(self):
            if not self.authorized():
                return self.send_json(403, {"ok": False, "code": "auth"})
            n = int(self.headers.get("Content-Length") or 0)
            if n > MAX_BODY_BYTES:
                return self.send_json(413, {"ok": False, "code": "TOO_LARGE", "error": "The request is too large."})
            try:
                body = json.loads(self.rfile.read(n) or b"{}")
            except ValueError:
                return self.send_json(400, {"ok": False, "code": "BAD_JSON", "error": "The request is not JSON."})
            if not lib["ok"]:
                return self.send_json(424, {"ok": False, "code": "DOCS_NOT_INSTALLED", "error": "The document libraries are not installed.", "installed": lib})
            op = self.path.strip("/")
            began = time.perf_counter()
            with lock:   # one file operation at a time
                try:
                    out = handle(op, body if isinstance(body, dict) else {})
                    out["ms"] = round((time.perf_counter() - began) * 1000)
                    return self.send_json(200, out)
                except DocError as e:
                    return self.send_json(e.status, {"ok": False, "code": e.code, "error": str(e)[:300]})
                except KeyError as e:
                    return self.send_json(422, {"ok": False, "code": "BAD_REQUEST", "error": f"Missing {str(e)[:40]}."})
                except subprocess.TimeoutExpired:
                    return self.send_json(504, {"ok": False, "code": "TIMEOUT", "error": "It took too long and was stopped."})
                except Exception as e:
                    return self.send_json(500, {"ok": False, "code": "FAILED", "error": f"{type(e).__name__}: {str(e)[:200]}"})

    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(json.dumps({"protocol": PROTOCOL, "port": server.server_address[1], "installed": lib, "startMs": round((time.perf_counter() - STARTED) * 1000), "python": sys.version.split()[0]}), flush=True)
    server.serve_forever()


if __name__ == "__main__":
    tok = os.environ.get("LOCAI_DOCS_TOKEN", "")
    if not tok:
        print(json.dumps({"protocol": PROTOCOL, "error": "missing token"}), flush=True)
        sys.exit(2)
    serve(tok, int(os.environ.get("LOCAI_DOCS_PORT") or 0))
