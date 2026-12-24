import { GoogleGenAI } from '@google/genai';
import type { NormalizedInboundMessage } from '../channels/types.ts';
import type { InboxMessageRecord, SalonOutlet } from '../inbox/types.ts';
import { BOOKING_TOOL_DEFINITIONS, executeBookingTool } from '../booking/tools.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env['GEMINI_API_KEY'] || '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export interface AgentTurnOutcome {
  replyText: string;
  toolSummary: string | null;
  handedOff: boolean;
  nextInteractionId: string | null;
}

/**
 * Channel-agnostic booking agent.
 * Accepts only NormalizedInboundMessage + SalonOutlet + conversation history.
 * Has ZERO dependency on WhatsApp, Meta Cloud API, Evolution API, or SMS.
 */
export async function runBookingAgentTurn(params: {
  message: NormalizedInboundMessage;
  salon: SalonOutlet;
  conversationId: number;
  customerDisplayName: string;
  history: InboxMessageRecord[];
  previousInteractionId: string | null;
}): Promise<AgentTurnOutcome> {
  const ai = getGeminiClient();
  const { message, salon, conversationId, customerDisplayName, history } = params;

  const todayISO = new Date().toLocaleDateString('en-CA', { timeZone: salon.timezone });
  const nowLocal = new Date().toLocaleString('en-US', { timeZone: salon.timezone });

  const systemInstruction = [
    `You are the booking concierge for "${salon.name}" (${salon.area}, ${salon.city}).`,
    `Salon timezone: ${salon.timezone}. Current local time: ${nowLocal} (today is ${todayISO}).`,
    `Business hours: ${salon.business_hours_open} to ${salon.business_hours_close}.`,
    `Currency: ${salon.currency_code}. Always quote prices in ${salon.currency_code} from list_services.`,
    `Customer display name: ${customerDisplayName}.`,
    'Rules:',
    '1. Always call list_services before quoting service names or prices.',
    '2. Always call check_slots before offering appointment times.',
    '3. Keep replies concise, warm, and mobile-friendly (2 to 4 short sentences max).',
    '4. Detect the customer language automatically (English, Nepali, Romanized Nepali, Hindi, etc.) and reply in that same language.',
    '5. If the customer asks for a custom group quote, refund, complaint, or explicitly asks to speak with a human/staff member, call request_human_handoff.',
    '6. Never mention internal IDs, channel adapters, databases, or tools to the customer.',
  ].join('\n');

  const priorTranscript = history
    .slice(-8)
    .map((m) => `${m.sender_type === 'customer' ? 'Guest' : 'Studio'}: ${m.text}`)
    .join('\n');

  const userContent = priorTranscript
    ? `Recent conversation:\n${priorTranscript}\n\nLatest guest message:\n${message.text}`
    : message.text;

  let input: Array<Record<string, unknown>> = [
    { type: 'user_input', content: [{ type: 'text', text: userContent }] },
  ];

  const toolsUsed: string[] = [];
  let handedOff = false;
  let finalText = '';
  let lastInteractionId: string | null = params.previousInteractionId;

  for (let stepIdx = 0; stepIdx < 5; stepIdx++) {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: input as never,
      system_instruction: systemInstruction,
      tools: BOOKING_TOOL_DEFINITIONS,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    lastInteractionId = interaction.id ?? lastInteractionId;
    const steps = (interaction.steps ?? []) as Array<Record<string, unknown>>;
    const functionCalls = steps.filter((s) => s['type'] === 'function_call');

    if (functionCalls.length === 0) {
      finalText = (interaction.output_text || '').trim();
      break;
    }

    const resultSteps: Array<Record<string, unknown>> = [];
    for (const call of functionCalls) {
      const name = String(call['name'] || '');
      const id = String(call['id'] || '');
      toolsUsed.push(name);
      const { output, handedOff: didHandoff } = await executeBookingTool({
        message,
        conversationId,
        toolName: name,
        args: call['arguments'],
      });
      if (didHandoff) handedOff = true;
      resultSteps.push({
        type: 'function_result',
        call_id: id,
        name,
        result: JSON.stringify(output),
      });
    }

    input = [...input, ...steps, ...resultSteps];
  }

  if (!finalText) {
    finalText = handedOff
      ? `I've paused automated replies and notified the ${salon.name} team. A staff member will reply shortly.`
      : 'I could not complete that request right now. Would you like me to connect you with a staff member?';
  }

  return {
    replyText: finalText.slice(0, 1500),
    toolSummary: toolsUsed.length > 0 ? toolsUsed.join(', ') : null,
    handedOff,
    nextInteractionId: lastInteractionId,
  };
}

export async function translateMessageText(params: {
  text: string;
  targetLocale: 'en' | 'ne';
}): Promise<string> {
  const ai = getGeminiClient();
  const targetName = params.targetLocale === 'ne' ? 'Nepali (Devanagari script)' : 'English';

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: params.text,
    system_instruction: `Translate the user's message accurately and naturally into ${targetName}. Return ONLY the translated text with no quotes, labels, or extra commentary.`,
    generation_config: { thinking_level: 'minimal' },
    store: false,
  });

  const translated = (interaction.output_text || '').trim();
  if (!translated) {
    throw new Error('Translation returned empty text.');
  }
  return translated;
}
