import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

import app


class AgentRuntimeTests(unittest.TestCase):
    def setUp(self) -> None:
        self.api_key_patch = patch.object(app, "AGENT_RUNTIME_API_KEY", "a" * 64)
        self.model_key_patch = patch.object(app, "OPENAI_API_KEY", "test-model-key")
        self.api_key_patch.start()
        self.model_key_patch.start()
        self.client = TestClient(app.app)

    def tearDown(self) -> None:
        self.api_key_patch.stop()
        self.model_key_patch.stop()

    def test_health_is_available_without_agent_credentials(self) -> None:
        response = self.client.get("/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {
            "status": "ok",
            "frameworks": ["langgraph", "autogen", "crewai", "smolagents"],
            "toolsEnabled": False,
        })

    def test_run_requires_internal_runtime_key(self) -> None:
        with patch.object(app, "_run_agent") as run_agent:
            response = self.client.post("/v1/run", json={
                "agent_id": "langgraph",
                "system_prompt": "Do not use tools.",
                "prompt": "Summarize the supplied context.",
            })
        self.assertEqual(response.status_code, 401)
        run_agent.assert_not_called()

    def test_run_dispatches_only_after_authentication(self) -> None:
        with patch.object(app, "_run_agent", return_value="Draft only") as run_agent:
            response = self.client.post(
                "/v1/run",
                headers={"X-Agent-Runtime-Key": "a" * 64},
                json={
                    "agent_id": "langgraph",
                    "system_prompt": "Do not use tools.",
                    "prompt": "Summarize the supplied context.",
                },
            )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"text": "Draft only"})
        run_agent.assert_called_once()

    def test_unknown_framework_is_rejected(self) -> None:
        response = self.client.post(
            "/v1/run",
            headers={"X-Agent-Runtime-Key": "a" * 64},
            json={
                "agent_id": "unknown",
                "system_prompt": "Do not use tools.",
                "prompt": "Summarize the supplied context.",
            },
        )
        self.assertEqual(response.status_code, 422)

    def test_langgraph_uses_a_single_read_only_model_node(self) -> None:
        from langchain_core.messages import AIMessage

        fake_model = SimpleNamespace(invoke=lambda messages: AIMessage(content="LangGraph response"))
        with patch("langchain_openai.ChatOpenAI", return_value=fake_model):
            result = app._run_langgraph("No tools.", "Summarize this context.")
        self.assertEqual(result, "LangGraph response")

    def test_autogen_is_created_without_tools(self) -> None:
        fake_client = SimpleNamespace(close=AsyncMock())
        fake_agent = SimpleNamespace(
            run=AsyncMock(return_value=SimpleNamespace(messages=[SimpleNamespace(content="AutoGen response")]))
        )
        with (
            patch("autogen_ext.models.openai.OpenAIChatCompletionClient", return_value=fake_client),
            patch("autogen_agentchat.agents.AssistantAgent", return_value=fake_agent) as assistant,
        ):
            result = app._run_agent(app.AgentRunRequest(
                agent_id="autogen",
                system_prompt="No tools.",
                prompt="Summarize this context.",
            ))
        self.assertEqual(result, "AutoGen response")
        self.assertEqual(assistant.call_args.kwargs["tools"], [])
        fake_client.close.assert_awaited_once()

    def test_crewai_disables_delegation_code_execution_and_cache(self) -> None:
        with (
            patch("crewai.Agent") as agent,
            patch("crewai.Crew") as crew,
            patch("crewai.LLM"),
            patch("crewai.Task"),
            patch("crewai.Process"),
        ):
            crew.return_value.kickoff.return_value = "CrewAI response"
            result = app._run_crewai("No tools.", "Summarize this context.")
        self.assertEqual(result, "CrewAI response")
        self.assertEqual(agent.call_args.kwargs["tools"], [])
        self.assertFalse(agent.call_args.kwargs["allow_delegation"])
        self.assertFalse(agent.call_args.kwargs["allow_code_execution"])

    def test_smolagents_uses_only_a_no_side_effect_response_tool(self) -> None:
        class FakeTool:
            pass

        with (
            patch("smolagents.Tool", FakeTool),
            patch("smolagents.OpenAIModel"),
            patch("smolagents.ToolCallingAgent") as agent,
        ):
            agent.return_value.run.return_value = "smolagents response"
            result = app._run_smolagents("No tools.", "Summarize this context.")
        self.assertEqual(result, "smolagents response")
        self.assertEqual(agent.call_args.kwargs["max_steps"], 1)
        self.assertEqual(len(agent.call_args.kwargs["tools"]), 1)
        self.assertEqual(agent.call_args.kwargs["tools"][0].name, "return_answer")


if __name__ == "__main__":
    unittest.main()
