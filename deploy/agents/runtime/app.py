import asyncio
import hmac
import logging
import os
from typing import Literal

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

logging.basicConfig(level=os.getenv("LOG_LEVEL", "WARNING"))
logger = logging.getLogger("legalos.agent_runtime")

AGENT_RUNTIME_API_KEY = os.getenv("AGENT_RUNTIME_API_KEY", "")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
OPENAI_BASE_URL = os.getenv("OPENAI_BASE_URL", "")
OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")

AgentId = Literal["langgraph", "autogen", "crewai", "smolagents"]
app = FastAPI(title="Legal OS Agent Runtime", docs_url=None, redoc_url=None)


class AgentRunRequest(BaseModel):
    agent_id: AgentId
    system_prompt: str = Field(min_length=1, max_length=12000)
    prompt: str = Field(min_length=1, max_length=4000)


class AgentRunResponse(BaseModel):
    text: str


@app.get("/health")
def health() -> dict[str, object]:
    return {
        "status": "ok",
        "frameworks": ["langgraph", "autogen", "crewai", "smolagents"],
        "toolsEnabled": False,
    }


@app.post("/v1/run", response_model=AgentRunResponse)
async def run(request: AgentRunRequest, x_agent_runtime_key: str | None = Header(default=None)) -> AgentRunResponse:
    if len(AGENT_RUNTIME_API_KEY) < 32:
        raise HTTPException(status_code=503, detail="Agent runtime authentication is not configured securely.")
    if not x_agent_runtime_key or not hmac.compare_digest(x_agent_runtime_key, AGENT_RUNTIME_API_KEY):
        raise HTTPException(status_code=401, detail="Unauthorized.")
    if not OPENAI_API_KEY:
        raise HTTPException(status_code=503, detail="Agent model credentials are not configured.")

    try:
        text = await asyncio.to_thread(_run_agent, request)
    except Exception as error:
        logger.error("Agent runtime failed for %s (%s).", request.agent_id, type(error).__name__)
        raise HTTPException(status_code=502, detail="Agent runtime request failed.") from error

    if not text.strip():
        raise HTTPException(status_code=502, detail="Agent returned an empty response.")
    if len(text) > 20000:
        raise HTTPException(status_code=502, detail="Agent response exceeded the size limit.")
    return AgentRunResponse(text=text.strip())


def _run_agent(request: AgentRunRequest) -> str:
    if request.agent_id == "langgraph":
        return _run_langgraph(request.system_prompt, request.prompt)
    if request.agent_id == "autogen":
        return asyncio.run(_run_autogen(request.system_prompt, request.prompt))
    if request.agent_id == "crewai":
        return _run_crewai(request.system_prompt, request.prompt)
    if request.agent_id == "smolagents":
        return _run_smolagents(request.system_prompt, request.prompt)
    raise ValueError(f"Unsupported agent: {request.agent_id}")


def _model_kwargs() -> dict[str, object]:
    kwargs: dict[str, object] = {
        "model": OPENAI_MODEL,
        "api_key": OPENAI_API_KEY,
        "temperature": 0.2,
    }
    if OPENAI_BASE_URL:
        kwargs["base_url"] = OPENAI_BASE_URL
    return kwargs


def _run_langgraph(system_prompt: str, prompt: str) -> str:
    from langchain_core.messages import HumanMessage, SystemMessage
    from langchain_openai import ChatOpenAI
    from langgraph.graph import END, START, MessagesState, StateGraph

    model = ChatOpenAI(**_model_kwargs(), max_tokens=2048)
    graph = StateGraph(MessagesState)
    graph.add_node("respond", lambda state: {"messages": [model.invoke(state["messages"])]})
    graph.add_edge(START, "respond")
    graph.add_edge("respond", END)
    result = graph.compile().invoke({
        "messages": [SystemMessage(content=system_prompt), HumanMessage(content=prompt)]
    })
    return str(result["messages"][-1].content)


async def _run_autogen(system_prompt: str, prompt: str) -> str:
    from autogen_agentchat.agents import AssistantAgent
    from autogen_ext.models.openai import OpenAIChatCompletionClient

    kwargs: dict[str, object] = {
        "model": OPENAI_MODEL,
        "api_key": OPENAI_API_KEY,
        "temperature": 0.2,
        "max_tokens": 2048,
    }
    if OPENAI_BASE_URL:
        kwargs["base_url"] = OPENAI_BASE_URL
    model_client = OpenAIChatCompletionClient(**kwargs)
    try:
        agent = AssistantAgent(
            name="legal_os_assistant",
            model_client=model_client,
            system_message=system_prompt,
            tools=[],
            reflect_on_tool_use=False,
        )
        result = await agent.run(task=prompt)
        return str(result.messages[-1].content)
    finally:
        await model_client.close()


def _run_crewai(system_prompt: str, prompt: str) -> str:
    from crewai import Agent, Crew, LLM, Process, Task

    llm_kwargs: dict[str, object] = {
        "model": f"openai/{OPENAI_MODEL}",
        "api_key": OPENAI_API_KEY,
    }
    if OPENAI_BASE_URL:
        llm_kwargs["base_url"] = OPENAI_BASE_URL
    agent = Agent(
        role="Legal OS internal assistant",
        goal="Produce a careful, source-grounded response for internal review.",
        backstory=system_prompt,
        llm=LLM(**llm_kwargs),
        tools=[],
        allow_delegation=False,
        allow_code_execution=False,
        cache=False,
        max_iter=1,
        verbose=False,
    )
    task = Task(
        description=prompt,
        expected_output="A concise response grounded only in the supplied context.",
        agent=agent,
    )
    result = Crew(
        agents=[agent],
        tasks=[task],
        process=Process.sequential,
        cache=False,
        memory=False,
        verbose=False,
    ).kickoff()
    return str(result)


def _run_smolagents(system_prompt: str, prompt: str) -> str:
    from smolagents import OpenAIModel, Tool, ToolCallingAgent

    class ReturnAnswerTool(Tool):
        name = "return_answer"
        description = "Return the completed answer as text. This tool performs no external actions."
        inputs = {"answer": {"type": "string", "description": "The complete answer."}}
        output_type = "string"

        def forward(self, answer: str) -> str:
            return answer

    model_kwargs: dict[str, object] = {
        "model_id": OPENAI_MODEL,
        "api_key": OPENAI_API_KEY,
    }
    if OPENAI_BASE_URL:
        model_kwargs["api_base"] = OPENAI_BASE_URL
    agent = ToolCallingAgent(
        tools=[ReturnAnswerTool()],
        model=OpenAIModel(**model_kwargs),
        max_steps=1,
        verbosity_level=0,
    )
    result = agent.run(
        f"{system_prompt}\n\nReturn the complete response by calling return_answer exactly once.\n\n{prompt}"
    )
    return str(result)
