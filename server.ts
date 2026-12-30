import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const CATEGORY_ENUM = [
  'projector_av',
  'electrical',
  'furniture',
  'plumbing',
  'wifi_network',
  'washroom',
  'hvac_lighting',
  'safety_other',
] as const;

const PRIORITY_ENUM = ['low', 'medium', 'high', 'urgent'] as const;

const BUILDINGS_LIST = [
  'sam-jonah-library (Sam Jonah Library / SJL — New Site)',
  'central-admin (New Central Administration Block / CADM — New Site)',
  'calc-theatre (C. A. Ackah Lecture Theatre / CALC — New Site)',
  'auditorium-900 (Auditorium 900 / A900 — New Site)',
  'main-auditorium (UCC Main Auditorium / Conference Centre — New Site)',
  'science-quadrangle (Science Complex / Faculty of Science / CANS — New Site)',
  'science-annex (Science Annex Building — New Site)',
  'llt-theatre (Large Lecture Theatre / LLT — New Site)',
  'nlt-theatre (New Lecture Theatre / NLT — New Site)',
  'swlt-theatre (Sandwich Lecture Theatre / SWLT — New Site)',
  'nec-exam (New Examination Centre / NEC — New Site)',
  'school-of-business (UCC School of Business / SoB — New Site)',
  'foe-lt (College of Education Studies / CES / CELT — New Site)',
  'institute-of-education (Institute of Education / IoE — New Site)',
  'faculty-of-arts (Faculty of Arts / CHLS — New Site)',
  'faculty-of-social-science (Faculty of Social Sciences / FSS — New Site)',
  'faculty-of-law (Faculty of Law — New Site)',
  'g-block (G-Block / Geography & Lecture Rooms — New Site)',
  'school-of-economics (School of Economics / SoE — New Site)',
  'ucc-sms (School of Medical Sciences / UCCSMS — New Site)',
  'sahs (School of Allied Health Sciences / SAHS — New Site)',
  'code-ucc (College of Distance Education / CoDE — New Site)',
  'sgs-ucc (School of Graduate Studies / SGS — New Site)',
  'amissah-arthur-lang (Amissah-Arthur Language Centre — New Site)',
  'students-clinic (University Health Services / Students Clinic — New Site)',
  'science-shuttle (Science Shuttle Station — New Site)',
  'food-court (Science Market & Food Court — New Site)',
  'casford-hall (Casely Hayford Hall / Casford — New Site)',
  'casford-field (Casford Field — New Site)',
  'valco-hall (Valco Hall — New Site)',
  'valco-shuttle (Valco Shuttle Station — New Site)',
  'kwame-nkrumah-hall (Kwame Nkrumah Hall / KNH — New Site)',
  'valco-trust-hall (Valco Trust Hall Postgraduate — New Site)',
  'alumni-hostel (Alumni Hostel — New Site)',
  'graduate-hostel (Graduate Hostel — New Site)',
  'sasakawa-centre (Sasakawa Centre & Guest House — New Site)',
  'atl-fm (ATL FM / Campus Broadcasting Services — New Site)',
  'central-mosque (UCC Central Mosque — New Site)',
  'eastern-gate (Eastern Gate / Science Gate — New Site)',
  'central-admin-old (Old Administration Block — Old Site)',
  'university-hospital (UCC University Hospital — Old Site)',
  'dental-clinic (UCC Dental Clinic — Old Site)',
  'atl-hall (Atlantic Hall / ATL — Old Site)',
  'adehye-hall (Adehye Hall — Old Site)',
  'oguaa-hall (Oguaa Hall — Old Site)',
  'old-site-shuttle (Old Site Shuttle Station — Old Site)',
  'assembly-hall (Assembly Hall — Old Site)',
  'old-library (Old Library — Old Site)',
  'ucc-printing-press (UCC Printing Press — Old Site)',
  'sports-complex (UCC Sports Complex & Stadium — Old Site)',
  'cie-old (Centre for International Education / CIE — Old Site)',
  'acecor (ACECoR Coastal Resilience Centre — Old Site)',
  'post-office (University Post Office — Old Site)',
  'ucc-police (UCC Police Station — Old Site)',
  'ucc-fire (UCC Fire Service Station — Old Site)',
  'src-hall (SRC Hall — Akotokyir)',
  'superannuation-hall (Superannuation Hall — Akotokyir)',
  'psi-hall (Presidents Special Initiative / PSI Hall — Akotokyir)',
  'medical-hall (Medical Hall — Akotokyir)',
  'upshs (University Practice Senior High School — North Corridor)',
];

const categorizeSchema = z.object({
  title: z.string().max(150).optional().default(''),
  description: z.string().min(4).max(1600),
  buildingName: z.string().max(100).optional().default(''),
  room: z.string().max(80).optional().default(''),
  imageDataUrl: z.string().max(2000000).optional(),
});

const duplicatesSchema = z.object({
  candidate: z.object({
    title: z.string().max(150),
    description: z.string().max(1600),
    buildingId: z.string().max(80),
    room: z.string().max(80),
    category: z.string().max(50).optional(),
  }),
  existingIssues: z
    .array(
      z.object({
        id: z.string().max(128),
        ticketCode: z.string().max(32),
        title: z.string().max(150),
        description: z.string().max(500),
        buildingId: z.string().max(80),
        room: z.string().max(80),
        category: z.string().max(50),
        status: z.string().max(30),
      })
    )
    .max(25),
});

const assistantSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(1500),
      })
    )
    .min(1)
    .max(12),
});

function extractApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 503,
      message: 'AI service key is not configured. Check your Gemini API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return { status: 429, message: 'AI quota limit reached. Please try again shortly.' };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return { status: 403, message: 'AI API key is invalid or unauthorized. Please verify Settings > Secrets.' };
  }
  return { status: 502, message: 'AI assistant request failed. Please try again.' };
}

function parseDataUrl(dataUrl: string): { mime_type: string; data: string } | null {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/);
  if (!match) return null;
  return { mime_type: match[1] === 'image/jpg' ? 'image/jpeg' : match[1], data: match[2] };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/ai/categorize', async (req, res) => {
    const parsed = categorizeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a brief issue description (at least 4 characters).' });
      return;
    }

    const { title, description, buildingName, room, imageDataUrl } = parsed.data;
    try {
      const promptText = [
        'Analyze this campus facility issue report and classify it accurately.',
        `Title: ${title || '(none yet)'}`,
        `Description: ${description}`,
        `Location: ${buildingName || 'Unspecified'} ${room ? `— ${room}` : ''}`,
        'Categories: projector_av, electrical, furniture, plumbing, wifi_network, washroom, hvac_lighting, safety_other.',
        'Return concise, practical triage guidance and a clear 4–10 word suggestedTitle.',
      ].join('\n');

      const inputContent: Array<{ type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }> = [];
      if (imageDataUrl) {
        const img = parseDataUrl(imageDataUrl);
        if (img) {
          inputContent.push({ type: 'image', mime_type: img.mime_type, data: img.data });
        }
      }
      inputContent.push({ type: 'text', text: promptText });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputContent.length === 1 ? promptText : inputContent,
        system_instruction:
          'You are CampusFix Triage AI for university facilities operations. Assign the single best category, realistic priority (urgent only for active safety, sparking electrical, flooding, or major hazard), recommended maintenance team, a crisp title, one-sentence reasoning, and a short safetyNote if needed (empty string otherwise).',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              category: { type: 'string', enum: [...CATEGORY_ENUM] },
              priority: { type: 'string', enum: [...PRIORITY_ENUM] },
              suggestedTitle: { type: 'string' },
              recommendedTeam: { type: 'string' },
              reasoning: { type: 'string' },
              safetyNote: { type: 'string' },
            },
            required: ['category', 'priority', 'suggestedTitle', 'recommendedTeam', 'reasoning', 'safetyNote'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI returned an empty categorization response.' });
        return;
      }
      const data = JSON.parse(rawText);
      res.json(data);
    } catch (err) {
      const apiErr = extractApiError(err);
      res.status(apiErr.status).json({ error: apiErr.message });
    }
  });

  app.post('/api/ai/duplicates', async (req, res) => {
    const parsed = duplicatesSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid duplicate check payload.' });
      return;
    }

    const { candidate, existingIssues } = parsed.data;
    if (existingIssues.length === 0) {
      res.json({ matches: [] });
      return;
    }

    try {
      const summary = existingIssues
        .map(
          (i) =>
            `- id=${i.id} | code=${i.ticketCode} | bldg=${i.buildingId} | room=${i.room} | cat=${i.category} | status=${i.status} | title=${i.title} | desc=${i.description}`
        )
        .join('\n');

      const promptText = [
        'Determine if the NEW issue report is semantically a duplicate of any OPEN existing campus issue (same physical problem in the same building/area).',
        `NEW: bldg=${candidate.buildingId} | room=${candidate.room} | cat=${candidate.category || 'unknown'} | title=${candidate.title} | desc=${candidate.description}`,
        'EXISTING OPEN ISSUES:',
        summary,
        'Return only confident matches (score 0.55 to 0.99). If none match, return an empty array.',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: promptText,
        system_instruction:
          'You detect duplicate campus facility complaints accurately. Ignore unrelated equipment or different buildings unless they clearly describe the same campus-wide outage.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              matches: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    issueId: { type: 'string' },
                    score: { type: 'number' },
                    reason: { type: 'string' },
                  },
                  required: ['issueId', 'score', 'reason'],
                },
              },
            },
            required: ['matches'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI returned an empty duplicate analysis.' });
        return;
      }
      res.json(JSON.parse(rawText));
    } catch (err) {
      const apiErr = extractApiError(err);
      res.status(apiErr.status).json({ error: apiErr.message });
    }
  });

  app.post('/api/ai/assistant', async (req, res) => {
    const parsed = assistantSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please send a message for the reporting assistant.' });
      return;
    }

    const { messages } = parsed.data;
    try {
      const transcript = messages
        .map((m) => `${m.role === 'user' ? 'Student' : 'Assistant'}: ${m.content}`)
        .join('\n');

      const promptText = [
        'Available campus building IDs:',
        BUILDINGS_LIST.join(', '),
        '',
        'Conversation so far:',
        transcript,
        '',
        'Respond warmly and concisely (2-4 sentences). If you know enough to draft a clean report (problem + approximate building/room), set readyToApply=true and populate draft with the exact buildingId from the list above. Otherwise ask 1-2 short clarifying questions and set readyToApply=false with draft=null.',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: promptText,
        system_instruction:
          'You are the CampusFix Student Reporting Assistant. Help students turn casual descriptions of broken projectors, faulty sockets, leaks, Wi-Fi issues, damaged desks, or dirty washrooms into complete maintenance tickets. Never invent fake ticket IDs or claim repairs are scheduled.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: { type: 'string' },
              readyToApply: { type: 'boolean' },
              draft: {
                type: ['object', 'null'],
                properties: {
                  title: { type: 'string' },
                  description: { type: 'string' },
                  category: { type: 'string', enum: [...CATEGORY_ENUM] },
                  priority: { type: 'string', enum: [...PRIORITY_ENUM] },
                  buildingId: { type: 'string' },
                  room: { type: 'string' },
                },
                required: ['title', 'description', 'category', 'priority', 'buildingId', 'room'],
              },
            },
            required: ['reply', 'readyToApply', 'draft'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI assistant returned an empty response.' });
        return;
      }
      res.json(JSON.parse(rawText));
    } catch (err) {
      const apiErr = extractApiError(err);
      res.status(apiErr.status).json({ error: apiErr.message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`CampusFix server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
