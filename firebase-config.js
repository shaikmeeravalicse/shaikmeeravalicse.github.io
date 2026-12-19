// Studybuzz with Meera — Firebase Firestore Real-Time Cloud Sync
(function () {
  const firebaseConfig = {
    apiKey: "AIzaSyAx8IrmYddb7UU8T-NcCrgOpd_wt69C_1E",
    authDomain: "studybuzzwithmeera.firebaseapp.com",
    projectId: "studybuzzwithmeera",
    storageBucket: "studybuzzwithmeera.firebasestorage.app",
    messagingSenderId: "672205802648",
    appId: "1:672205802648:web:f71326cf742975035b54ed"
  };

  window.STUDYBUZZ_FIREBASE_CONFIG = firebaseConfig;

  const KEY_MAP = {
    "sb_topics": { doc: "topics", prop: "topics" },
    "sb_test_packs_v4": { doc: "testPacks", prop: "testPacks" },
    "sb_library_v2": { doc: "libraryItems", prop: "libraryItems" },
    "sb_pyqs_v1": { doc: "pyqs", prop: "pyqs" },
    "sb_pyqs_v3": { doc: "pyqs", prop: "pyqs" },
    "sb_jobs_v3": { doc: "jobs", prop: "jobs" },
    "sb_chats_v1": { doc: "chats", prop: "chats" }
  };

  const DOC_TO_STATE = {
    topics: { prop: "topics", lsKey: "sb_topics" },
    testPacks: { prop: "testPacks", lsKey: "sb_test_packs_v4" },
    libraryItems: { prop: "libraryItems", lsKey: "sb_library_v2" },
    pyqs: { prop: "pyqs", lsKey: "sb_pyqs_v3" },
    jobs: { prop: "jobs", lsKey: "sb_jobs_v3" },
    chats: { prop: "chats", lsKey: "sb_chats_v1" },
    dailyQuiz: { prop: "dailyQuizCloud", lsKey: "sb_daily_quiz_v1" }
  };

  let db = null;
  let cloudConnected = false;

  function updateCloudBadge(text, ok) {
    const el = document.getElementById("cloud-sync-badge");
    if (!el) return;
    el.textContent = text;
    el.className = ok
      ? "inline-flex items-center gap-1.5 mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200"
      : "inline-flex items-center gap-1.5 mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-50 text-amber-800 border border-amber-200";
  }

  function sanitizeForCloud(val) {
    if (!Array.isArray(val)) return val;
    return val.filter(x => !(x && x.isUploadedPdf));
  }

  window.SB_CLOUD_SAVE = function (lsKey, val) {
    if (!db) return;
    const mapping = KEY_MAP[lsKey];
    if (!mapping) return;
    try {
      const clean = sanitizeForCloud(val);
      db.collection("studybuzz_data").doc(mapping.doc).set({
        items: clean,
        updatedAt: Date.now()
      }).then(() => {
        cloudConnected = true;
        updateCloudBadge("☁️ Firebase క్లౌడ్ సింక్: లైవ్‌లో ఉంది ✓", true);
      }).catch((err) => {
        console.warn("Firestore save error:", err && err.message);
        updateCloudBadge("☁️ క్లౌడ్ సింక్: రూల్స్/నెట్‌వర్క్ చెక్ చేయండి", false);
      });
    } catch (e) {
      console.warn("Cloud save skipped:", e);
    }
  };

  function startCloudSync() {
    if (typeof firebase === "undefined" || !firebase.firestore) {
      updateCloudBadge("☁️ ఆఫ్‌లైన్ మోడ్ (లోకల్ సేవ్)", false);
      return;
    }
    try {
      if (!firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
      }
      db = firebase.firestore();
      cloudConnected = true;
      updateCloudBadge("☁️ Firebase క్లౌడ్ సింక్: లైవ్‌లో ఉంది ✓", true);

      Object.keys(DOC_TO_STATE).forEach((docName) => {
        const info = DOC_TO_STATE[docName];
        db.collection("studybuzz_data").doc(docName).onSnapshot((snap) => {
          cloudConnected = true;
          updateCloudBadge("☁️ Firebase క్లౌడ్ సింక్: లైవ్‌లో ఉంది ✓", true);
          if (!snap.exists) return;
          const data = snap.data();
          if (!data || !Array.isArray(data.items) || data.items.length === 0) return;
          if (docName === "jobs" && data.updatedAt) {
            try {
              const dt = new Date(data.updatedAt);
              window.sbLastSyncTimeLabel = dt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }) + " IST";
            } catch (e) {}
          }
          const st = window.__SB_STATE;
          if (!st) return;
          // Preserve any local session uploaded PDF blobs if present
          const current = st[info.prop];
          const localBlobs = Array.isArray(current) ? current.filter(x => x && x.isUploadedPdf) : [];
          const merged = localBlobs.length > 0 ? localBlobs.concat(data.items) : data.items;
          const prevStr = JSON.stringify(current);
          const nextStr = JSON.stringify(merged);
          if (prevStr !== nextStr) {
            st[info.prop] = merged;
            if (typeof window.__SB_SAFE_SAVE === "function") {
              window.__SB_SAFE_SAVE(info.lsKey, data.items, true);
            }
            // Do not interrupt a student in the middle of taking a live timed mock test
            if (!st.activeTest && typeof window.__SB_RENDER === "function") {
              window.__SB_RENDER();
              updateCloudBadge("☁️ Firebase క్లౌడ్ సింక్: లైవ్‌లో ఉంది ✓", true);
            }
          }
        }, (err) => {
          console.warn("Firestore listen error:", docName, err && err.message);
        });
      });

      // Keep badge accurate after any UI re-render
      const origRender = window.__SB_RENDER;
      if (typeof origRender === "function") {
        window.__SB_RENDER = function () {
          origRender();
          if (cloudConnected) updateCloudBadge("☁️ Firebase క్లౌడ్ సింక్: లైవ్‌లో ఉంది ✓", true);
        };
      }
    } catch (e) {
      console.warn("Firebase init error:", e);
      updateCloudBadge("☁️ ఆఫ్‌లైన్ మోడ్ (లోకల్ సేవ్)", false);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startCloudSync);
  } else {
    startCloudSync();
  }
})();
