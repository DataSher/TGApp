import * as FileSystem from 'expo-file-system';
import APP_CONFIG from '../config/appConfig';
import { GoogleGenerativeAI } from '@google/generative-ai';

export interface ExtractedParameter {
  section: string;
  parameter: string;
  value: string;
  unit: string;
  alarm?: string;
  trip?: string;
  status?: string;
}

export interface DCSReport {
  station: string;
  unit: string;
  timestamp: string;
  screen_date: string;
  screen_type: string;
  screen_description: string;
  parameters: ExtractedParameter[];
  raw_notes: string;
}

export async function extractGenericDCSData(
  imageUri: string,
  station: string,
  unit: string,
): Promise<DCSReport> {

  const base64Image = await FileSystem.readAsStringAsync(imageUri, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const ext = imageUri.split('.').pop()?.toLowerCase();
  const mimeType = ext === 'png' ? 'image/png' : 'image/jpeg';

  const genAI = new GoogleGenerativeAI(APP_CONFIG.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

  const prompt = `You are an expert industrial DCS (Distributed Control System) data extraction assistant for power plant turbine-generator sets.

Extract ALL visible data from this DCS screen photograph.

Context:
- Power Station: ${station}
- Unit: ${unit}
- Photo taken: ${new Date().toISOString()}

Return ONLY valid JSON, no markdown, no explanation, no code fences. Use this exact structure:
{
  "screen_type": "identify the screen type e.g. TSI & Bearing Temperatures, Vibration Monitoring, Alarm Summary, Load & Steam Parameters etc.",
  "screen_description": "1-2 sentence plain English description of what this screen shows",
  "screen_date": "date or time visible on screen or null",
  "parameters": [
    {
      "section": "group or section name visible on screen e.g. TSI, Vibration, Bearing Metal Temps, Thrust Bearing",
      "parameter": "full descriptive parameter name",
      "value": "numerical or text value",
      "unit": "unit of measurement e.g. mm, μm, °C, MPa, MW, RPM or empty string if none",
      "alarm": "alarm setpoint value if visible or null",
      "trip": "trip setpoint value if visible or null",
      "status": "normal if value looks safe, alarm if highlighted yellow or orange, trip if highlighted red, unknown if cannot determine"
    }
  ],
  "raw_notes": "any additional observations or empty string"
}

RULES:
- Extract EVERY visible number and label — be exhaustive
- Group parameters by the section they appear in on screen
- For sub-parameters like RP#1 and RP#2 create separate entries
- Include alarm and trip setpoints where visible
- If screen is blurry return a single parameter entry explaining this`;

  const result = await model.generateContent([
    {
      inlineData: {
        mimeType,
        data: base64Image,
      },
    },
    prompt,
  ]);

  const text = result.response.text();
  const clean = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
  const parsed = JSON.parse(clean);

  return {
    station,
    unit,
    timestamp: new Date().toISOString(),
    screen_date: parsed.screen_date || '',
    screen_type: parsed.screen_type || 'DCS Screen',
    screen_description: parsed.screen_description || '',
    parameters: parsed.parameters || [],
    raw_notes: parsed.raw_notes || '',
  };
}
