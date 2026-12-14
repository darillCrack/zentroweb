const DEFAULT_IMG =
  "https://cdn.discordapp.com/attachments/1581939590187720824/1581939611385466880/image.png?ex=6b20ef92&is=6b1f9e12&hm=fd5ad38e185a2bd9f02ed5c78fddd8a313ab3cb8160461ffbdb9d82ad8a569f9&";

const DEFAULT_DC_IMG =
  "https://cdn-icons-png.flaticon.com/512/2111/2111370.png";

const DEFAULT_BGM_SRC = "./tokyo-drift.mp3";

const STORAGE_KEY = "zentroweb_data_v1";

const defaultData = {
  leader: {
    role: "HEADZENTRO",
    user: "SKTHHZ",
    ic: "Khminz",
    img: DEFAULT_IMG,
    dcIcon: DEFAULT_DC_IMG,
    dcUrl: "",
  },
  members: Array.from({ length: 20 }, (_, i) => ({
    role: i === 0 ? "VICE LEADER" : "MEMBER",
    user: i === 0 ? "Userkaitan10" : `User${String(i + 1).padStart(2, "0")}`,
    ic: i === 0 ? "Kozen" : `Name${String(i + 1).padStart(2, "0")}`,
    img: DEFAULT_IMG,
    dcIcon: DEFAULT_DC_IMG,
    dcUrl: "",
  })),
};

function cloneDefault() {
  return JSON.parse(JSON.stringify(defaultData));
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const rawMembers = Array.isArray(parsed.members) ? parsed.members : cloneDefault().members;
      return {
        leader: {
          ...defaultData.leader,
          ...(parsed.leader || {}),
          dcIcon: parsed.leader?.dcIcon || DEFAULT_DC_IMG,
          dcUrl: parsed.leader?.dcUrl || "",
        },
        members: rawMembers.map((m) => ({
          ...defaultData.members[1],
          ...(m || {}),
          dcIcon: m?.dcIcon || DEFAULT_DC_IMG,
          dcUrl: m?.dcUrl || "",
        })),
      };
    }
  } catch (err) {
    localStorage.removeItem(STORAGE_KEY);
  }
  return cloneDefault();
}

function normalizeUrl(rawUrl) {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return "";
  if (/^\d{15,22}$/.test(trimmed)) {
    return `https://discord.com/users/${trimmed}`;
  }
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

document.addEventListener("DOMContentLoaded", () => {
  let state = loadData();
  let isEditing = false;
  let pickedTextEl = null;
  const soundEnabled = true;
  let audioCtx = null;
  let analyser = null;
  let freqData = null;
  let beatRafId = null;
  const MAX_TILT = 8;

  const container = document.getElementById("member-list");
  const leaderCard = document.querySelector('.card-member[data-leader="true"]');
  const toggleEditBtn = document.getElementById("toggle-edit-btn");
  const addMemberBtn = document.getElementById("add-member-btn");
  const removeLastMemberBtn = document.getElementById("remove-last-member-btn");
  const exportBtn = document.getElementById("export-btn");
  const resetBtn = document.getElementById("reset-btn");
  const colorPicker = document.getElementById("text-color-picker");
  const glowRange = document.getElementById("glow-intensity-range");
  const styleControls = document.querySelectorAll(".toolbar .style-control");
  const bgmAudio = document.getElementById("bgm-audio");

  function setupBeatVisualizer() {
    if (!bgmAudio || audioCtx) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    audioCtx = new AudioContextClass();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.75;

    const source = audioCtx.createMediaElementSource(bgmAudio);
    source.connect(analyser);
    analyser.connect(audioCtx.destination);

    freqData = new Uint8Array(analyser.frequencyBinCount);
  }

  function updateBeatLoop() {
    if (analyser && freqData && bgmAudio && !bgmAudio.paused) {
      analyser.getByteFrequencyData(freqData);
      let sum = 0;
      const bassBins = 12;
      for (let i = 0; i < bassBins; i++) {
        sum += freqData[i];
      }
      const avg = sum / bassBins / 255;
      const shaped = Math.pow(Math.min(1, avg * 1.45), 1.35);
      document.documentElement.style.setProperty("--beat", shaped.toFixed(3));
    } else {
      document.documentElement.style.setProperty("--beat", "0");
    }
    beatRafId = requestAnimationFrame(updateBeatLoop);
  }

  function activateBeatEngine() {
    setupBeatVisualizer();
    if (audioCtx?.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    if (!beatRafId) {
      updateBeatLoop();
    }
  }

  async function tryPlayBgm() {
    if (!bgmAudio || !soundEnabled) return;
    try {
      activateBeatEngine();
      await bgmAudio.play();
      if (!beatRafId) {
        updateBeatLoop();
      }
    } catch (_) {
      // รอการคลิกหรือแตะหน้าจอของผู้ใช้
    }
  }

  if (bgmAudio) {
    bgmAudio.src = DEFAULT_BGM_SRC;
    bgmAudio.volume = 0.07;

    bgmAudio.addEventListener("play", activateBeatEngine);
    bgmAudio.addEventListener("pause", () => {
      document.documentElement.style.setProperty("--beat", "0");
    });
    bgmAudio.addEventListener("error", () => {
      console.warn("โหลดไฟล์เพลงไม่สำเร็จ:", bgmAudio.src);
    });
  }

  tryPlayBgm();

  ["pointerdown", "keydown", "click"].forEach((evtName) => {
    document.addEventListener(
      evtName,
      () => {
        if (soundEnabled && bgmAudio?.paused) {
          tryPlayBgm();
        }
      },
      { once: true }
    );
  });

  function syncStyleControls() {
    styleControls.forEach((el) => {
      el.style.display = isEditing ? "inline-flex" : "none";
    });
  }

  function clearPickedText() {
    document.querySelectorAll("h2[data-field].is-picked").forEach((el) => {
      el.classList.remove("is-picked");
    });
    pickedTextEl = null;
  }

  function applyPickedStyle() {
    if (!pickedTextEl || !isEditing) return;
    const color = colorPicker?.value || "#ffd400";
    const glow = glowRange ? Number(glowRange.value) : 0;

    pickedTextEl.style.color = color;
    pickedTextEl.style.textShadow =
      glow > 0
        ? `0 0 ${Math.round(glow * 0.45)}px ${color}, 0 0 ${glow}px ${color}`
        : "none";
  }

  function saveData() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      alert("บันทึกข้อมูลไม่สำเร็จ (รูปอาจใหญ่เกินโควตา localStorage)");
    }
  }

  function applyEditableState(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll(".card-member").forEach((card) => {
      card.classList.toggle("is-editing", isEditing);
    });
    rootEl.querySelectorAll("h2[data-field]").forEach((el) => {
      el.contentEditable = isEditing ? "true" : "false";
      el.classList.toggle("editable-text", isEditing);
    });
    rootEl.querySelectorAll(".card-img").forEach((img) => {
      img.classList.toggle("editable-img", isEditing);
      img.title = isEditing ? "คลิกเพื่อเปลี่ยนรูป" : "";
    });
    rootEl.querySelectorAll(".dc-icon").forEach((icon) => {
      icon.classList.toggle("editable-dc", isEditing);
      const isLeader = Boolean(icon.closest('[data-leader="true"]'));
      const card = icon.closest(".card-member[data-index]");
      const idx = card ? Number(card.dataset.index) : -1;
      const dcUrl = isLeader ? state.leader.dcUrl : state.members[idx]?.dcUrl;

      if (isEditing) {
        icon.title = "คลิกเพื่อตั้งลิงก์ Discord (หรือพิมพ์ 'icon' เพื่อเปลี่ยนรูปไอคอน)";
      } else {
        icon.title = dcUrl ? `เปิดลิงก์ Discord: ${dcUrl}` : "ยังไม่ได้ตั้งลิงก์ Discord";
      }
    });
  }

  function renderLeader() {
    if (!leaderCard) return;
    const img = leaderCard.querySelector(".card-img");
    if (img && img.src !== state.leader.img) img.src = state.leader.img;

    const dcEl = leaderCard.querySelector(".dc-icon");
    const nextDc = state.leader.dcIcon || DEFAULT_DC_IMG;
    if (dcEl && dcEl.src !== nextDc) dcEl.src = nextDc;

    const roleEl = leaderCard.querySelector('h2[data-field="role"]');
    const userEl = leaderCard.querySelector('h2[data-field="user"]');
    const icEl = leaderCard.querySelector('h2[data-field="ic"]');

    if (roleEl) roleEl.textContent = state.leader.role;
    if (userEl) userEl.textContent = state.leader.user;
    if (icEl) icEl.textContent = `IC:${state.leader.ic}`;

    applyEditableState(leaderCard);
  }

  function renderMembers() {
    if (!container) return;
    container.innerHTML = state.members
      .map(
        (m, idx) => `
        <div class="card-member" data-index="${idx}" style="--i:${idx};">
          <button type="button" class="delete-card-btn" data-remove-index="${idx}" title="ลบการ์ดนี้">×</button>
          <img src="${m.img}" alt="รูปสมาชิก" class="card-img" />
          <div class="text-card"><h2 data-field="role">${m.role}</h2></div>
          <div class="text-card1"><h2>User:</h2></div>
          <div class="text-card2"><h2 data-field="user">${m.user}</h2></div>
          <div class="bird-card3"><h2 data-field="ic">IC:${m.ic}</h2></div>
          <img src="${m.dcIcon || DEFAULT_DC_IMG}" alt="Discord" class="dc-icon" />
        </div>
      `
      )
      .join("");

    applyEditableState(container);
  }

  function renderAll() {
    document.body.classList.toggle("is-editing", isEditing);
    renderLeader();
    renderMembers();
    syncStyleControls();
    if (!isEditing) {
      clearPickedText();
    }
  }

  function resetCardTilt(card) {
    card.classList.remove("is-tilted");
    card.style.removeProperty("--rx");
    card.style.removeProperty("--ry");
  }

  function promptImageUpdate(currentSrc, promptText, onUpdate) {
    const choice = prompt(promptText, currentSrc);
    if (choice === null) return;

    if (choice.trim().toLowerCase() === "file") {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/gif,image/*";
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => onUpdate(reader.result);
        reader.readAsDataURL(file);
      };
      input.click();
    } else if (choice.trim()) {
      onUpdate(choice.trim());
    }
  }

  document.addEventListener("input", (e) => {
    if (!isEditing) return;
    const h2 = e.target.closest("h2[data-field]");
    if (!h2) return;

    const field = h2.dataset.field;
    let val = h2.textContent.trim();
    if (field === "ic" && val.toUpperCase().startsWith("IC:")) {
      val = val.slice(3).trim();
    }

    if (h2.closest('[data-leader="true"]')) {
      state.leader[field] = val;
    } else {
      const card = h2.closest(".card-member[data-index]");
      if (!card) return;
      const idx = Number(card.dataset.index);
      if (state.members[idx]) {
        state.members[idx][field] = val;
      }
    }
    saveData();
  });

  document.addEventListener("click", (e) => {
    const dcIcon = e.target.closest(".dc-icon");
    if (dcIcon) {
      e.stopPropagation();

      const isLeader = Boolean(dcIcon.closest('[data-leader="true"]'));
      const card = dcIcon.closest(".card-member[data-index]");
      const idx = card ? Number(card.dataset.index) : -1;
      const targetObj = isLeader ? state.leader : state.members[idx];
      if (!targetObj) return;

      if (!isEditing) {
        const safeUrl = normalizeUrl(targetObj.dcUrl);
        if (!safeUrl) {
          alert("ยังไม่ได้ตั้งลิงก์ Discord ของคนนี้ครับ (เปิดโหมดแก้ไขแล้วคลิกที่ไอคอนเพื่อใส่ลิงก์)");
          return;
        }
        window.open(safeUrl, "_blank", "noopener,noreferrer");
        return;
      }

      const inputChoice = prompt(
        "วางลิงก์แอด/โปรไฟล์ Discord (เช่น https://discord.com/users/...) หรือพิมพ์ 'icon' เพื่อเปลี่ยนรูปไอคอน:",
        targetObj.dcUrl || ""
      );
      if (inputChoice === null) return;

      if (inputChoice.trim().toLowerCase() === "icon") {
        promptImageUpdate(
          targetObj.dcIcon || DEFAULT_DC_IMG,
          "วางลิงก์รูปไอคอน Discord (URL) หรือพิมพ์ 'file' เพื่อเลือกรูปจากเครื่อง:",
          (newSrc) => {
            targetObj.dcIcon = newSrc;
            saveData();
            renderAll();
          }
        );
      } else {
        targetObj.dcUrl = inputChoice.trim();
        saveData();
        renderAll();
      }
      return;
    }

    if (!isEditing) return;

    const delBtn = e.target.closest(".delete-card-btn");
    if (delBtn) {
      e.stopPropagation();
      const idx = Number(delBtn.dataset.removeIndex);
      if (idx >= 0 && state.members[idx]) {
        state.members.splice(idx, 1);
        saveData();
        renderMembers();
      }
      return;
    }

    const targetH2 = e.target.closest("h2[data-field]");
    if (targetH2) {
      clearPickedText();
      pickedTextEl = targetH2;
      pickedTextEl.classList.add("is-picked");
      return;
    }

    const img = e.target.closest(".card-img");
    if (!img) return;

    const isLeader = Boolean(img.closest('[data-leader="true"]'));
    const card = img.closest(".card-member[data-index]");
    const idx = card ? Number(card.dataset.index) : -1;
    const currentImg = isLeader ? state.leader.img : state.members[idx]?.img || DEFAULT_IMG;

    promptImageUpdate(
      currentImg,
      "วางลิงก์รูปภาพใหม่ (URL) หรือพิมพ์ 'file' เพื่อเลือกรูปจากเครื่อง:",
      (newSrc) => {
        if (isLeader) state.leader.img = newSrc;
        else if (idx >= 0 && state.members[idx]) state.members[idx].img = newSrc;
        saveData();
        renderAll();
      }
    );
  });

  colorPicker?.addEventListener("input", applyPickedStyle);
  glowRange?.addEventListener("input", applyPickedStyle);

  if (toggleEditBtn) {
    toggleEditBtn.addEventListener("click", () => {
      isEditing = !isEditing;
      toggleEditBtn.textContent = isEditing ? "โหมดแก้ไข: เปิดอยู่" : "โหมดแก้ไข: ปิด";
      toggleEditBtn.classList.toggle("active", isEditing);
      renderAll();
    });
  }

  if (addMemberBtn) {
    addMemberBtn.addEventListener("click", () => {
      const nextNum = state.members.length + 1;
      state.members.push({
        role: "MEMBER",
        user: `User${String(nextNum).padStart(2, "0")}`,
        ic: `Name${String(nextNum).padStart(2, "0")}`,
        img: DEFAULT_IMG,
        dcIcon: DEFAULT_DC_IMG,
        dcUrl: "",
      });
      saveData();
      renderMembers();
    });
  }

  if (removeLastMemberBtn) {
    removeLastMemberBtn.addEventListener("click", () => {
      if (state.members.length === 0) return;
      state.members.pop();
      saveData();
      renderMembers();
    });
  }

  if (exportBtn) {
    exportBtn.addEventListener("click", () => {
      navigator.clipboard?.writeText(JSON.stringify(state, null, 2));
      alert("ก๊อปปี้ข้อมูลรายชื่อ (JSON) ลงคลิปบอร์ดแล้วครับ");
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      if (!confirm("รีเซ็ตข้อมูลทั้งหมดกลับเป็นค่าเริ่มต้นใช่ไหม?")) return;
      localStorage.removeItem(STORAGE_KEY);
      state = cloneDefault();
      renderAll();
    });
  }

  document.addEventListener("mousemove", (e) => {
    const card = e.target.closest(".card-member");

    document.querySelectorAll(".card-member.is-tilted").forEach((other) => {
      if (other !== card) resetCardTilt(other);
    });

    if (!card) return;

    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const normX = x / rect.width - 0.5;
    const normY = y / rect.height - 0.5;

    const rotateY = (normX * 4 * MAX_TILT).toFixed(2);
    const rotateX = (-normY * 4 * MAX_TILT).toFixed(2);

    card.classList.add("is-tilted");
    card.style.setProperty("--x", `${x}px`);
    card.style.setProperty("--y", `${y}px`);
    card.style.setProperty("--rx", `${rotateX}deg`);
    card.style.setProperty("--ry", `${rotateY}deg`);
  });

  document.addEventListener("mouseleave", () => {
    document.querySelectorAll(".card-member.is-tilted").forEach(resetCardTilt);
  });

  const preloader = document.getElementById("preloader");
  if (preloader) {
    const hidePreloader = () => {
      setTimeout(() => {
        preloader.classList.add("is-done");
      }, 600);
    };

    if (document.readyState === "complete") {
      hidePreloader();
    } else {
      window.addEventListener("load", hidePreloader, { once: true });
      setTimeout(hidePreloader, 1800);
    }
  }

  renderAll();
});