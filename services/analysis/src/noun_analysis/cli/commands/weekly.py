"""Summarise one sitting week with an LLM."""

import asyncio
import json
import os
from datetime import date, datetime, timedelta
from pathlib import Path

import click
import httpx

from bundestag_mcp.client import BundestagMCPClient
from noun_analysis.weekly.inference import BASE_URL, MODEL, InferenceClient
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


@click.command("weekly-summary")
@click.option("--week", type=click.DateTime(["%Y-%m-%d"]), help="Any day of the week (default: last week)")
@click.option("--xml", "xml_files", multiple=True, type=click.Path(exists=True, path_type=Path), help="Use local protocol XML instead of downloading")
@click.option("--wahlperiode", default=21, show_default=True)
@click.option("--model", default=MODEL, show_default=True)
@click.option("--base-url", default=BASE_URL, show_default=True)
@click.option("--output", "-o", type=click.Path(file_okay=False, path_type=Path), required=True)
@click.pass_context
def weekly_summary(ctx, week: datetime | None, xml_files: tuple[Path, ...], wahlperiode: int, model: str, base_url: str, output: Path):
    """Summarise a sitting week as JSON and Markdown; does nothing in a week without sittings.

    Needs the API token in HETZNER_INFERENCE_TOKEN.
    """
    token = os.getenv("HETZNER_INFERENCE_TOKEN")
    if not token:
        raise click.ClickException("HETZNER_INFERENCE_TOKEN is not set")

    async def run() -> dict | None:
        if xml_files:
            sessions = [parse_session(path.read_bytes()) for path in xml_files]
        else:
            day = week.date() if week else date.today() - timedelta(days=7)
            sessions = await fetch_sessions(ctx.obj["server"], *week_bounds(day), wahlperiode)
        if not sessions:
            return None
        sessions.sort(key=lambda session: session.date)
        async with InferenceClient(token, model, base_url) as client:
            return await summarize_week(sessions, client)

    summary = asyncio.run(run())
    if summary is None:
        click.echo("No sitting in this week, nothing to summarise.")
        return
    output.mkdir(parents=True, exist_ok=True)
    target = output / f"woche-{summary['von']}"
    target.with_suffix(".json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    target.with_suffix(".md").write_text(to_markdown(summary), encoding="utf-8")
    click.echo(
        f"{len(summary['debatten'])} debates, {len(summary['pruefung']['verworfen'])} statements dropped, "
        f"{summary['modell']['prompt_tokens']} + {summary['modell']['completion_tokens']} tokens -> {target}.json/.md"
    )
