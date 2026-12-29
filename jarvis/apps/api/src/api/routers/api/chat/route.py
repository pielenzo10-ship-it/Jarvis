from typing import Annotated, Literal

from env.agents import env as agent_env
from fastapi import APIRouter, Depends, HTTPException
from mistralai import agents
from pydantic import BaseModel, Field
from utils.mistral import (
    MistralNotConfiguredError,
    caller_credentials,
    mistral_api_url,
    mistral_app_token,
)

router = APIRouter()


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=32000)
    session_id: str | None = None


class ResumeRequest(BaseModel):
    session_id: str
    turn_id: str
    callback_id: str
    decision: Literal["allow", "deny"]


class CallbackResponse(BaseModel):
    id: str
    title: str | None
    kind: str
    turn_id: str


class ChatResponse(BaseModel):
    session_id: str
    turn_id: str
    status: Literal["completed", "blocked", "failed", "interrupted", "running"]
    text: str | None
    callbacks: list[CallbackResponse]
    error: str | None


def get_agent() -> agents.Agent:
    try:
        credentials = caller_credentials()
        if credentials is not None:
            return agents.Agent.load_from(
                agent_name=agent_env.agent_name,
                api_key=credentials.token,
                server_url=credentials.server_url,
            )
        return agents.Agent.load_from(
            agent_name=agent_env.agent_name,
            api_key=mistral_app_token(),
            server_url=mistral_api_url(),
        )
    except MistralNotConfiguredError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error


AgentDep = Annotated[agents.Agent, Depends(get_agent)]


def chat_response(state: agents.TurnState) -> ChatResponse:
    if isinstance(state, agents.Completed):
        status = "completed"
    elif isinstance(state, agents.Blocked):
        status = "blocked"
    elif isinstance(state, agents.Failed):
        status = "failed"
    elif isinstance(state, agents.Interrupted):
        status = "interrupted"
    else:
        status = "running"

    callbacks = []
    if isinstance(state, agents.Blocked):
        callbacks = [
            CallbackResponse(
                id=callback.id,
                title=callback.title,
                kind=callback.kind,
                turn_id=callback.turn_id,
            )
            for callback in state.callbacks
        ]

    return ChatResponse(
        session_id=state.session_id,
        turn_id=state.turn_id,
        status=status,
        text=state.text,
        callbacks=callbacks,
        error=state.error.message if isinstance(state, agents.Failed) else None,
    )


@router.post("", operation_id="chat_send")
async def send_message(request: ChatRequest, agent: AgentDep) -> ChatResponse:
    session = (
        agent.session(request.session_id)
        if request.session_id is not None
        else await agent.start_session()
    )
    turn = await session.send_message(request.message)
    state = await turn.result()
    return chat_response(state)


@router.post("/resume", operation_id="chat_resume")
async def resume_turn(request: ResumeRequest, agent: AgentDep) -> ChatResponse:
    turn = agent.session(request.session_id).turn(request.turn_id)
    current = await turn.get()
    callback = next(
        (item for item in getattr(current, "callbacks", ()) if item.id == request.callback_id),
        None,
    )
    if callback is None:
        raise HTTPException(status_code=409, detail="This callback is no longer open")

    if isinstance(callback, agents.OpenApproval):
        answer = agents.AllowApproval() if request.decision == "allow" else agents.DenyApproval()
    elif isinstance(callback, agents.OpenSignIn):
        request_ids = [item.id for item in callback.requests]
        answer = (
            agents.SignInAnswer(connected=request_ids)
            if request.decision == "allow"
            else agents.SignInAnswer(denied=request_ids)
        )
    else:
        raise HTTPException(status_code=400, detail="This callback cannot be answered here")

    result = await turn.answer(request.callback_id, answer)
    if isinstance(result, agents.NotFound):
        raise HTTPException(status_code=404, detail="This callback was not found")
    if isinstance(result, agents.AlreadySettled):
        raise HTTPException(status_code=409, detail="This callback was already answered")

    state = await turn.result(after=current)
    return chat_response(state)
