# 🚀 Simulasi Peluncuran Roket 3D
**Mata Kuliah:** Pemrograman Grafis  
**Teknologi:** Three.js r128 | WebGL  
**Nama:** Ahmat Jaya | **NIM:** 2341069 | **Prodi:** Teknik Informatika

---

## 📁 Struktur File

```
rocket_v3/
├── index.html              ← Entry point (HTML + GUI)
├── css/
│   └── style.css           ← Styling antarmuka
├── js/
│   └── main.js             ← Logika 3D, fisika, partikel, kamera
├── textures/
│   ├── sky.jpg             ← Skybox equirectangular (HDR EXR → JPEG)
│   ├── rocket_body.jpg     ← Texture badan roket
│   ├── ground.jpg          ← Texture tanah/rumput
│   ├── concrete.jpg        ← Texture beton (platform & kaki)
│   └── metal.jpg           ← Texture logam (menara)
└── README.md
```

---

## ✅ Spesifikasi yang Dipenuhi

| Spesifikasi | Implementasi |
|---|---|
| Objek 3D | Roket multi-stage, menara, landasan, awan |
| Texture Mapping | sky.jpg, rocket_body.jpg, ground.jpg, concrete.jpg, metal.jpg |
| Lighting | DirectionalLight, AmbientLight, HemisphereLight, PointLight |
| Kontrol Mouse | Drag orbit, scroll zoom, touch support |
| GUI | Panel status, LAUNCH, Reset, slider kecepatan, toggle siang/malam |
| Particle System | Api 2 lapis (ConeGeometry) + asap (SphereGeometry) |
| Physics Engine | Thrust=22, Gravity=9.8, Drag=v²×0.0008, integrasi Euler |

---

## ▶️ Cara Menjalankan

> ⚠️ **Wajib pakai server** karena ada texture file

**Opsi 1 — VS Code Live Server:**
Klik kanan `index.html` → "Open with Live Server"

**Opsi 2 — Terminal:**
```bash
npx serve .
```
Lalu buka http://localhost:3000

---

## 🎮 Kontrol

| Aksi | Kontrol |
|---|---|
| Putar kamera | Klik + Drag mouse |
| Zoom | Scroll wheel |
| Launch | Tombol LAUNCH |
| Reset | Tombol ↺ Reset |
| Kecepatan | Slider 1x–5x |
| Siang/Malam | Tombol toggle |
