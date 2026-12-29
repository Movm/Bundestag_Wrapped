"""Read the official Plenarprotokoll XML (dserver.bundestag.de) into agenda items.

Unlike the plain text, the XML names every agenda item and gives every speech an
ID, which is what lets a summary point back to its source.
"""

import re
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from datetime import date, datetime

from noun_analysis.factions import normalize_party

GOVERNMENT = "Bundesregierung"
OTHER = "Weitere"

# The XML of a long sitting is a preliminary version that stops mid-debate with this note.
# dserver never replaces it: sittings from March were still cut in December.
PRELIMINARY = "endgültige Stenografische Bericht"
# The chair has returned to the current debate or moved on to the next one.
OTHER_BUSINESS = re.compile(r"\b(?:das|dem|der) Wort\b|Aussprache|Redner|\brufe\b.*\bauf\b", re.IGNORECASE)
VOTE_OPENED = re.compile(r"eröffne\b[^.]*\bnamentliche")
RESULT = re.compile(r"Abgegebene Stimm|\d Stimm(?:en|karten) abgegeben|abgegeben[^.]{0,40}\d+ Stimm|Mit Ja haben[^.]*\d")
DOCUMENT_NUMBER = re.compile(r"\b\d{2}/\d{2,5}\b")


@dataclass
class Speech:
    id: str
    speaker: str
    party: str
    text: str


@dataclass
class RollCall:
    """A result as the chair read it out, with the final count, which often differs by a few votes."""

    announcement: str
    votes: dict[str, int]


@dataclass
class Documents:
    """The numbers printed below one entry of an agenda item's title."""

    heading: str
    numbers: list[str]


@dataclass
class AgendaItem:
    id: str
    label: str
    title: str
    speeches: list[Speech] = field(default_factory=list)
    chair: str = ""
    documents: list[Documents] = field(default_factory=list)
    complete: bool = True
    roll_calls: list[RollCall] = field(default_factory=list)  # Of the whole sitting.


@dataclass
class Session:
    number: str
    date: date
    items: list[AgendaItem]


def _text(element: ET.Element) -> str:
    def parts(node: ET.Element):
        yield node.text or ""
        for child in node:
            if child.tag not in ("sup", "fussnote"):
                yield from parts(child)
            yield child.tail or ""

    return re.sub(r"\s+", " ", "".join(parts(element))).strip()


def _speaker(redner: ET.Element) -> tuple[str, str]:
    """Return the speaker's name and party; ministers speak for the government."""
    name = redner.find("name")
    if name is None:
        return _text(redner), OTHER
    parts = (name.findtext(tag) for tag in ("titel", "vorname", "namenszusatz", "nachname"))
    full_name = " ".join(part.strip() for part in parts if part and part.strip())
    faction = name.findtext("fraktion")
    if faction:
        return full_name, normalize_party(faction) or faction.strip()
    role = _text(name.find("rolle")) if name.find("rolle") is not None else ""
    is_government = re.search(r"Bundes(?:minister|kanzler)|Staatssekretär|Staatsminister", role)
    return full_name, GOVERNMENT if is_government else OTHER


def _read_chair(paragraph: ET.Element, chair: list[str], roll_calls: list[RollCall]) -> None:
    """Add the chair's words; the lists after a roll-call vote only yield its final count."""
    style, text = paragraph.get("klasse", ""), _text(paragraph)
    if not style.startswith("AL_"):
        chair.append(text)
    elif text == "Endgültiges Ergebnis" and chair:
        roll_calls.append(RollCall(chair[-1], {"ja": 0, "nein": 0, "enthaltung": 0}))
    elif roll_calls and (count := re.match(r"(ja|nein|enthalt)\w*: (\d+)", text)):
        roll_calls[-1].votes["enthaltung" if count[1] == "enthalt" else count[1]] = int(count[2])


def _read_speech(rede: ET.Element, chair: list[str], roll_calls: list[RollCall]) -> list[Speech]:
    """Split a <rede> by who is talking: the speaker, an interposed question, the chair."""
    turns: dict[tuple[str, str], list[str]] = {}
    current: tuple[str, str] | None = None
    for child in rede:
        if child.tag == "name":  # The chair takes over until the next speaker line.
            current = None
        elif child.tag == "p" and child.find("redner") is not None:
            current = _speaker(child.find("redner"))
        elif child.tag == "p" and current is None:
            _read_chair(child, chair, roll_calls)
        elif child.tag == "p":
            turns.setdefault(current, []).append(_text(child))
    base = rede.get("id", "")
    return [
        Speech(base if index == 0 else f"{base}-{index}", speaker, party, "\n".join(paragraphs))
        for index, ((speaker, party), paragraphs) in enumerate(turns.items())
    ]


def _add_announced_votes(items: list[AgendaItem]) -> None:
    """Copy roll-call results to the debate they belong to.

    They are read out during a later agenda item and name the documents voted on or their titles.
    """
    announcements = []
    own_text = {}  # Without the announcements, which name the documents of other debates.
    for item in items:
        paragraphs = [text for text in item.chair.split("\n") if "in der Liste der entschuldigten Abgeordneten" not in text]
        own_documents = set(DOCUMENT_NUMBER.findall(item.title))
        announced: set[int] = set()
        results = [index for index, text in enumerate(paragraphs) if RESULT.search(text)]
        for index in results:
            end = index + 1
            # Votes that had to wait for this result follow it: the third reading, a motion for a resolution.
            while end < len(paragraphs) and end + 1 not in results and not OTHER_BUSINESS.search(paragraphs[end]) and not own_documents & set(DOCUMENT_NUMBER.findall(paragraphs[end])):
                end += 1
            # The line before names the vote, unless it only says "I now give the result".
            start = max(0, index - 1)
            if start and not DOCUMENT_NUMBER.search(paragraphs[start]) and "„" not in paragraphs[start]:
                start -= 1
            announcements.append((item, " ".join(paragraphs[start:end])))
            announced.update(range(start, end))
        own_text[item.id] = " ".join([item.title, *(text for index, text in enumerate(paragraphs) if index not in announced)])
    position = {item.id: index for index, item in enumerate(items)}
    waiting = {item.id for item in items if VOTE_OPENED.search(own_text[item.id])}
    unmatched = []
    for source, announcement in announcements:
        matched = False
        documents = set(DOCUMENT_NUMBER.findall(announcement))
        titles = re.findall(r"„([^“]{12,})“", announcement)
        for item in items:
            text = own_text[item.id]
            named = documents & set(DOCUMENT_NUMBER.findall(text)) or any(title in text for title in titles)
            if item is not source and named and "namentlich" in item.chair:
                item.chair += f"\nSpäter verkündet: {announcement}"
                own_text[item.id] += announcement  # It may open another vote whose result follows even later.
                (waiting.add if VOTE_OPENED.search(announcement) else waiting.discard)(item.id)
                matched = True
        if not matched:
            unmatched.append((source, announcement))
    # A result without a number or quoted title is clear if only one earlier debate still waits for one.
    for source, announcement in unmatched:
        earlier = [item for item in items[: position[source.id]] if item.id in waiting]
        if len(earlier) == 1 and not VOTE_OPENED.search(own_text[source.id]):
            earlier[0].chair += f"\nSpäter verkündet: {announcement}"
            waiting.discard(earlier[0].id)


def parse_session(xml: bytes) -> Session:
    root = ET.fromstring(xml)
    number = f"{root.get('wahlperiode')}/{root.get('sitzung-nr')}"
    items = []
    roll_calls: list[RollCall] = []
    for index, element in enumerate(root.iter("tagesordnungspunkt"), start=1):
        chair: list[str] = []
        titles: list[str] = []
        speeches: list[Speech] = []
        documents: list[Documents] = []
        heading = ""
        for child in element:
            if child.tag == "rede":
                speeches.extend(_read_speech(child, chair, roll_calls))
            elif child.tag == "p":
                style = child.get("klasse", "")
                if style.startswith("T"):
                    titles.append(_text(child))
                    if style.endswith("_NaS"):
                        heading = titles[-1]
                    elif style == "T_Drs":
                        documents.append(Documents(heading, DOCUMENT_NUMBER.findall(titles[-1])))
                else:
                    _read_chair(child, chair, roll_calls)
        label = element.get("top-id", "")
        interrupted = next((item for item in items if not titles and item.label == label), None)
        if interrupted:  # The item goes on after a short interruption.
            interrupted.chair += "\n" + "\n".join(chair)
            interrupted.speeches += speeches
            chair, speeches = [], []
        elif label == "Zur Geschäftsordnung" and items:
            # A procedural debate interrupts an item; the votes on that item follow after it.
            items[-1].chair += "\n" + "\n".join(chair)
            chair = []
        items.append(
            AgendaItem(
                id=f"{number}#{index}",
                label=label,
                title=" ".join(titles),
                speeches=speeches,
                chair="\n".join(chair),
                documents=documents,
                complete=PRELIMINARY not in " ".join(chair),
                roll_calls=roll_calls,
            )
        )
    _add_announced_votes(items)
    day = datetime.strptime(root.get("sitzung-datum", ""), "%d.%m.%Y").date()
    return Session(number, day, items)
