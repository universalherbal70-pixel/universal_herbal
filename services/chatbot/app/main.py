"""FastAPI entry point for the Universal Herbal CRM chatbot."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from . import db, gemini, rules
from .config import get_settings

logger = logging.getLogger("uh.chatbot")


@asynccontextmanager
async def lifespan(_: FastAPI):
    yield
    db.close_pool()


settings = get_settings()
app = FastAPI(title="Universal Herbal CRM Chatbot", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.cors_origin.split(",") if origin.strip()],
    allow_methods=["POST", "GET", "OPTIONS"],
    allow_headers=["content-type", "x-chatbot-key"],
)


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    history: list[ChatMessage] = Field(default_factory=list, max_length=20)
    customer_email: str | None = Field(default=None, max_length=200)
    mode: Literal["crm", "general"] = "crm"


class ChatResponse(BaseModel):
    reply: str
    source: Literal["gemini", "rules"]
    tools: list[str] = Field(default_factory=list)


def verify_key(x_chatbot_key: str | None = Header(default=None, alias="X-Chatbot-Key")) -> None:
    expected = get_settings().chatbot_api_key
    if expected and x_chatbot_key != expected:
        raise HTTPException(status_code=401, detail="Invalid chatbot key")


@app.get("/health")
def health() -> dict[str, object]:
    return {
        "status": "ok",
        "gemini": bool(get_settings().google_api_key),
        "model": get_settings().gemini_model,
    }


@app.post("/chat", response_model=ChatResponse)
def chat(payload: ChatRequest, _: None = Depends(verify_key)) -> ChatResponse:
    history = [item.model_dump() for item in payload.history]
    if payload.mode == "general":
        if get_settings().google_api_key:
            try:
                return ChatResponse(reply=gemini.answer_general(payload.message, history), source="gemini")
            except Exception as error:
                logger.warning("General Gemini request failed: %s", type(error).__name__)
        raise HTTPException(status_code=503, detail="General questions are temporarily unavailable.")

    email = payload.customer_email.strip() or None if payload.customer_email else None

    if get_settings().google_api_key:
        try:
            reply, tools = gemini.answer(payload.message, history, email)
            return ChatResponse(reply=reply, source="gemini", tools=tools)
        except Exception as error:
            # A key/API outage must not stop "where is my order?" from working.
            logger.warning("Gemini failed, using CRM rules: %s", error)

    reply, tools = rules.answer(payload.message, email)
    return ChatResponse(reply=reply, source="rules", tools=tools)
