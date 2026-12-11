export class MockAIProvider {
  name = "mock";

  async generate({ prompt }) {
    const normalized = prompt.toLowerCase();

    let answer;

    if (normalized.includes("delay")) {
      answer =
        "I can help review delayed shipments. Check shipment status, latest tracking events, route conditions and driver assignment before taking dispatch action.";
    } else if (normalized.includes("fleet")) {
      answer =
        "Review active vehicle availability, maintenance status and driver assignments before planning additional fleet capacity.";
    } else {
      answer =
        "I can assist with logistics questions. Please provide a shipment identifier or describe the operational issue.";
    }

    return {
      text: answer,
      usage: {
        inputTokens: Math.ceil(prompt.length / 4),
        outputTokens: Math.ceil(answer.length / 4)
      }
    };
  }
}
