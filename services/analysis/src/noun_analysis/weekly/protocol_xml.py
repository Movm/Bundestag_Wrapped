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


@dataclass
class Speech:
    id: str
    speaker: str
    party: str
    text: str


@dataclass
class AgendaItem:
    id: str
    label: str
    title: str
    speeches: list[Speech] = field(default_factory=list)
    chair: str = ""


@dataclass
class Session:
    number: str
    date: date
    items: list[AgendaItem]


def _text(element: ET.Element) -> str:
    return re.sub(r"\s+", " ", "".join(element.itertext())).strip()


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


def _read_speech(rede: ET.Element, chair: list[str]) -> list[Speech]:
    """Split a <rede> by who is talking: the speaker, an interposed question, the chair."""
    turns: dict[tuple[str, str], list[str]] = {}
    current: tuple[str, str] | None = None
    for child in rede:
        if child.tag == "name":  # The chair takes over until the next speaker line.
            current = None
        elif child.tag == "p" and child.find("redner") is not None:
            current = _speaker(child.find("redner"))
        elif child.tag == "p":
            (chair if current is None else turns.setdefault(current, [])).append(_text(child))
    base = rede.get("id", "")
    return [
        Speech(base if index == 0 else f"{base}-{index}", speaker, party, "\n".join(paragraphs))
        for index, ((speaker, party), paragraphs) in enumerate(turns.items())
    ]


def parse_session(xml: bytes) -> Session:
    root = ET.fromstring(xml)
    number = f"{root.get('wahlperiode')}/{root.get('sitzung-nr')}"
    items = []
    for index, element in enumerate(root.iter("tagesordnungspunkt"), start=1):
        chair: list[str] = []
        titles: list[str] = []
        speeches: list[Speech] = []
        for child in element:
            if child.tag == "rede":
                speeches.extend(_read_speech(child, chair))
            elif child.tag == "p":
                chair.append(_text(child))
                if child.get("klasse", "").startswith("T"):
                    titles.append(_text(child))
        items.append(
            AgendaItem(
                id=f"{number}#{index}",
                label=element.get("top-id", ""),
                title=" ".join(titles),
                speeches=speeches,
                chair="\n".join(chair),
            )
        )
    day = datetime.strptime(root.get("sitzung-datum", ""), "%d.%m.%Y").date()
    return Session(number, day, items)
