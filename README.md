# 🎮 MAB Gamerz Live Studio

> **Production-Grade 3D Stream Overlay & PWA Mobile Controller for OBS Studio**
> Deployable anywhere (Vercel, Render, Railway, Firebase) with Zero-Config Cloud Real-Time Sync.

---

## 🚀 Features

- **📺 OBS Broadcast Screen (`/?room=<your-room>&clean=1`)**:
  - Fullscreen 60fps canvas overlay for OBS Browser Source.
  - Zero UI clutter when loaded with `clean=1`.
  - **4 Dynamic Scenes**:
    1. **Pulse Hop 3D**: Rhythm neon tile hopper with dynamic color vibes.
    2. **Horizon 3D**: Retro synthwave cyber cityline with sun & mountains.
    3. **Retro Desk**: Lo-Fi cassette player with real-time spectrum visualizer.
    4. **3D Viewer Arena**: Infinite cyber-grid playground where real YouTube commenters appear as customizable 3D Chibi characters with live speech bubbles and laser interaction mentions!
  - **Countdown Timer**: 3m, 5m, 10m intervals with LIVE NOW indicator.

- **📱 Mobile PWA Remote Controller (`/remote.html?room=<your-room>`)**:
  - Installable Progressive Web App (PWA) for Android, iPhone, iPad, or any tablet.
  - One-tap `📋 Copy OBS Browser Source URL` button (automatically includes your Room Code).
  - **🌐 Multi-Device Cloud Real-Time Sync**:
    - **Primary Engine**: High-speed WebSocket Cloud Sync via MQTT (EMQX & HiveMQ failover). Sub-50ms latency between phone (Cellular/4G/5G) and PC OBS worldwide.
    - **Retained State**: When OBS boots or restarts, it instantly loads your last selected scene, mode, and subtitle without needing to touch your phone again.
    - **Supabase Real-time DB (Optional)**: Tap `⚙️ DB` on the remote to link your own Supabase project if desired.
    - **Local Sync**: BroadcastChannel for instant same-browser development and tests.
  - **Stream Deck Style Tactile Controls**:
    - Instant Scene Switcher (Scene 1, Scene 2, Scene 3, Scene 4 3D Arena)
    - Stream Status Mode (Starting Soon, BRB / Interval, Stream Ending)
    - Countdown Timer presets & Reset button
    - Custom interval subtitle message input
    - Connect YouTube Live stream for real chat commenters
    - 3D Arena Controls: Active viewer count, Clear Arena, Camera Zoom controls

---

## ⚡ How to Use with Vercel & OBS

1. **Deploy to Vercel**:
   - Push to your GitHub repo, connect to Vercel, and click **Deploy**.
2. **Open Remote on Phone**:
   - Visit `https://your-app.vercel.app/remote.html` on your mobile phone.
   - (Optional) Tap **Room** at the top if you want a custom room code (e.g. `mab-stream`).
3. **Copy URL to OBS**:
   - Tap the **"📋 Copy"** banner on your phone or PC.
   - In OBS: Add Source ➔ **Browser** ➔ Paste the copied URL ➔ Width: `1920`, Height: `1080` ➔ Click OK.
4. **Instant Control**:
   - Tap any button on your phone — OBS responds instantly in real time!

---

## 🛠️ Local Development

```bash
# Clone the repository
git clone https://github.com/mabarena/MAB-Gamerz-Live-Studio.git
cd MAB-Gamerz-Live-Studio

# Run the local server
node server.js
```

---

## 📄 License
MIT License © 2026 MAB Gamerz
