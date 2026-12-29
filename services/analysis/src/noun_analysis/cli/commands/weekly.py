"""Summarise one sitting week with an LLM."""

import asyncio
import json
import os
from datetime import date, datetime, timedelta
from pathlib import Path

import click
import httpx

from bundestag_mcp.client import BundestagMCPClient
from noun_analysis.weekly.inference import MODEL, InferenceClient
from noun_analysis.weekly.protocol_xml import Session, parse_session
from noun_analysis.weekly.summarize import summarize_week, to_markdown, week_bounds


async def fetch_sessions(server: str, monday: date, sunday: date, wahlperiode: int) -> list[Session]:
    async with BundestagMCPClient(server) as mcp:
        protocols = await mcp.get_all_protocol_ids(
            wahlperiode=wahlperiode, date_from=monday.isoformat(), date_to=sunday.isoformat()
        )
    sessions = []
    async with httpx.AsyncClient(timeout=120, follow_redirects=True) as http:
        for protocol in protocols:
            url = protocol.get("fundstelle", {}).get("xml_url")
            if not url:
                raise click.ClickException(f"Protokoll {protocol.get('dokumentnummer')} hat noch kein XML")
            response = await http.get(url)
            response.raise_for_status()
            sessions.append(parse_session(response.content))
    return sessions


def publish(summary: dict, directory: Path) -> None:
    """Write the week for the website, without the review notes, and rebuild the list of weeks."""
    directory.mkdir(parents=True, exist_ok=True)
    public = {key: value for key, value in summary.items() if key not in ("pruefung", "modell")}
    (directory / f"{summary['von']}.json").write_text(
        json.dumps(public, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8"
    )
    index = []
    for path in sorted(directory.glob("2*.json"), reverse=True):
        week = json.loads(path.read_text(encoding="utf-8"))
        titles = {debate["id"]: debate["titel"] for debate in week["debatten"]}
        index.append(
            {
                "von": week["von"],
                "tage": [session["datum"] for session in week["sitzungen"]],
                "debatten": len(week["debatten"]),
                "themen": [titles[debate_id] for debate_id in week["schwerpunkte"]],
            }
        )
    (directory / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


@click.command("weekly-summary")
@click.option("--week", type=click.DateTime(["%Y-%m-%d"]), help="Any day of the week (default: last week)")
@click.option("--xml", "xml_files", multiple=True, type=click.Path(exists=True, path_type=Path), help="Use local protocol XML instead of downloading")
@click.option("--wahlperiode", default=21, show_default=True)
@click.option("--model", default=MODEL, show_default=True)
@click.option("--output", "-o", type=click.Path(file_okay=False, path_type=Path), required=True)
@click.option("--publish-to", type=click.Path(file_okay=False, path_type=Path), help="Also write the week for the website, e.g. apps/wrapped/public/data/woche")
@click.pass_context
def weekly_summary(ctx, week: datetime | None, xml_files: tuple[Path, ...], wahlperiode: int, model: str, output: Path, publish_to: Path | None):
    """Summarise a sitting week as JSON and Markdown; does nothing in a week without sittings.

    Needs the API key in MISTRAL_API_KEY.
    """
    token = os.getenv("MISTRAL_API_KEY")
    if not token:
        raise click.ClickException("MISTRAL_API_KEY is not set")

    async def run() -> dict | None:
        if xml_files:
            sessions = [parse_session(path.read_bytes()) for path in xml_files]
        else:
            day = week.date() if week else date.today() - timedelta(days=7)
            sessions = await fetch_sessions(ctx.obj["server"], *week_bounds(day), wahlperiode)
        if not sessions:
            return None
        sessions.sort(key=lambda session: session.date)
        async with InferenceClient(token, model) as client:
            return await summarize_week(sessions, client)

    summary = asyncio.run(run())
    if summary is None:
        click.echo("No sitting in this week, nothing to summarise.")
        return
    output.mkdir(parents=True, exist_ok=True)
    target = output / f"woche-{summary['von']}"
    target.with_suffix(".json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    target.with_suffix(".md").write_text(to_markdown(summary), encoding="utf-8")
    if publish_to:
        publish(summary, publish_to)
    click.echo(
        f"{len(summary['debatten'])} debates, {len(summary['pruefung']['verworfen'])} statements dropped, "
        f"{summary['modell']['prompt_tokens']} + {summary['modell']['completion_tokens']} tokens -> {target}.json/.md"
    )
