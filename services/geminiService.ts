import { GoogleGenAI, Chat, GenerateContentResponse } from "@google/genai";
import { MODEL_NAME, VIDEO_MODEL_FAST, VIDEO_MODEL_HQ, SYSTEM_INSTRUCTION, EXAM_SYSTEM_INSTRUCTION } from '../constants';
import { Attachment, Resource, StudentLevel } from '../types';

let chatSession: Chat | null = null;
let currentInstruction = SYSTEM_INSTRUCTION;
let genAI: GoogleGenAI | null = null;

// ── Geo-restriction bypass ────────────────────────────────────────────────────
// Intercept ALL fetch calls to generativelanguage.googleapis.com and redirect
// them through the backend proxy. This runs once when the module loads and
// allows users in geo-restricted regions (e.g. Hong Kong) to use the service.
if (typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1') {
  const _originalFetch = window.fetch.bind(window);
  (window as any).fetch = (url: RequestInfo | URL, options?: RequestInit) => {
    const urlStr = url.toString();
    if (urlStr.includes('generativelanguage.googleapis.com')) {
      const proxiedUrl = urlStr.replace(
        'https://generativelanguage.googleapis.com',
        window.location.origin + '/gemini-api'
      );
      return _originalFetch(proxiedUrl, options);
    }
    return _originalFetch(url, options);
  };
}

const getClient = () => {
  if (!process.env.API_KEY) {
    console.error("API_KEY is missing from environment variables.");
    throw new Error("API Key not found");
  }
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

export const initializeChat = (instruction: string = SYSTEM_INSTRUCTION, history: any[] = []) => {
  genAI = getClient();
  currentInstruction = instruction;

  chatSession = genAI.chats.create({
    model: MODEL_NAME,
    config: {
      systemInstruction: currentInstruction,
      temperature: 0.7,
      topK: 40,
      topP: 0.95,
    },
    history,
  });

  return chatSession;
};

export const getChatSession = (instruction?: string) => {
  if (!chatSession || (instruction && instruction !== currentInstruction)) {
    return initializeChat(instruction);
  }
  return chatSession;
};

export const resetChat = () => {
  chatSession = null;
};

export const sendMessageStream = async function* (message: string, attachments: Attachment[] = []) {
  const session = getChatSession();

  try {
    let msgPayload: any = { message };

    if (attachments.length > 0) {
      const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = attachments.map(att => ({
        inlineData: {
          mimeType: att.mimeType,
          data: att.data
        }
      }));
      parts.push({ text: message });
      msgPayload = { message: parts };
    }

    const result = await session.sendMessageStream(msgPayload);

    for await (const chunk of result) {
      const responseChunk = chunk as GenerateContentResponse;
      if (responseChunk.text) {
        yield responseChunk.text;
      }
    }
  } catch (error) {
    console.error("Error sending message:", error);
    throw error;
  }
};

// --- Video Generation ---

export const generateVideo = async (prompt: string) => {
  const ai = getClient();
  const config = {
    numberOfVideos: 1,
    resolution: '1080p',
    aspectRatio: '16:9' // Cinematic/Landscape style
  };

  // Helper to poll for video completion
  const waitForVideo = async (initialOp: any) => {
    let operation = initialOp;
    while (!operation.done) {
      // Poll every 5s
      await new Promise(resolve => setTimeout(resolve, 5000));
      operation = await ai.operations.getVideosOperation({ operation: operation });
    }

    if (operation.error) {
      throw new Error(`Video generation error: ${operation.error.message || JSON.stringify(operation.error)}`);
    }

    return operation.response?.generatedVideos?.[0]?.video?.uri;
  };

  // Attempt 1: Fast Model
  try {
    console.log(`Attempting video generation with ${VIDEO_MODEL_FAST}...`);
    const operation = await ai.models.generateVideos({
      model: VIDEO_MODEL_FAST,
      prompt: prompt,
      config
    });
    return await waitForVideo(operation);
  } catch (error: any) {
    console.warn(`Fast model failed: ${error.message}. Fallback to HQ model.`);

    // Attempt 2: HQ Model
    try {
      console.log(`Attempting video generation with ${VIDEO_MODEL_HQ}...`);
      const operation = await ai.models.generateVideos({
        model: VIDEO_MODEL_HQ,
        prompt: prompt,
        config
      });
      return await waitForVideo(operation);
    } catch (hqError: any) {
      console.error("Video generation failed on both models.", hqError);
      throw hqError;
    }
  }
};

export const downloadVideo = async (uri: string): Promise<string> => {
  // Append Key to fetch the content from the signed URI
  const response = await fetch(`${uri}&key=${process.env.API_KEY}`);
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to download video: ${response.status} ${response.statusText} - ${errorText}`);
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
};

// --- Helpers ---

export const explainConcept = async (concept: string, contextFiles: Resource[] = []) => {
  const ai = getClient();

  let contextPrompt = "";
  if (contextFiles.length > 0) {
    const fileContexts = contextFiles.slice(0, 3).map(f => {
      try {
        return `File: ${f.name}\nContent: ${f.content ? atob(f.content).substring(0, 2000) : ''}...`;
      } catch (e) { return `File: ${f.name} (Binary)`; }
    }).join("\n\n");

    contextPrompt = `
    <Context Documents>
    ${fileContexts}
    </Context Documents>
    Use the above documents to ground your explanation if relevant.
    `;
  }

  const prompt = `
    You are AI Professor, the AI lecturer.
    ${contextPrompt}


    User Query: "${concept}"

    TASK — produce two outputs:

    1. EXPLANATION (80-120 words):
       - if User attached files or let you reference the uploaded folder Cite the exact lecture or lab: e.g. "In Lecture 2 (Search Algorithms)..."
       - Define the concept precisely, state the core formula if applicable (e.g., f(n)=g(n)+h(n) for A*).
       - Explain the intuition: WHY does this work? Connect it to a real-world application.
       - Demonstrate Grade-A level knowledge: mention an edge case, limitation, or comparison to a related concept.

    2. VIDEO PROMPT for Veo (highly detailed, cinematic):
       - "A 30-second continuous cinematic shot, 16:9 widescreen, 1080p, TV documentary style with Unreal Engine 5 render quality."
       - Show the algorithm or concept IN ACTION using step-by-step animation.
       - VISUAL LABELS: "Floating 3D neon text labels appear at each step reading the formula/value..."
       - ANNOTATIONS: "A glowing arrow highlights the current node/step being processed..."
       - AUDIO: "Immersive ambient audio with subtle electronic tones punctuating each algorithm step."
       - End with a wide pull-back shot showing the complete result.

    Output ONLY valid JSON:
    {
      "explanation": "...",
      "videoPrompt": "..."
    }
  `;

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      responseMimeType: "application/json"
    }
  });

  try {
    return JSON.parse(response.text || "{}");
  } catch (e) {
    console.error("Failed to parse JSON response", e);
    return { explanation: "Failed to generate explanation.", videoPrompt: "" };
  }
};

export const generateExamContent = async (folderFiles: Attachment[], level: StudentLevel = 'intermediate') => {
  const ai = getClient();

  const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = folderFiles.map(f => ({
    inlineData: {
      mimeType: f.mimeType,
      data: f.data
    }
  }));

  const levelDifficulty: Record<StudentLevel, string> = {
    beginner: 'BEGINNER — Use straightforward recall and recognition questions. Avoid multi-step calculations. Keep language simple and scenarios familiar. MCQ distractors should be clearly wrong to a careful reader.',
    intermediate: 'INTERMEDIATE — Standard university difficulty. Mix recall, application, and short problem-solving. Distractors should be plausible misconceptions. Calculations require 2-3 steps.',
    advanced: 'ADVANCED — Challenging graduate-level difficulty. Emphasise analysis, evaluation, and synthesis. Include multi-step derivations, edge cases, and questions that require comparing trade-offs between approaches.',
  };

  const hasAttachments = folderFiles.length > 0;
  const examPrompt = hasAttachments
    ? `You are AI Professor generating a mock exam paper based on the attached documents.

## Student Difficulty Level
${levelDifficulty[level]}
Apply this difficulty consistently to ALL questions and distractors throughout the paper.

## CRITICAL — Reference Source Detection (MUST DO FIRST)

Before generating anything, carefully scan ALL attached documents and classify each one:
- **Past Paper**: Any document that looks like an exam, test, quiz, or sample paper (contains numbered questions with answer choices, mark allocations, or answer keys).
- **Note/Lecture Material**: Any document that is lecture slides, course notes, textbook content, study guides, or reference material.

---

## RULE 1 — If Past Papers Are Found: REPLICATE THEIR FORMAT EXACTLY

If ANY attached document is identified as a past paper, you MUST:

1. **Analyze the past paper's structure in detail**: Count the number of sections/parts, the number of questions per section, the question types (MCQ, short answer, essay, tracing, coding, etc.), the mark allocation per question, and total marks.
2. **Replicate that exact format**: Use the SAME number of parts, SAME number of questions per part, SAME question types, SAME mark distribution. Do NOT invent your own Part A/B/C structure.
3. **Match the testing style**: If the past paper uses scenario-based MCQs, generate scenario-based MCQs. If it uses "Which of the following..." phrasing, use that phrasing. If questions test professional judgment (like IS audit decisions), generate questions testing similar professional judgment.
4. **Match the difficulty and depth**: Mirror the cognitive level — if past paper questions require choosing best practices among plausible options, do the same.
5. **DO NOT fall back to any default format.** The past paper IS your template. Ignore the default Part A/B/C structure below entirely.

## RULE 2 — Note Citation in Answers

If the attached documents include BOTH notes/lecture materials AND past papers:
- In the Answer Key, for EVERY answer, you MUST cite the specific source note and page number where the relevant concept is found.
- Format: **[Source: <Note filename>, Page <number>]**
- Example: "The correct answer is C. An IS auditor has the professional responsibility... **[Source: Chapter3_IS_Audit_Standards.pdf, Page 12]**"
- If a concept spans multiple pages, cite the most relevant page.
- If a concept cannot be found in any provided note, state: **[Source: General knowledge — not found in provided notes]**

## RULE 3 — Default Format (ONLY if NO past papers are found)

Use this structure ONLY when the folder contains NO past papers at all. Base ALL questions strictly on the content of the attached documents — do NOT introduce any topic, formula, or concept not present in the uploaded materials.

### Part A — Knowledge & Recall (5 × 2 = 10 marks)
Write 5 multiple-choice questions (4 options A–D each) testing key definitions, facts, and formulas found in the attached documents. Each distractor must be a plausible misconception drawn from the same material — not obviously wrong.

### Part B — Short Answer / Problem Solving (3 × 5 = 15 marks)
Write 3 structured questions requiring the student to demonstrate understanding of the uploaded content:
- Require step-by-step reasoning, calculation, or tracing where the material allows.
- The student must show their working, not just the final answer.
- Each question must cite the specific section or topic from the attached documents it is based on.

### Part C — Deep Analysis (2 × 10 = 20 marks)
Write 2 extended questions based purely on the uploaded material:
- **Question 1**: Ask the student to compare, evaluate, or critically analyse two concepts, methods, or frameworks from the documents.
- **Question 2**: Present a scenario or application problem. The student must apply knowledge from the documents to solve it, justifying their approach with reference to the material.

---

## Answer Key
Provide complete worked solutions for ALL parts:
- For each answer, explain why the correct answer is right AND why each wrong option is incorrect.
- Show full step-by-step worked solutions where applicable.
- Remember: if notes are provided alongside past papers, EVERY answer must include a **[Source: ...]** citation as described in Rule 2.

Format in clean Markdown. Base all questions directly on the attached documents.`
    : `No files were provided. Please upload lecture notes or past papers to the selected folder first, then try again.`;

  parts.push({ text: examPrompt });

  // Use a chat session (same code path as main chat which works reliably)
  const examSession = ai.chats.create({
    model: MODEL_NAME,
    config: {
      systemInstruction: EXAM_SYSTEM_INSTRUCTION,
      temperature: 0.7,
    }
  });

  const result = await examSession.sendMessageStream({ message: parts });

  let fullText = '';
  for await (const chunk of result) {
    const responseChunk = chunk as GenerateContentResponse;
    if (responseChunk.text) {
      fullText += responseChunk.text;
    }
  }
  return fullText;
};