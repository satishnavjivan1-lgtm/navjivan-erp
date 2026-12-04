# Navjivan ERP — Desktop App Wrapper

Two ways to run **Navjivan ERP** on Windows / Mac Desktop:

1. **Instant PWA Install (Zero extra install):**
   - Start `@navjivan/web` (`npm run dev:web` or `npm run start --workspace=@navjivan/web`).
   - Open `http://localhost:3000` in Chrome or Microsoft Edge and click **Install Navjivan ERP** in the address bar.

2. **Native Electron Desktop Window:**
   - Run `npm install` inside `desktop-shell/`.
   - Start API & Web servers, then run `npm start` inside `desktop-shell/`.
