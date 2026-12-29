from collections.abc import Iterator

import pytest
from api.routers.api.chat.route import get_agent
from fastapi.testclient import TestClient
from mistralai import agents
from mistralai.vibe_agents.sdk.client.approval_requests import ApprovalTool
from utils.mistral import CallerCredentials, install_caller_credentials

from conftest import build_app


class FakeTurn:
    def __init__(self, current: agents.TurnState, following: agents.TurnState) -> None:
        self.current = current
        self.following = following
        self.answers: list[tuple[str, object]] = []

    async def result(self, after: object = None) -> agents.TurnState:
        return self.following

    async def get(self) -> agents.TurnState:
        return self.current

    async def answer(self, callback_id: str, answer: object) -> object:
        self.answers.append((callback_id, answer))
        return object()


class FakeSession:
    def __init__(self, turn: FakeTurn) -> None:
        self.fake_turn = turn
        self.message: str | None = None

    async def send_message(self, message: str) -> FakeTurn:
        self.message = message
        return self.fake_turn

    def turn(self, turn_id: str) -> FakeTurn:
        return self.fake_turn


class FakeAgent:
    def __init__(self, session: FakeSession) -> None:
        self.fake_session = session
        self.started = False

    async def start_session(self) -> FakeSession:
        self.started = True
        return self.fake_session

    def session(self, session_id: str) -> FakeSession:
        return self.fake_session


@pytest.fixture(autouse=True)
def caller_credentials() -> Iterator[None]:
    install_caller_credentials(
        lambda: CallerCredentials(server_url="https://gateway.test/v1/proxy", token="tok-caller")
    )
    yield
    install_caller_credentials(None)


def client_for(agent: FakeAgent) -> TestClient:
    app = build_app()
    app.dependency_overrides[get_agent] = lambda: agent
    return TestClient(app)


def completed(text: str = "Bonjour !") -> agents.Completed:
    return agents.Completed(
        session_id="session-1",
        turn_id="turn-1",
        cursor="cursor-1",
        text=text,
        output=None,
    )


def test_send_message_returns_the_agent_answer() -> None:
    turn = FakeTurn(completed(), completed())
    session = FakeSession(turn)
    agent = FakeAgent(session)

    response = client_for(agent).post("/api/chat", json={"message": "Salut"})

    assert response.status_code == 200
    assert response.json()["status"] == "completed"
    assert response.json()["text"] == "Bonjour !"
    assert session.message == "Salut"
    assert agent.started is True


def test_resume_answers_a_github_approval() -> None:
    tool = ApprovalTool(id="github", name="github_app", kind="connector")
    callback = agents.OpenApproval(
        id="callback-1",
        session_id="session-1",
        turn_id="turn-1",
        kind="approval",
        title="Allow GitHub?",
        request=agents.ApprovalRequest(tool=tool, title="Allow GitHub?"),
    )
    blocked = agents.Blocked(
        session_id="session-1",
        turn_id="turn-1",
        cursor="cursor-1",
        text=None,
        callbacks=(callback,),
    )
    turn = FakeTurn(blocked, completed("C’est fait"))
    agent = FakeAgent(FakeSession(turn))

    response = client_for(agent).post(
        "/api/chat/resume",
        json={
            "session_id": "session-1",
            "turn_id": "turn-1",
            "callback_id": "callback-1",
            "decision": "allow",
        },
    )

    assert response.status_code == 200
    assert response.json()["status"] == "completed"
    assert response.json()["text"] == "C’est fait"
    assert turn.answers[0][0] == "callback-1"
    assert isinstance(turn.answers[0][1], agents.AllowApproval)
