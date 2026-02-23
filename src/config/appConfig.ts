const APP_CONFIG = {

  // ── Gemini API Key (free from aistudio.google.com) ─────────────
  GEMINI_API_KEY: 'AIzaSyCjawJJEFoFwZ4Pbt66xnfgfxhvHEVQ08Q',

  // ── Your Email ─────────────────────────────────────────────────
  ANALYST_EMAIL: 'misraarindam8@gmail.com',
  EMAIL_SUBJECT_PREFIX: 'DCS Data Report',

  // ── Google Sheets Webhook (fill in later, leave blank for now) ─
  GOOGLE_SHEETS_WEBHOOK_URL: 'https://script.google.com/macros/s/AKfycbxszUo_49oIczsRqqp7MYvpnI1yOsYs9tZ9As9TCLt4izuK0w_0jJTFJ3wKo8srE1RcyA/exec',

  // ── Stations & Units — edit these with your real names ─────────
  STATIONS: [
    {
      id: 'station_a',
      name: 'Station Alpha TPS',
      units: ['Unit 1', 'Unit 2', 'Unit 3', 'Unit 4'],
    },
    {
      id: 'station_b',
      name: 'Station Beta TPS',
      units: ['Unit 1', 'Unit 2'],
    },
    {
      id: 'station_c',
      name: 'Station Gamma TPS',
      units: ['Unit 1', 'Unit 2', 'Unit 3'],
    },
  ],

  APP_NAME: 'DCS Reporter',
  COMPANY_NAME: 'Your Company Name',

};

export default APP_CONFIG;
