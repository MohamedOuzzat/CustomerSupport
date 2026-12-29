"""HTTP API: uvicorn api.main:app --port 8010"""
import json
import logging
import threading
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator

from api.engines import load_engine
from src.router import Router

state = {}
log = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def lifespan(app):
    state["router"] = Router()
    state["engine"] = load_engine()
    log.info("Engine: %s", state["engine"].label)
    yield
    state.clear()


app = FastAPI(title="Customer Support Assistant API", lifespan=lifespan)


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class ChatRequest(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=50)

    @field_validator("messages")
    @classmethod
    def ends_with_question(cls, messages):
        if messages[-1].role != "user" or not messages[-1].content.strip():
            raise ValueError("the last message must be a non-empty user message")
        return messages


@app.get("/health")
def health():
    engine = state["engine"]
    return {"status": "ok", "engine": engine.name, "label": engine.label}


@app.get("/topics")
def topics():
    return state["router"].topics()


@app.post("/chat")
def chat(body: ChatRequest, request: Request):
    """Stream newline-delimited JSON: one `route`, many `token`, then `done`."""
    history = [m.model_dump() for m in body.messages[-7:]]
    if history[0]["role"] == "assistant":
        history = history[1:]
    routed = state["router"].route(history[-1]["content"])

    def events():
        stop_event = threading.Event()
        route = {k: v for k, v in routed.items() if k != "answer"}
        yield json.dumps({"type": "route", **route}) + "\n"
        try:
            for piece in state["engine"].stream(history, routed, stop_event):
                yield json.dumps({"type": "token", "text": piece}) + "\n"
            yield json.dumps({"type": "done"}) + "\n"
        except Exception:
            log.exception("Generation failed")
            yield json.dumps({"type": "error", "message": "The assistant could not finish its reply."}) + "\n"
        finally:
            stop_event.set()

    return StreamingResponse(events(), media_type="application/x-ndjson")
