# Gemini Chat — Simple AI Chatbot

A lightweight, zero-build AI chatbot built with plain **HTML, CSS, and JavaScript**. It calls the **Google Gemini API** directly from the browser using your own API key, so you can push it straight to GitHub and host it for free on **GitHub Pages**.

## Features

- Streaming responses (real-time typing) with a **Stop** button
- Multi-turn conversation memory
- **Bring Your Own Key (BYOK)** — your API key is entered in the Settings modal and stored only in your browser (`localStorage` or `sessionStorage`)
- **Refresh available models** button to dynamically load all Gemini models your key supports
- Optional system prompt & temperature (creativity) controls
- Safe Markdown rendering with fenced code blocks and one-click copy buttons
- Light / Dark theme toggle (auto-detects system preference)
- Mobile-friendly responsive layout

## Run Locally

No installs or build tools needed. Just open `index.html` in your browser!

Or serve it locally with Python if you prefer:

```bash
python -m http.server 8000
```

Then visit `http://localhost:8000`.

## Get a Free Gemini API Key

1. Go to [Google AI Studio](https://aistudio.google.com/apikey).
2. Sign in with your Google account and click **Create API key**.
3. Copy the key, open the chatbot, click **Settings**, paste it in, and save.

## Push to GitHub & Host on GitHub Pages

1. Create a new **public** repository on GitHub (e.g., `ai-chatbot`).
2. Push this folder to GitHub:

   ```bash
   git init
   git add .
   git commit -m "Initial commit: simple Gemini AI chatbot"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```

3. On GitHub, open your repository and go to **Settings → Pages**.
4. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
5. Choose branch **`main`** and folder **`/ (root)`**, then click **Save**.
6. Wait ~1 minute — your chatbot will be live at:

   ```
   https://<your-username>.github.io/<your-repo>/
   ```

## Security Note

- **Never hardcode or commit your API key** to GitHub. This app is designed so each visitor pastes their own key into the browser UI.
- If you want to restrict a key you use on your live site, set **HTTP referrer restrictions** (e.g., `https://<your-username>.github.io/*`) in Google Cloud Console.
- If you're using a shared computer, uncheck **Remember key in this browser** in Settings so the key is cleared when the tab closes.

## Files

- `index.html` — Page structure and Settings modal
- `styles.css` — Light/dark theme and responsive layout
- `app.js` — Gemini API streaming integration, model fetcher, and XSS-safe Markdown renderer
- `.nojekyll` — Tells GitHub Pages to serve files directly
