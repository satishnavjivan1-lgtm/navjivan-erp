# Navjivan ERP — Git, Neon.tech, Vercel, Render & Image/Video Optimization Plan

આ ફાઈલમાં **Navjivan ERP** (`navjivan-erp/`) ને **GitHub + Neon.tech + Render + Vercel** પર લાઈવ કરવાનો અને સાથે **Image & Video Auto-Optimization** સેટ કરવાનો સંપૂર્ણ સ્ટેપ-બાય-સ્ટેપ પ્લાન છે.

---

## 1. Complete Production Architecture (100% Free-Tier Friendly)

| Layer | Platform | શું હોસ્ટ થશે? | ખાસ ફાયદો |
| :--- | :--- | :--- | :--- |
| **Code & CI/CD** | **GitHub (`git`)** | આખો `navjivan-erp` મોનોરેપો | `main` branch પર push કરો એટલે Vercel અને Render આપોઆપ update થાય. |
| **Database** | **Neon.tech** | PostgreSQL (`schema.postgresql.prisma`) | **1 GB Storage**, 100 CU-hours/mo, auto-pause (7-day sleep) થતું નથી. |
| **Web & Desktop** | **Vercel** | `apps/web` (Next.js 15 + PWA) | ફાસ્ટ Global CDN, HTTPS, અને Windows/Mac Desktop PWA install. |
| **Backend + Real-time** | **Render.com** | `apps/api` (Node.js + Express + Socket.io) | Visitor Ring અને SOS Alerts માટે persistent WebSocket સપોર્ટ. |
| **Media (Photo/Video)** | **Cloudinary** *(Free Tier)* | Visitor Photo, Payment Proof, Forum Photo/Video, Docs | Auto **WebP/AVIF** image compression, Video transcode (`q_auto,f_auto`) & Thumbnail. |

---

## 2. Step-by-Step Git & GitHub Setup Plan

### 2.1 Git માં શું Upload થશે અને શું નહીં?
`.gitignore` પહેલેથી સેટ કરેલું છે, જેથી નીચેની ફાઈલો GitHub પર **નહીં** જાય:
- `node_modules/`, `.next/`, `dist/`, `.turbo/`, `.expo/`
- `.env`, `.env.local` (તમારા secret keys સુરક્ષિત રહેશે)
- `dev.db`, `uploads/`, `apps/api/uploads/`

### 2.2 GitHub પર Push કરવાના Steps
```powershell
cd e:\react\app\flats-navjivan\navjivan-erp
git init
git branch -M main
git add .
git commit -m "feat: Navjivan ERP full monorepo (Phases 1-7 + deploy configs)"
git remote add origin https://github.com/<તમારું-username>/navjivan-erp.git
git push -u origin main
```
**Branch Strategy:**
- **`main`:** Live Production (Vercel અને Render સીધા આમાંથી deploy થશે).
- **`dev`:** નવા ફીચર્સ ટેસ્ટ કરવા માટે (`dev` પર ટેસ્ટ કરીને પછી `main` માં merge કરવું).

---

## 3. Step-by-Step Neon.tech PostgreSQL Plan

1. **[neon.tech](https://neon.tech)** પર GitHub થી Login કરો.
2. **Create Project:**
   - Name: `navjivan-erp`
   - Postgres Version: `16` (અથવા `17`)
   - Region: **Asia Pacific (Singapore — `aws-ap-southeast-1`)** *(ભારત માટે સૌથી ઓછું latency)*
3. **Connection String (`DATABASE_URL`) કોપી કરો:**
   - **Pooled URL** (`-pooler` વાળી URL) ➔ API runtime (`Render` env var) માટે વાપરો.
   - **Direct URL** (`-pooler` વગરની URL) ➔ Schema push (`prisma db push`) માટે વાપરો.
4. **તમારા PC પરથી પહેલીવાર Tables અને Seed Data નાખો:**
   ```powershell
   cd e:\react\app\flats-navjivan\navjivan-erp
   $env:DATABASE_URL="postgresql://<user>:<pass>@<host>/<db>?sslmode=require"
   npm run db:generate:pg --workspace=@navjivan/api
   npm run db:push:pg --workspace=@navjivan/api
   npm run db:seed --workspace=@navjivan/api
   ```

---

## 4. Step-by-Step Render (API) + Vercel (Web) Upload Plan

### Step A: Backend API (`apps/api`) ➔ Render.com
1. [render.com](https://render.com) પર GitHub થી Login કરો.
2. **New + ➔ Blueprint** પસંદ કરી `navjivan-erp` repo કનેક્ટ કરો (`render.yaml` આપોઆપ વંચાઈ જશે).
3. Environment Variables ભરો:
   - `DATABASE_URL` = Neon ની **Pooled** PostgreSQL URL
   - `CORS_ORIGIN` = `http://localhost:3000` *(Vercel deploy થયા પછી તેની `https://...vercel.app` URL ઉમેરવી)*
4. Deploy થયા પછી `https://<your-api>.onrender.com/health` ટેસ્ટ કરો (`database: "connected"` આવવું જોઈએ).

### Step B: Web & Desktop (`apps/web`) ➔ Vercel
1. [vercel.com](https://vercel.com) પર GitHub થી Login કરો ➔ **Add New Project** ➔ `navjivan-erp` સિલેક્ટ કરો.
2. **ખાસ (મહત્વનું):** **Root Directory** માં **Edit** ક્લિક કરીને **`apps/web`** સિલેક્ટ કરો (નહીંતર Vercel ને root `package.json` માં `next` મળશે નહીં). `apps/web/vercel.json` પહેલેથી સેટ કરેલું છે.
3. **Environment Variables** માં ઉમેરો:
   - `NEXT_PUBLIC_API_URL` = `https://<your-api>.onrender.com` *(પાછળ `/` વગર)*
   - `NEXT_PUBLIC_APP_NAME` = `Navjivan ERP`
4. **Deploy** પર ક્લિક કરો!
5. મળેલી Vercel URL (દા.ત. `https://navjivan-erp.vercel.app`) ને Render ના `CORS_ORIGIN` માં અપડેટ કરી દો (જેમ કે `https://navjivan-erp.vercel.app,http://localhost:3000`).

### Step C: Mobile App (`apps/mobile`) ➔ Expo EAS Build
- `apps/mobile/.env` માં `EXPO_PUBLIC_API_URL=https://<your-api>.onrender.com` મૂકી `eas build -p android --profile preview` ચલાવવાથી Android `.apk` બનશે.

---

## 5. Image & Video Optimization Plan (Smart 3-Layer Pipeline)

### શા માટે Local `/uploads` Live Server પર ન ચાલે?
1. Render (Free) અને Vercel પર લોકલ ડિસ્ક **temporary** હોય છે — સર્વર redeploy કે restart થાય એટલે `/uploads/` ના બધા ફોટા delete થઈ જાય.
2. ફોનથી ખેંચેલો ફોટો **4–8 MB** નો હોય છે અને ૧૫-સેકન્ડનો વિડિયો **25–80 MB** નો હોય છે — સીધો અપલોડ કરવાથી બિલ/ફોરમ પેજ ધીમું થઈ જાય અને સર્વરની RAM ભરાઈ જાય.

### આપણો 3-Layer Optimization પ્લાન:

#### Layer 1: Upload પહેલાં Client-Side Compression (મોબાઈલ અને વેબ પર જ સાઈઝ 80-90% ઘટાડવી)
- **Web (`apps/web`):**
  - **Images:** Browser Canvas / `browser-image-compression` વડે અપલોડ પહેલાં જ max width `1280px`, format `WebP` (`quality: 0.78`) કરી નાખવું ➔ **5 MB નો ફોટો ~120 KB** નો થઈ જશે!
  - **Videos:** અપલોડ પહેલાં validation: max duration `30 sec`, max size `25 MB` (Forum/Helpdesk માટે).
- **Mobile (`apps/mobile`):**
  - **Images:** `expo-image-manipulator` થી resize (`width: 1280`, `compress: 0.75`, `SaveFormat.WEBP/JPEG`).
  - **Videos:** `expo-image-picker` માં `videoMaxDuration: 30` અને `videoQuality: Medium` સેટ કરવું (અથવા `react-native-compressor`).

#### Layer 2: Direct Cloud Upload + Auto Optimization (Cloudinary Free Tier)
- Render નો સર્વર બ્લોક ન થાય તે માટે **Signed Direct Upload** વાપરવો:
  1. Web/Mobile એપ `apps/api` પાસેથી `POST /api/uploads/sign` દ્વારા temporary signature લે.
  2. Client **સીધો જ Cloudinary** પર ફોટો/વિડિયો અપલોડ કરે (સર્વર વચ્ચે ફાઈલ લોડ ન ઉપાડે).
  3. Cloudinary પર ફાઈલ સેવ થાય એટલે auto-optimization URLs વાપરવી:
     - **Images URL:** `https://res.cloudinary.com/<cloud>/image/upload/f_auto,q_auto,w_1080,c_limit/<id>`
       - બ્રાઉઝર મુજબ આપોઆપ **AVIF / WebP** ફોર્મેટ અને બેસ્ટ કોમ્પ્રેશન આપે!
     - **Videos URL:** `https://res.cloudinary.com/<cloud>/video/upload/f_auto,q_auto:eco,vc_auto,w_720,c_limit/<id>.mp4`
       - **Auto Poster Thumbnail:** URL ના અંતે `.jpg` (`so_0`) લગાવવાથી વિડિયોનું thumbnail image આપોઆપ મળી જાય!

#### Layer 3: Fast Display & Caching (Next.js + Mobile)
- **Next.js (`apps/web/next.config.ts`):**
  - `images.remotePatterns` માં `res.cloudinary.com` ઉમેરી `<Image />` વાપરવું ➔ Lazy loading + responsive size.
  - વિડિયો માટે `<video controls preload="metadata" poster={thumbnailUrl} playsInline />` વાપરવું જેથી સ્ક્રોલ કરતી વખતે બિનજરૂરી ડેટા ન વપરાય.
- **Mobile (`apps/mobile`):**
  - `expo-image` (disk & memory caching) + `expo-video` વાપરવું.

---

## 6. જયારે તમારે આ Optimization કોડમાં ઉમેરવું હોય ત્યારે નીચેનો Prompt વાપરો:
```text
Implement the 3-Layer Image & Video Optimization pipeline in navjivan-erp:
1. Update `apps/api`: Add `POST /api/uploads/sign` for Cloudinary direct uploads (with fallback to local `/uploads` when `CLOUDINARY_CLOUD_NAME` is not configured) and add `videoUrlsJson` / `thumbnailUrl` support to ForumPosts & HelpdeskTickets.
2. Update `apps/web`: Add client-side Canvas WebP image compression (max 1280px, quality 0.78), video size/duration guard (max 30s / 25MB), Cloudinary auto-transform URL helper (`f_auto,q_auto`), and `res.cloudinary.com` in `next.config.ts`.
3. Update `apps/mobile`: Integrate `expo-image-picker` + `expo-image-manipulator` for client-side resize/compression before upload.
```
