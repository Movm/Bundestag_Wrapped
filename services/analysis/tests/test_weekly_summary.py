import json
from datetime import date

import httpx
import pytest
from click.testing import CliRunner

from noun_analysis.cli import main
from noun_analysis.cli.commands import weekly
from noun_analysis.weekly.inference import InferenceClient, parse_json_object
from noun_analysis.weekly.protocol_xml import parse_session
from noun_analysis.weekly.summarize import check_debate, quote_matches, summarize_week, to_markdown, week_bounds

XML = """<?xml version="1.0" encoding="UTF-8"?>
<dbtplenarprotokoll wahlperiode="21" sitzung-nr="117" sitzung-datum="16.12.2026">
<sitzungsverlauf>
<tagesordnungspunkt top-id="Tagesordnungspunkt 1">
<name>Präsidentin Muster:</name><p klasse="J">Ich rufe auf:</p>
<p klasse="T_fett">Beratung des Testgesetzes</p>
<rede id="ID1">
<p klasse="redner"><redner id="1"><name><titel>Dr.</titel><vorname>Ada</vorname><nachname>Beispiel</nachname><fraktion>BÜNDNIS 90/DIE GRÜNEN</fraktion></name></redner>Dr. Ada Beispiel:</p>
<p klasse="J_1">Wir wollen mehr Geld für die Schiene ausgeben.</p>
<kommentar>(Beifall)</kommentar>
<name>Präsidentin Muster:</name><p klasse="J_1">Erlauben Sie eine Zwischenfrage?</p>
<p klasse="redner"><redner id="2"><name><vorname>Bo</vorname><nachname>Frage</nachname><fraktion>SPD</fraktion></name></redner>Bo Frage:</p>
<p klasse="J_1">Wie soll das bitte finanziert werden?</p>
<p klasse="redner"><redner id="1"><name><titel>Dr.</titel><vorname>Ada</vorname><nachname>Beispiel</nachname><fraktion>BÜNDNIS 90/DIE GRÜNEN</fraktion></name></redner>Dr. Ada Beispiel:</p>
<p klasse="J_1">Aus dem Haushalt.</p>
<name>Präsidentin Muster:</name><p klasse="J_1">Der Gesetzentwurf ist damit in zweiter Beratung angenommen.</p>
</rede>
<rede id="ID2">
<p klasse="redner"><redner id="3"><name><vorname>Cem</vorname><nachname>Amt</nachname><rolle><rolle_lang>Bundesminister für Tests</rolle_lang></rolle></name></redner>Cem Amt:</p>
<p klasse="J_1">Das Gesetz kommt zur richtigen Zeit.</p>
</rede>
</tagesordnungspunkt>
<tagesordnungspunkt top-id="Zusatzpunkt 2"><p klasse="T_fett">Ohne Aussprache</p></tagesordnungspunkt>
</sitzungsverlauf></dbtplenarprotokoll>""".encode()

GOOD = {"fraktion": "GRÜNE", "position": "Mehr Schiene.", "rede": "ID1", "zitat": "mehr Geld für die Schiene ausgeben"}
DEBATE = {
    "thema": "Testgesetz",
    "worum_es_ging": "Um Tests.",
    "positionen": [GOOD, {**GOOD, "fraktion": "SPD"}, {**GOOD, "zitat": "weniger Geld für die Schiene ausgeben"}, {**GOOD, "rede": "ID9"}],
    "ergebnis": {"text": "Angenommen.", "zitat": "in zweiter Beratung angenommen"},
}


def test_parses_speakers_questions_and_chair():
    session = parse_session(XML)
    item, empty = session.items
    assert (session.number, session.date) == ("21/117", date(2026, 12, 16))
    assert [(s.id, s.speaker, s.party) for s in item.speeches] == [
        ("ID1", "Dr. Ada Beispiel", "GRÜNE"),
        ("ID1-1", "Bo Frage", "SPD"),
        ("ID2", "Cem Amt", "Bundesregierung"),
    ]
    assert item.speeches[0].text == "Wir wollen mehr Geld für die Schiene ausgeben.\nAus dem Haushalt."
    assert item.title == "Beratung des Testgesetzes"
    assert "angenommen" in item.chair and "Beifall" not in item.chair
    assert empty.speeches == []


def test_drops_statements_the_protocol_does_not_confirm():
    debate, dropped = check_debate(DEBATE, parse_session(XML).items[0])
    assert [p["beleg"]["person"] for p in debate["positionen"]] == ["Dr. Ada Beispiel"]
    assert len(dropped) == 3
    assert debate["ergebnis"]["text"] == "Angenommen."


def test_drops_a_result_the_chair_did_not_state():
    raw = {**DEBATE, "ergebnis": {"text": "Abgelehnt.", "zitat": "in zweiter Beratung abgelehnt worden"}}
    debate, dropped = check_debate(raw, parse_session(XML).items[0])
    assert debate["ergebnis"] is None
    assert any(reason.startswith("Ergebnis") for reason in dropped)


def test_quotes_ignore_typography_but_not_length():
    assert quote_matches("Das „neue“ Gesetz – sagen wir", 'Das "neue" Gesetz - sagen wir es offen')
    assert not quote_matches("Gesetz", "Das neue Gesetz")
    assert not quote_matches(None, "Das neue Gesetz")


def test_week_bounds():
    assert week_bounds(date(2026, 12, 18)) == (date(2026, 12, 14), date(2026, 12, 20))


def test_reads_json_behind_reasoning_and_fences():
    assert parse_json_object('<think>{hm}</think>```json\n{"a": 1}\n```') == {"a": 1}
    with pytest.raises(ValueError):
        parse_json_object("Leider nicht.")


async def test_summarizes_the_week_and_repairs_broken_json():
    week = {"titel": "Woche", "einleitung": "Kurz.", "schwerpunkte": [
        {"ueberschrift": "A", "text": "B", "debatten": ["21/117#1", "erfunden"]},
        {"ueberschrift": "C", "text": "D", "debatten": ["erfunden"]},
    ]}
    answers = iter(["kaputt", json.dumps(DEBATE), json.dumps(week)])

    def handler(request):
        assert request.headers["authorization"] == "Bearer t"
        return httpx.Response(200, json={
            "choices": [{"message": {"content": next(answers)}}],
            "usage": {"prompt_tokens": 10, "completion_tokens": 2},
        })

    async with InferenceClient("t", transport=httpx.MockTransport(handler)) as client:
        summary = await summarize_week([parse_session(XML)], client)
    assert [h["debatten"] for h in summary["schwerpunkte"]] == [["21/117#1"]]
    assert summary["ohne_aussprache"] == 1
    assert summary["modell"]["prompt_tokens"] == 30
    assert "KI-generiert" in to_markdown(summary)


def test_week_without_sitting_writes_nothing(monkeypatch, tmp_path):
    async def none(*_args):
        return []

    monkeypatch.setenv("HETZNER_INFERENCE_TOKEN", "t")
    monkeypatch.setattr(weekly, "fetch_sessions", none)
    result = CliRunner().invoke(main, ["weekly-summary", "--week", "2026-12-23", "-o", str(tmp_path / "out")])
    assert result.exit_code == 0 and "No sitting" in result.output
    assert not (tmp_path / "out").exists()
