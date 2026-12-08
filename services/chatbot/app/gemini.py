"""Google Gemini conversation loop with read-only CRM tools."""

from __future__ import annotations

from typing import Any

from google import genai
from google.genai import types

from .config import get_settings
from .tools import SYSTEM_INSTRUCTION, TOOLS, execute_tool


def _history_contents(history: list[dict[str, Any]] | None) -> list[types.Content]:
    contents: list[types.Content] = []
    for item in (history or [])[-8:]:
        role = "model" if item.get("role") == "assistant" else "user"
        content = str(item.get("content") or "").strip()
        if content:
            contents.append(types.Content(role=role, parts=[types.Part.from_text(text=content)]))
    return contents


def answer_general(message: str, history: list[dict[str, Any]]) -> str:
    settings = get_settings()
    client = genai.Client(api_key=settings.google_api_key)
    contents = _history_contents(history)
    contents.append(types.Content(role="user", parts=[types.Part.from_text(text=message)]))
    response = client.models.generate_content(
        model=settings.gemini_model,
        contents=contents,
        config=types.GenerateContentConfig(
            system_instruction=(
                "Answer general questions clearly. Match the user's language when practical. "
                "State uncertainty when appropriate. You have no access to CRM records or live web data."
            ),
        ),
    )
    return (response.text or "").strip() or "I couldn't generate an answer. Try rephrasing your question."


def answer(
    message: str,
    history: list[dict[str, Any]] | None = None,
    customer_email: str | None = None,
) -> tuple[str, list[str]]:
    """Return (reply, tool names used). Raises when Gemini is unavailable."""
    settings = get_settings()
    client = genai.Client(api_key=settings.google_api_key)

    instruction = SYSTEM_INSTRUCTION
    if customer_email:
        instruction += f"\nThe signed-in CRM user is {customer_email}. Do not treat this as a customer email unless the user asks about their own order."

    contents = _history_contents(history)
    contents.append(types.Content(role="user", parts=[types.Part.from_text(text=message)]))

    config = types.GenerateContentConfig(
        tools=TOOLS,
        system_instruction=instruction,
        temperature=0.2,
        max_output_tokens=800,
    )

    tools_used: list[str] = []
    for _ in range(max(1, settings.max_tool_rounds)):
        response = client.models.generate_content(
            model=settings.gemini_model,
            contents=contents,
            config=config,
        )
        candidates = response.candidates or []
        if not candidates:
            return "I couldn't generate a reply just now. Please try again.", tools_used

        parts = candidates[0].content.parts or []
        calls = [part.function_call for part in parts if part.function_call]
        if calls:
            contents.append(candidates[0].content)
            tool_parts = []
            for call in calls:
                name = call.name or ""
                tools_used.append(name)
                result = execute_tool(name, dict(call.args or {}))
                tool_parts.append(
                    types.Part(
                        function_response=types.FunctionResponse(
                            name=name, response={"result": result}
                        )
                    )
                )
            contents.append(types.Content(role="tool", parts=tool_parts))
            continue

        text = "".join(part.text or "" for part in parts).strip()
        return text or "I couldn't find an answer in the CRM.", tools_used

    return "I couldn't finish that CRM lookup. Please try a shorter question.", tools_used
