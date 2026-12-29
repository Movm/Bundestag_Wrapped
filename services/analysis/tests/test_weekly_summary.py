import json
from datetime import date

import httpx
import pytest
from click.testing import CliRunner

from noun_analysis.cli import main
from noun_analysis.cli.commands import weekly
from noun_analysis.weekly.inference import InferenceClient, parse_json_object
from noun_analysis.weekly.protocol_xml import AgendaItem, parse_session
from noun_analysis.weekly.summarize import _check_decision, _plain_names, check_debate, find_passage, is_quoting_others, quote_matches, summarize_week, to_markdown, week_bounds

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
    "beschluesse": [{"gegenstand": "Testgesetz", "ausgang": "angenommen", "zitat": "in zweiter Beratung angenommen"}],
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
    assert [d["ausgang"] for d in debate["beschluesse"]] == ["angenommen"]


def test_drops_a_result_the_chair_did_not_state():
    raw = {**DEBATE, "beschluesse": [{"gegenstand": "Testgesetz", "ausgang": "abgelehnt", "zitat": "in zweiter Beratung abgelehnt worden"}]}
    debate, dropped = check_debate(raw, parse_session(XML).items[0])
    assert debate["beschluesse"] == []
    assert any(reason.startswith("Beschluss") for reason in dropped)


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


def test_a_slightly_wrong_quote_becomes_the_original_sentence():
    speech = "Guten Tag. Deshalb ist Inklusion keine Aufgabe für ein Ministerium allein. Danke."
    original = "Deshalb ist Inklusion keine Aufgabe für ein Ministerium allein."
    assert find_passage("Inklusion ist keine Aufgabe für ein Ministerium allein", speech) == original
    assert find_passage("Inklusion ist eine Aufgabe der Länder und Kommunen", speech) is None


def decide(chair, **decision):
    item = parse_session(XML).items[0]
    item.chair = chair
    decisions = check_debate({"beschluesse": [{"gegenstand": "Antrag"} | decision]}, item)[0]["beschluesse"]
    return decisions[0] if decisions else None


def test_a_referral_is_not_reported_as_a_rejection():
    chair = "Interfraktionell wird die Überweisung der Vorlage vorgeschlagen."
    assert decide(chair, ausgang="abgelehnt", zitat=chair) is None
    assert decide(chair, ausgang="überwiesen", zitat=chair)["ausgang"] == "überwiesen"


def test_adopting_a_recommendation_to_reject_rejects_the_motion():
    chair = "Der Ausschuss empfiehlt, den Antrag abzulehnen. Mit Ja haben gestimmt 307, mit Nein 177, Enthaltungen 79. Damit ist die Beschlussempfehlung angenommen."
    quote = chair.split(". ", 1)[1]
    votes = {"ja": 307, "nein": 177, "enthaltung": 79}
    decision = decide(chair, ausgang="abgelehnt", ablehnung_empfohlen=True, zitat=quote, stimmen=votes)
    assert decision["ablehnung_empfohlen"] and decision["stimmen"] == votes
    assert decide(chair, ausgang="angenommen", ablehnung_empfohlen=True, zitat=quote) is None
    assert decide(chair, ausgang="angenommen", zitat=quote) is None
    assert decide(chair, ausgang="abgelehnt", zitat=quote) is None
    assert "stimmen" not in decide(chair, ausgang="abgelehnt", ablehnung_empfohlen=True, zitat=quote, stimmen={**votes, "ja": 370})


def test_factions_count_only_if_the_chair_named_them_in_the_vote():
    chair = "Wer stimmt dafür? Die Koalitionsfraktionen. Dagegen? Die AfD. Damit ist der Gesetzentwurf angenommen."
    vote = {"ausgang": "angenommen", "zitat": "Damit ist der Gesetzentwurf angenommen", "dafuer": ["CDU/CSU", "SPD"]}
    assert decide(chair, **vote, dagegen=["AfD"])["dafuer"] == ["CDU/CSU", "SPD"]
    assert "dagegen" not in decide(chair, **vote, dagegen=["AfD", "Bündnis 90/Die Grünen"])


def test_a_rejected_motion_is_named_itself_not_by_the_recommendation():
    chair = "Damit ist die Beschlussempfehlung angenommen."
    vote = {"ausgang": "abgelehnt", "ablehnung_empfohlen": True, "zitat": chair}
    assert decide(chair, **vote, gegenstand="Antrag der GRÜNEN zur Pflege, Drucksache 21/9861")["gegenstand"] == "Antrag der Grünen zur Pflege"
    assert decide(chair, **vote, gegenstand="Empfehlung, den Antrag abzulehnen") is None


def test_publishing_keeps_review_notes_out_and_lists_the_newest_week_first(tmp_path):
    debate = {"id": "21/1#1", "titel": "Pflege"}
    for monday in ("2026-03-02", "2026-12-14"):
        weekly.publish(
            {"von": monday, "sitzungen": [{"nummer": "21/1", "datum": monday}], "schwerpunkte": ["21/1#1"],
             "debatten": [debate], "pruefung": {"verworfen": ["falsch"]}, "modell": {}},
            tmp_path,
        )
    index = json.loads((tmp_path / "index.json").read_text())
    assert [week["von"] for week in index] == ["2026-12-14", "2026-03-02"]
    assert index[0]["themen"] == ["Pflege"]
    assert "falsch" not in (tmp_path / "2026-03-02.json").read_text()


def test_the_majority_decides_which_side_was_for_the_motion():
    chair = "Zustimmung von CDU/CSU, SPD und AfD, Ablehnung von Grünen und Linken. Die Beschlussempfehlung ist angenommen."
    sides = [["CDU/CSU", "SPD", "AfD"], ["GRÜNE", "DIE LINKE"]]
    vote = {"ausgang": "abgelehnt", "ablehnung_empfohlen": True, "zitat": "Die Beschlussempfehlung ist angenommen."}
    for ayes, noes in (sides, sides[::-1]):
        decision = decide(chair, **vote, dafuer=ayes, dagegen=noes)
        assert (decision["dafuer"], decision["dagegen"]) == (["GRÜNE", "DIE LINKE"], ["CDU/CSU", "SPD", "AfD"])
    law = {"ausgang": "angenommen", "zitat": "Der Gesetzentwurf ist angenommen."}
    assert "dafuer" not in decide(chair.replace("Die Beschlussempfehlung", "Der Gesetzentwurf"), **law, dafuer=sides[1], dagegen=sides[0])


def test_faction_names_are_written_as_in_running_text():
    assert _plain_names("DIE LINKE und die GRÜNEN, von LINKEN") == "Die Linke und die Grünen, von Linken"


def test_not_adopted_means_rejected():
    chair = "Damit ist der Entschließungsantrag nicht angenommen."
    assert decide(chair, ausgang="abgelehnt", zitat=chair)["ausgang"] == "abgelehnt"
    assert decide(chair, ausgang="angenommen", zitat=chair) is None


def test_a_roll_call_is_found_by_title_and_reports_the_final_count():
    vote = """<p klasse="J">Wir stimmen namentlich ab über den Antrag „Schattenflotte bekämpfen“.</p></tagesordnungspunkt>
<tagesordnungspunkt top-id="Tagesordnungspunkt 9"><p klasse="J">Ergebnis zu dem Antrag „Schattenflotte bekämpfen“:</p>
<p klasse="J">Es wurden 561 Stimmkarten abgegeben. Mit Ja 310, mit Nein 249, Enthaltungen 2. Der Antrag ist angenommen.</p>
<p klasse="AL_Vorspann_1">Endgültiges Ergebnis</p><p klasse="AL_Vorspann_2">Abgegebene Stimmen: 558;</p>
<p klasse="AL_Vorspann_3">ja: 309</p><p klasse="AL_Vorspann_3">nein: 247</p><p klasse="AL_Vorspann_3">enthalten: 2</p></tagesordnungspunkt>
<tagesordnungspunkt top-id="Zusatzpunkt 2">"""
    item = parse_session(XML.decode().replace('</tagesordnungspunkt>\n<tagesordnungspunkt top-id="Zusatzpunkt 2">', vote).encode()).items[0]
    decision = {"gegenstand": "Antrag", "ausgang": "angenommen", "stimmen": {"ja": 310, "nein": 249, "enthaltung": 2},
                "zitat": "Mit Ja 310, mit Nein 249, Enthaltungen 2. Der Antrag ist angenommen."}
    checked = check_debate({"beschluesse": [decision]}, item)[0]["beschluesse"]
    assert checked[0]["stimmen"] == {"ja": 309, "nein": 247, "enthaltung": 2}


def test_a_dispute_about_the_lead_committee_does_not_leave_the_referral_open():
    chair = "Interfraktionell wird Überweisung der Vorlage vorgeschlagen. Die Federführung ist jedoch strittig."
    assert decide(chair, ausgang="offen", zitat="Interfraktionell wird Überweisung der Vorlage vorgeschlagen.")["ausgang"] == "überwiesen"


def test_a_decision_links_its_document_and_the_recommendation_on_it():
    titles = """<p klasse="T_NaS">a) Zweite Beratung des Entwurfs eines Gesetzes</p><p klasse="T_Drs">Drucksache 21/1000</p>
<p klasse="T_NaS">Beschlussempfehlung und Bericht des Ausschusses</p><p klasse="T_Drs">Drucksache 21/9000</p>
<p klasse="T_ZP_NaS">b) Beratung der Beschlussempfehlung zu dem Antrag</p><p klasse="T_Drs">Drucksachen 21/2000, 21/9100</p>
<p klasse="T_NaS">c) Beratung des Antrags</p><p klasse="T_Drs">Drucksache 21/3000</p>"""
    xml = XML.decode().replace('<tagesordnungspunkt top-id="Zusatzpunkt 2">', f'<tagesordnungspunkt top-id="Zusatzpunkt 2">{titles}')
    item = parse_session(xml.encode()).items[-1]
    item.chair = "Dann verfahren wir so wie vorgeschlagen."

    def sources(number):
        raw = {"gegenstand": number, "drucksache": number, "ausgang": "überwiesen", "zitat": item.chair}
        decision = check_debate({"beschluesse": [raw]}, item)[0]["beschluesse"][0]
        return decision.get("drucksache"), decision.get("beschlussempfehlung")

    assert sources("21/1000") == ("21/1000", "21/9000")
    assert sources("21/2000") == ("21/2000", "21/9100")
    assert sources("21/3000") == ("21/3000", None)
    assert sources("21/7777") == (None, None)


def test_votes_that_waited_for_a_roll_call_go_back_to_their_debate():
    def item(name, title, *chair):
        lines = "".join(f'<p klasse="J">{line}</p>' for line in chair)
        return f'<tagesordnungspunkt top-id="{name}"><p klasse="T_NaS">{title}</p>{lines}</tagesordnungspunkt>'

    xml = f"""<dbtplenarprotokoll wahlperiode="21" sitzung-nr="1" sitzung-datum="01.10.2026"><sitzungsverlauf>
{item("TOP 1", "Gesetz Drucksache 21/1000", "Ich eröffne die namentliche Abstimmung.")}
{item("TOP 2", "Antrag Drucksache 21/2000", "Die Vorlage auf Drucksache 21/2000 wird überwiesen.", "Ich komme zurück zum Gesetz auf Drucksache 21/1000.", "Das Ergebnis lautet:", "Abgegebene Stimmkarten 500.", "Dritte Beratung", "Damit ist der Gesetzentwurf angenommen.", "Wir stimmen namentlich ab über den Entschließungsantrag auf Drucksache 21/1001.")}
{item("TOP 3", "Bericht Drucksache 21/3000", "Ergebnis zu Drucksache 21/1001:", "Abgegebene Stimmkarten 501.", "Damit ist der Entschließungsantrag abgelehnt.", "Das Wort hat Frau Beispiel.", "Der Bericht ist angenommen.")}
</sitzungsverlauf></dbtplenarprotokoll>"""
    first, second, third = parse_session(xml.encode()).items
    assert "Damit ist der Gesetzentwurf angenommen." in first.chair
    assert "Damit ist der Entschließungsantrag abgelehnt." in first.chair
    assert "überwiesen" not in first.chair and "Bericht" not in first.chair
    assert "Später verkündet" not in second.chair + third.chair


def test_an_interrupted_item_and_a_result_without_a_number_find_their_debate():
    def item(name, title, *chair):
        lines = "".join(f'<p klasse="J">{line}</p>' for line in chair)
        return f'<tagesordnungspunkt top-id="{name}">{title and f"""<p klasse="T_NaS">{title}</p>"""}{lines}</tagesordnungspunkt>'

    xml = f"""<dbtplenarprotokoll wahlperiode="21" sitzung-nr="1" sitzung-datum="01.10.2026"><sitzungsverlauf>
{item("TOP 1", "Gesetz Drucksache 21/1000", "Ich unterbreche kurz.")}
{item("TOP 2", "Immunität Drucksache 21/2000", "Der Vollzug wird genehmigt.")}
{item("TOP 1", "", "Ich eröffne die namentliche Abstimmung.")}
{item("TOP 3", "Bericht Drucksache 21/3000", "Ergebnis der Abstimmung zum Straßenverkehr:", "Abgegebene Stimmkarten 501. Der Gesetzentwurf ist abgelehnt.")}
</sitzungsverlauf></dbtplenarprotokoll>"""
    first, second, rest, _ = parse_session(xml.encode()).items
    assert "Ich eröffne" in first.chair and not rest.chair
    assert first.chair.endswith("Der Gesetzentwurf ist abgelehnt.")
    assert "Später" not in second.chair


def test_a_bill_declared_settled_is_neither_adopted_nor_rejected():
    chair = (
        "Der Ausschuss empfiehlt, den Gesetzentwurf für erledigt zu erklären. Die Beschlussempfehlung ist angenommen."
    )
    item = AgendaItem("21/1#1", "TOP 1", "Diäten", chair=chair)
    decision = {"gegenstand": "Gesetzentwurf", "zitat": "Die Beschlussempfehlung ist angenommen."}
    assert _check_decision(decision | {"ausgang": "angenommen"}, item) is None
    assert _check_decision(decision | {"ausgang": "abgelehnt", "ablehnung_empfohlen": True}, item) is None


def test_a_sentence_opening_with_a_word_in_marks_is_the_speakers_own():
    source = "„Reform“ ist die Antwort, nicht die Abschaffung. Sie sagen: „Die Steuer muss ganz weg.“"
    assert not is_quoting_others("„Reform“ ist die Antwort, nicht die Abschaffung.", source)
    assert is_quoting_others("Die Steuer muss ganz weg.", source)
