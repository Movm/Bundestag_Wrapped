import json
from datetime import date

import httpx
import pytest
from click.testing import CliRunner

from noun_analysis.cli import main
from noun_analysis.cli.commands import weekly
from noun_analysis.weekly.inference import InferenceClient, parse_json_object
from noun_analysis.weekly.protocol_xml import parse_session
from noun_analysis.weekly.summarize import check_debate, find_passage, is_quoting_others, quote_matches, summarize_week, to_markdown, week_bounds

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

GOOD = {"fraktion": "Bündnis 90/Die Grünen", "position": "Mehr Schiene.", "zitat": "mehr Geld für die Schiene ausgeben"}
DEBATE = {
    "thema": "Testgesetz",
    "worum_es_ging": "Um Tests.",
    "positionen": [GOOD, {**GOOD, "fraktion": "SPD"}, {**GOOD, "zitat": "Autobahnen sind uns wichtiger als die Bahn"}],
    "ergebnis": {"text": "Angenommen.", "zitate": ["in zweiter Beratung angenommen"]},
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
    assert debate["positionen"][0]["beleg"]["rede"] == "ID1"
    assert len(dropped) == 2
    assert debate["ergebnis"]["text"] == "Angenommen."


def test_drops_a_result_the_chair_did_not_state():
    raw = {**DEBATE, "ergebnis": {"text": "Abgelehnt.", "zitate": ["in zweiter Beratung abgelehnt worden"]}}
    debate, dropped = check_debate(raw, parse_session(XML).items[0])
    assert debate["ergebnis"] is None
    assert any(reason.startswith("Ergebnis") for reason in dropped)


def test_quotes_ignore_typography_but_not_length():
    assert quote_matches("Das „neue“ Gesetz – sagen wir", 'Das "neue" Gesetz - sagen wir es offen')
    assert not quote_matches("Gesetz", "Das neue Gesetz")
    assert not quote_matches(None, "Das neue Gesetz")


def test_week_bounds():
    assert week_bounds(date(2026, 12, 18)) == (date(2026, 12, 14), date(2026, 12, 20))


def test_reads_json_behind_a_fence():
    assert parse_json_object('```json\n{"a": 1}\n```') == {"a": 1}
    with pytest.raises(ValueError):
        parse_json_object("Leider nicht.")


async def test_summarizes_the_week_and_repairs_broken_json():
    week = {"debatten": ["21/117#1", "erfunden", "21/117#1"]}
    retry = {"positionen": [{"fraktion": "SPD", "position": "Skeptisch.", "zitat": "Wie soll das bitte finanziert werden"}]}
    answers = iter(["kaputt", json.dumps(DEBATE), json.dumps(retry), json.dumps(week)])

    def handler(request):
        assert request.headers["authorization"] == "Bearer t"
        content = [{"type": "thinking", "thinking": []}, {"type": "text", "text": next(answers)}]
        return httpx.Response(200, json={
            "choices": [{"message": {"content": content}}],
            "usage": {"prompt_tokens": 10, "completion_tokens": 2},
        })

    async with InferenceClient("t", transport=httpx.MockTransport(handler)) as client:
        summary = await summarize_week([parse_session(XML)], client)
    assert summary["schwerpunkte"] == ["21/117#1"]
    assert summary["ohne_aussprache"] == 1
    assert [p["fraktion"] for p in summary["debatten"][0]["positionen"]] == ["GRÜNE", "SPD"]
    assert summary["pruefung"]["ohne_position"] == ["21/117#1: Bundesregierung"]
    assert summary["modell"]["prompt_tokens"] == 40
    markdown = to_markdown(summary)
    assert "KI-generiert" in markdown and markdown.count("### Testgesetz") == 1


def test_week_without_sitting_writes_nothing(monkeypatch, tmp_path):
    async def none(*_args):
        return []

    monkeypatch.setenv("MISTRAL_API_KEY", "t")
    monkeypatch.setattr(weekly, "fetch_sessions", none)
    result = CliRunner().invoke(main, ["weekly-summary", "--week", "2026-12-23", "-o", str(tmp_path / "out")])
    assert result.exit_code == 0 and "No sitting" in result.output
    assert not (tmp_path / "out").exists()


async def test_an_unusable_answer_costs_one_debate_not_the_week():
    week = {"debatten": []}

    def handler(request):
        # A model that reasons up to the token limit returns a message without content.
        is_debate = "SITZUNGSLEITUNG\n" in request.content.decode().replace("\\n", "\n")
        message = {} if is_debate else {"content": json.dumps(week)}
        return httpx.Response(200, json={"choices": [{"message": message}]})

    async with InferenceClient("t", transport=httpx.MockTransport(handler)) as client:
        summary = await summarize_week([parse_session(XML)], client)
    assert summary["debatten"] == []
    assert len(summary["pruefung"]["verworfen"]) == 1


def test_a_sentence_put_in_someone_elses_mouth_is_not_a_position():
    speech = "Sagen Sie doch einfach: „Ja, das ist ungerecht. Wir als Bundesregierung stoppen das jetzt“? Das „neue“ Gesetz lehnen wir ab."
    assert is_quoting_others("Wir als Bundesregierung stoppen das jetzt", speech)
    assert not is_quoting_others("Das neue Gesetz lehnen wir ab", speech)


def test_roll_call_results_reach_the_debate_they_belong_to():
    vote = """<p klasse="J">Wir stimmen namentlich ab über Drucksache 21/8868.</p></tagesordnungspunkt>
<tagesordnungspunkt top-id="Tagesordnungspunkt 9"><p klasse="J">Ergebnis der Abstimmung über Drucksache 21/8868 liegt vor:</p>
<p klasse="J">Abgegebene Stimmen 561. Damit ist der Gesetzentwurf angenommen.</p><p klasse="AL_Namen">Knut Name</p></tagesordnungspunkt>
<tagesordnungspunkt top-id="Zusatzpunkt 2">"""
    first, later, other = parse_session(XML.decode().replace('</tagesordnungspunkt>\n<tagesordnungspunkt top-id="Zusatzpunkt 2">', vote).encode()).items
    assert "Später verkündet: Ergebnis der Abstimmung" in first.chair and "561" in first.chair
    assert "Später" not in later.chair + other.chair
    assert "Knut Name" not in later.chair


def test_marks_the_item_where_a_preliminary_protocol_stops():
    note = "<p>Der gesamte und damit endgültige Stenografische Bericht der 117. Sitzung wird am 22. Dezember veröffentlicht.</p>"
    items = parse_session(XML.decode().replace("</rede>\n</tages", f"</rede>{note}</tages").encode()).items
    assert [item.complete for item in items] == [False, True]


def test_ending_a_debate_is_not_a_result():
    raw = {**DEBATE, "ergebnis": {"text": "Die Aussprache wurde geschlossen.", "zitate": ["in zweiter Beratung angenommen"]}}
    assert check_debate(raw, parse_session(XML).items[0])[0]["ergebnis"] is None


def test_a_slightly_wrong_quote_becomes_the_original_sentence():
    speech = "Guten Tag. Deshalb ist Inklusion keine Aufgabe für ein Ministerium allein. Danke."
    original = "Deshalb ist Inklusion keine Aufgabe für ein Ministerium allein."
    assert find_passage("Inklusion ist keine Aufgabe für ein Ministerium allein", speech) == original
    assert find_passage("Inklusion ist eine Aufgabe der Länder und Kommunen", speech) is None


def test_a_referral_is_not_reported_as_a_rejection():
    item = parse_session(XML).items[0]
    item.chair += "\nInterfraktionell wird die Überweisung der Vorlage vorgeschlagen."
    referral = "wird die Überweisung der Vorlage vorgeschlagen"
    results = [
        check_debate({"ergebnis": {"text": text, "zitate": quotes}}, item)[0]["ergebnis"]
        for text, quotes in (
            ("Der Antrag wurde abgelehnt.", [referral]),
            ("Der Antrag wurde überwiesen.", [referral]),
            ("Überwiesen, das Gesetz angenommen.", [referral, "in zweiter Beratung angenommen"]),
        )
    ]
    assert [result is not None for result in results] == [False, True, True]
