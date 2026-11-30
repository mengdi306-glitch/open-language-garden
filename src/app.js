(function () {
  const DATA = window.OPEN_GARDEN_DATA;
  const SPRINT = window.CET4_SPRINT_DATA;
  const TRANS = window.CET4_TRANS_HUB;
  const WCOACH = window.CET4_WRITING_COACH;
  const STORE_PREFIX = "open_lang_garden_v1_";

  let speechVoiceLang = "en-US";
  let selectedVoiceURI = "";
  let speechRate = 1.0;

  // Room 01 state
  let currentSetIdx = 0;
  let currentPieceIdx = 0;
  let blindStemMode = true;
  let pieceStopBound = null;
  let preReadTimer = null;
  let essayTimer = null;
  let essaySecondsLeft = 1500;
  let pieceTranscriptOpen = false;
  let hideScriptZh = false;

  // Room 02 & 03 state
  let wcIdx = 0;
  let wcTimer = null;
  let wcSecLeft = 1500;
  let activeTransCat = "all";

  // Room 06, 07, 08, 09 state
  let activeVlogIdx = 0;
  let activeLensIdx = 0;
  let lensState = { "lens-core": true, "lens-att": true, "lens-chunk": true };
  let activeNeedleSlots = {};
  let fcFilter = "all";
  let fcIndex = 0;
  let maskMiniCardCn = false;
  let micRec = null;
  let isMicOn = false;
  let cohMicRec = null;
  let isCohMicOn = false;

  function getJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(STORE_PREFIX + key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function setJSON(key, val) {
    try {
      localStorage.setItem(STORE_PREFIX + key, JSON.stringify(val));
    } catch (e) {}
  }

  function escHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function safeJsStr(s) {
    return String(s || "")
      .replace(/\\/g, "\\\\")
      .replace(/`/g, "")
      .replace(/'/g, "\\'")
      .replace(/\r?\n/g, " ");
  }

  function fmtSec(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  // ==================== 1. NAVIGATION, COUNTDOWN & SHARE ====================
  window.switchTab = function (tabId) {
    document.querySelectorAll(".view-pane").forEach((el) => {
      el.classList.toggle("active", el.id === "view-" + tabId);
    });
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabId);
    });
    setJSON("last_tab", tabId);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  window.copyShareUrl = function (btn) {
    const url = window.location.href;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        const old = btn.textContent;
        btn.textContent = "✅ 链接已复制！快发给同学一起刷题吧";
        setTimeout(() => {
          btn.textContent = old;
        }, 2400);
      });
    } else {
      window.prompt("复制下方网址分享给好友：", url);
    }
  };

  window.exportStudyBackup = function () {
    const dump = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(STORE_PREFIX)) {
        dump[k] = localStorage.getItem(k);
      }
    }
    const blob = new Blob([JSON.stringify(dump, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `open-language-garden-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  window.resetAllProgress = function () {
    if (!window.confirm("确定要清空本浏览器中的所有做题记录与草稿吗？此操作不可撤销。")) return;
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(STORE_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
    window.location.reload();
  };

  function getTargetExamDate() {
    let saved = localStorage.getItem(STORE_PREFIX + "custom_exam_date");
    if (!saved) {
      // Pick upcoming June 13 or Dec 12 automatically if default passed
      const now = new Date();
      const y = now.getFullYear();
      const june = new Date(`${y}-06-13T09:00:00`);
      const dec = new Date(`${y}-12-12T09:00:00`);
      if (now < june) saved = `${y}-06-13`;
      else if (now < dec) saved = `${y}-12-12`;
      else saved = `${y + 1}-06-12`;
    }
    return saved;
  }

  window.updateCustomExamDate = function (val) {
    if (!val) return;
    localStorage.setItem(STORE_PREFIX + "custom_exam_date", val);
    renderCountdown();
  };

  function renderCountdown() {
    const dateStr = getTargetExamDate();
    const inp = document.getElementById("examDateInput");
    if (inp) inp.value = dateStr;
    const now = new Date();
    const target = new Date(dateStr + "T09:00:00");
    const diffDays = Math.max(0, Math.ceil((target - now) / (1000 * 60 * 60 * 24)));
    const badge = document.getElementById("cetCountdown");
    if (badge) {
      badge.textContent = diffDays > 0 ? `距目标考试 (${dateStr.slice(5)}) · D-${diffDays}` : `决战日 (${dateStr.slice(5)}) · 旗开得胜`;
    }
  }

  function updateHeroMastery() {
    let listenDone = 0;
    if (SPRINT && SPRINT.examSets) {
      SPRINT.examSets.forEach((st) => {
        const m = getJSON("cet_listen_ans_" + st.id, {});
        listenDone += Object.keys(m).length;
      });
    }
    const wcDone = Object.keys(getJSON("wc_done_map", {})).length;
    const trDone = Object.keys(getJSON("tr_done_map", {})).length;
    const fcRatings = getJSON("fc_ratings", {});
    const fcEasy = Object.values(fcRatings).filter((v) => v === "easy" || v === "good").length;

    const sumEl = document.getElementById("heroMasterySummary");
    if (sumEl) {
      sumEl.textContent = `全站学习进度：真题听力 ${listenDone}/150 · 写作精练 ${wcDone}/8 · 翻译通关 ${trDone}/12 · 闪卡稳固 ${fcEasy}/${DATA.flashcards.length}`;
    }
    const pct = Math.min(100, Math.max(6, Math.round(((listenDone / 150) * 40 + (wcDone / 8) * 20 + (trDone / 12) * 20 + (fcEasy / DATA.flashcards.length) * 20))));
    const fill = document.getElementById("heroProgressFill");
    if (fill) fill.style.width = pct + "%";
  }

  // ==================== 2. NATURAL HUMAN VOICE TTS ENGINE ====================
  function pickBestVoice(langPrefix) {
    if (!("speechSynthesis" in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    if (selectedVoiceURI) {
      const exact = voices.find((v) => v.voiceURI === selectedVoiceURI);
      if (exact) return exact;
    }
    const preferred = langPrefix === "en-GB"
      ? ["Daniel", "Serena", "Google UK English Female", "Google UK English Male", "Martha"]
      : ["Samantha", "Ava", "Allison", "Google US English", "Alex", "Aria"];
    for (const name of preferred) {
      const hit = voices.find((v) => v.name.includes(name));
      if (hit) return hit;
    }
    return voices.find((v) => v.lang && v.lang.startsWith(langPrefix)) || voices.find((v) => v.lang && v.lang.startsWith("en")) || null;
  }

  function populateHumanVoiceSelect() {
    const sel = document.getElementById("humanVoiceSelectTop");
    if (!sel || !("speechSynthesis" in window)) return;
    const voices = (window.speechSynthesis.getVoices() || []).filter((v) => v.lang && v.lang.startsWith("en"));
    if (!voices.length) {
      sel.innerHTML = `<option value="">系统自然英语语音</option>`;
      return;
    }
    sel.innerHTML = `<option value="">智能优选自然人声</option>` + voices
      .slice(0, 16)
      .map((v) => `<option value="${escHtml(v.voiceURI)}">${escHtml(v.name)} (${escHtml(v.lang)})</option>`)
      .join("");
  }

  window.selectHumanVoice = function (uri) {
    selectedVoiceURI = uri || "";
  };

  window.setVoiceOpt = function (lang, rate) {
    if (lang) {
      speechVoiceLang = lang;
      document.querySelectorAll("[data-lang]").forEach((b) => {
        b.classList.toggle("primary", b.dataset.lang === lang);
      });
    }
    if (rate) {
      speechRate = rate;
      document.querySelectorAll("[data-rate]").forEach((b) => {
        b.classList.toggle("primary", Math.abs(parseFloat(b.dataset.rate) - rate) < 0.01);
      });
      document.querySelectorAll("audio").forEach((a) => {
        a.playbackRate = rate;
      });
    }
  };

  window.speakText = function (txt) {
    if (!("speechSynthesis" in window) || !txt) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(txt);
    u.lang = speechVoiceLang;
    u.rate = speechRate;
    const v = pickBestVoice(speechVoiceLang);
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  };

  // ==================== 3. ROOM 01: 6 REAL CET-4 SETS & BILINGUAL TRANSCRIPTS ====================
  function renderParaphraseAndSchedule() {
    if (!SPRINT) return;
    const paraBody = document.getElementById("paraphraseTbody");
    if (paraBody) {
      paraBody.innerHTML = SPRINT.paraphraseBank
        .map(
          (p) => `
          <tr>
            <td><span class="pill ochre">${escHtml(p.type)}</span></td>
            <td><span class="en-crisp" style="font-size:15px;">${escHtml(p.heard)}</span> <button class="btn sm" onclick="speakText('${safeJsStr(p.heard.split("/")[0])}')">🔊</button></td>
            <td><strong class="en-crisp" style="font-size:15px; color:var(--forest);">${escHtml(p.option)}</strong></td>
            <td style="font-size:13.2px; color:var(--ink-soft);">${escHtml(p.tip)}</td>
          </tr>
        `
        )
        .join("");
    }
    const calBody = document.getElementById("plannerCalTbody");
    if (calBody && SPRINT.calendarSchedule) {
      calBody.innerHTML = SPRINT.calendarSchedule
        .map(
          (c) => `
          <tr>
            <td><strong style="color:var(--terra);">${escHtml(c.dates)}</strong></td>
            <td><strong>${escHtml(c.focus)}</strong></td>
            <td style="font-size:13.3px; color:var(--ink-soft);">${escHtml(c.input)}</td>
            <td style="font-size:13.3px; color:var(--forest); font-weight:600;">${escHtml(c.output)}</td>
          </tr>
        `
        )
        .join("");
    }
  }

  function formatTranscriptParas(paras) {
    if (!paras || !paras.length) return "<p>暂无听力原文</p>";
    return paras
      .map((p) => {
        let rawEn = String(p.en || "").trim();
        let speakerBadge = "";
        if (/^M:\s*/i.test(rawEn)) {
          speakerBadge = `<span class="pill klein" style="margin-right:6px; font-family:var(--mono);">👨 男声 M</span>`;
          rawEn = rawEn.replace(/^M:\s*/i, "");
        } else if (/^W:\s*/i.test(rawEn)) {
          speakerBadge = `<span class="pill terra" style="margin-right:6px; font-family:var(--mono);">👩 女声 W</span>`;
          rawEn = rawEn.replace(/^W:\s*/i, "");
        }
        return `
          <div class="script-para">
            <div class="script-para-top">
              <div class="en-crisp" style="flex:1;">
                <span class="script-pno">P${p.pno}</span>${speakerBadge}${escHtml(rawEn)}
              </div>
              <button class="btn sm" title="单独慢读本段" onclick="speakText('${safeJsStr(rawEn)}')">🔊</button>
            </div>
            ${p.zh ? `<div class="script-zh">${escHtml(p.zh)}</div>` : ""}
          </div>
        `;
      })
      .join("");
  }

  window.toggleScriptZh = function () {
    hideScriptZh = !hideScriptZh;
    document.querySelectorAll(".script-list").forEach((el) => {
      el.classList.toggle("hide-zh", hideScriptZh);
    });
    document.querySelectorAll(".zh-toggle-btn").forEach((btn) => {
      btn.textContent = hideScriptZh ? "👁️ 显示中文译文" : "🙈 隐藏中文（纯英盲跟读）";
    });
  };

  window.togglePieceTranscriptOpen = function () {
    const det = document.getElementById("pieceTranscriptDet");
    if (!det) return;
    det.open = !det.open;
    pieceTranscriptOpen = det.open;
    if (det.open) det.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  window.jumpPlayPieceFromAll = function (pIdx) {
    selectListeningPiece(pIdx, true);
    const consoleEl = document.querySelector(".exam-audio-console");
    if (consoleEl) consoleEl.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  // 3-Tier Cloud Failover so public web users NEVER hit broken audio!
  window.onExamAudioError = function (aud, remoteUrl, backupUrl) {
    const st = document.getElementById("examAudioStatus");
    if (!aud.dataset.triedPrimaryRemote && remoteUrl) {
      aud.dataset.triedPrimaryRemote = "1";
      aud.src = remoteUrl;
      aud.load();
      if (st) st.textContent = "☁️ 已自动连接全国统考高清云端原音镜像（拖动进度条或点播本篇即刻起播）";
    } else if (!aud.dataset.triedBackupRemote && backupUrl) {
      aud.dataset.triedBackupRemote = "1";
      aud.src = backupUrl;
      aud.load();
      if (st) st.textContent = "☁️ 已切换至全球 CDN 备用统考原音线路";
    }
  };

  window.selectExamSet = function (idx) {
    currentSetIdx = idx;
    currentPieceIdx = 0;
    pieceStopBound = null;
    pieceTranscriptOpen = false;
    if (preReadTimer) clearInterval(preReadTimer);
    renderExamSetView();
  };

  window.selectListeningPiece = function (pIdx, autoPlay) {
    const prevAudio = document.getElementById("cetExamAudio");
    const wasLoaded = prevAudio && prevAudio.src;
    currentPieceIdx = pIdx;
    pieceStopBound = null;
    pieceTranscriptOpen = false;
    if (preReadTimer) clearInterval(preReadTimer);
    renderListeningPieceStage(!wasLoaded);
    if (autoPlay) playCurrentPieceAudio();
  };

  window.toggleBlindStem = function () {
    blindStemMode = !blindStemMode;
    renderListeningPieceStage(false);
  };

  window.setExamAudioRate = function (r) {
    speechRate = r;
    const aud = document.getElementById("cetExamAudio");
    if (aud) aud.playbackRate = r;
    document.querySelectorAll("[data-exam-rate]").forEach((b) => {
      b.classList.toggle("primary", Math.abs(parseFloat(b.dataset.examRate) - r) < 0.01);
    });
  };

  window.playCurrentPieceAudio = function () {
    const cur = SPRINT.examSets[currentSetIdx];
    if (!cur) return;
    const piece = cur.pieces[currentPieceIdx];
    const aud = document.getElementById("cetExamAudio");
    const st = document.getElementById("examAudioStatus");
    if (!aud || !piece) return;

    pieceStopBound = piece.end;
    aud.playbackRate = speechRate;

    const seekAndPlay = () => {
      try {
        aud.currentTime = piece.start;
      } catch (e) {}
      aud.play().catch(() => {});
      if (st) {
        st.textContent = `🎙️ 正在播放考场原音：${piece.fullLabel}（${fmtSec(piece.start)} – ${fmtSec(piece.end)}，本篇结束自动暂停）`;
      }
    };

    if (aud.readyState >= 1) {
      seekAndPlay();
    } else {
      aud.addEventListener("loadedmetadata", seekAndPlay, { once: true });
      aud.load();
    }
  };

  window.playFullExamBroadcast = function () {
    const aud = document.getElementById("cetExamAudio");
    const st = document.getElementById("examAudioStatus");
    if (!aud) return;
    pieceStopBound = null;
    aud.playbackRate = speechRate;
    try {
      aud.currentTime = 0;
    } catch (e) {}
    aud.play().catch(() => {});
    if (st) st.textContent = "🎙️ 正在完整连播整套 25 分钟全国四级统考广播（含试音、Directions 与答题停顿）";
  };

  function bindExamAudioTimeguard() {
    const aud = document.getElementById("cetExamAudio");
    if (!aud || aud.dataset.boundGuard) return;
    aud.dataset.boundGuard = "1";
    aud.addEventListener("timeupdate", () => {
      if (pieceStopBound !== null && aud.currentTime >= pieceStopBound) {
        aud.pause();
        pieceStopBound = null;
        const st = document.getElementById("examAudioStatus");
        if (st) st.textContent = "⏸ 本篇考场录音播报完毕！请勾选答案并展开听力原文或同义替换精析。";
      }
    });
  }

  window.start15sPreRead = function () {
    if (preReadTimer) clearInterval(preReadTimer);
    const aud = document.getElementById("cetExamAudio");
    if (aud) aud.pause();
    const wrap = document.getElementById("preReadBarWrap");
    const fill = document.getElementById("preReadFill");
    const lbl = document.getElementById("preReadLabel");
    if (wrap) wrap.style.display = "block";
    let left = 15;
    if (fill) fill.style.width = "100%";
    if (lbl) lbl.textContent = `⏱️ 抢跑预读倒计时：${left} 秒（只扫下方各题 ABCD 动词与宾语差异，戒掉逐字心译！）`;

    preReadTimer = setInterval(() => {
      left--;
      if (fill) fill.style.width = Math.max(0, (left / 15) * 100) + "%";
      if (left > 0) {
        if (lbl) lbl.textContent = `⏱️ 抢跑预读倒计时：${left} 秒（准备竖耳抓导语、转折词与建议句！）`;
      } else {
        clearInterval(preReadTimer);
        if (lbl) lbl.textContent = "🎙️ 考场原音已起播！抓同义改写，听到对应意群果断勾选！";
        playCurrentPieceAudio();
      }
    }, 1000);
  };

  window.gradePieceQuestion = function (qno, oIdx) {
    const cur = SPRINT.examSets[currentSetIdx];
    if (!cur) return;
    const ansMap = getJSON("cet_listen_ans_" + cur.id, {});
    ansMap[qno] = oIdx;
    setJSON("cet_listen_ans_" + cur.id, ansMap);
    renderListeningPieceStage(false);
    updateHeroMastery();
  };

  function renderListeningPieceStage(reloadAudioSrc) {
    if (!SPRINT) return;
    const cur = SPRINT.examSets[currentSetIdx];
    if (!cur) return;
    const piece = cur.pieces[currentPieceIdx] || cur.pieces[0];
    const ansMap = getJSON("cet_listen_ans_" + cur.id, {});

    let totalDone = 0;
    let totalCorrect = 0;
    cur.pieces.forEach((p) => {
      p.questions.forEach((q) => {
        if (ansMap[q.qno] !== undefined) {
          totalDone++;
          if (ansMap[q.qno] === q.ans) totalCorrect++;
        }
      });
    });

    const scoreEl = document.getElementById("setListenScorePill");
    if (scoreEl) {
      scoreEl.textContent = `本卷听力进度：已答 ${totalDone}/25 · 正确 ${totalCorrect}/${totalDone || 25}`;
    }

    const navEl = document.getElementById("pieceNavWrap");
    if (navEl) {
      navEl.innerHTML = cur.pieces
        .map((p, idx) => {
          const allAnswered = p.questions.every((q) => ansMap[q.qno] !== undefined);
          const rightCnt = p.questions.filter((q) => ansMap[q.qno] === q.ans).length;
          return `
            <button class="piece-chip ${idx === currentPieceIdx ? "active" : ""} ${allAnswered ? "done" : ""}" onclick="selectListeningPiece(${idx}, false)">
              <span>${escHtml(p.shortLabel)}</span>
              ${allAnswered ? `<span style="font-family:var(--mono); font-size:11px;">(${rightCnt}/${p.questions.length})</span>` : ""}
            </button>
          `;
        })
        .join("");
    }

    const metaLbl = document.getElementById("pieceMetaTitle");
    if (metaLbl) {
      metaLbl.innerHTML = `<strong>${escHtml(piece.fullLabel)}</strong> <span class="pill ochre" style="margin-left:6px;">${escHtml(piece.genreTip)}</span> <span style="font-family:var(--mono); font-size:12px; color:var(--ink-faint); margin-left:6px;">录音区间 ${fmtSec(piece.start)}–${fmtSec(piece.end)}</span>`;
    }

    const blindBtn = document.getElementById("blindStemBtn");
    if (blindBtn) {
      blindBtn.textContent = blindStemMode
        ? "🙈 真卷模式：已隐藏问题题干（只扫 ABCD 预判，点此可看题干）"
        : "👁️ 辅助模式：已展开问题题干（点此切回考场无题干盲听）";
      blindBtn.classList.toggle("primary", !blindStemMode);
    }

    if (reloadAudioSrc) {
      const aud = document.getElementById("cetExamAudio");
      if (aud) {
        delete aud.dataset.triedPrimaryRemote;
        delete aud.dataset.triedBackupRemote;
        aud.src = cur.audioLocal;
        aud.load();
      }
    }

    const scriptWrap = document.getElementById("pieceTranscriptWrap");
    if (scriptWrap) {
      const paras = piece.transcript || [];
      scriptWrap.innerHTML = `
        <details class="quiz" id="pieceTranscriptDet" ${pieceTranscriptOpen ? "open" : ""} style="margin:0;">
          <summary style="font-size:14.2px;">📄 展开本篇完整听力原文（${escHtml(piece.shortLabel)} · 共 ${paras.length} 段中英双语精校｜建议先盲听作答再核对跟读！）</summary>
          <div class="ans" style="background:#FCF9F2; padding:14px 16px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px; padding-bottom:9px; border-bottom:1px solid var(--line);">
              <span style="font-size:13.2px; color:var(--ink-soft);">🎧 <strong>550+ 三遍精听法：</strong>① 先盲听选答案 ➔ ② 对照双语揪出连读吞音词 ➔ ③ 点右侧隐藏中文，跟着原音做<strong>影子跟读（Shadowing）</strong>！</span>
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <button class="btn sm primary" onclick="playCurrentPieceAudio()">▶ 重播本篇原音对照跟读</button>
                <button class="btn sm zh-toggle-btn" onclick="toggleScriptZh()">${hideScriptZh ? "👁️ 显示中文译文" : "🙈 隐藏中文（纯英盲跟读）"}</button>
              </div>
            </div>
            <div class="script-list ${hideScriptZh ? "hide-zh" : ""}">
              ${formatTranscriptParas(paras)}
            </div>
          </div>
        </details>
      `;
      const detEl = document.getElementById("pieceTranscriptDet");
      if (detEl) {
        detEl.addEventListener("toggle", () => {
          pieceTranscriptOpen = detEl.open;
        });
      }
    }

    const qWrap = document.getElementById("pieceQuestionsWrap");
    if (qWrap) {
      qWrap.innerHTML = piece.questions
        .map((q) => {
          const picked = ansMap[q.qno];
          const answered = picked !== undefined;
          const showStem = !blindStemMode || answered;
          return `
            <div class="practice-box" style="background:#FFFFFF; margin-bottom:12px;">
              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:9px;">
                <div>
                  <span class="pill klein" style="margin-right:6px;">第 ${q.qno} 题</span>
                  ${
                    showStem
                      ? `<strong class="en-crisp" style="font-size:15.5px;">${escHtml(q.stem)}</strong>`
                      : `<span class="stem-masked">🎧 真实考场试卷不印问题题干——请先竖耳听本篇末尾播音员提问（作答后自动揭晓题干）</span>`
                  }
                </div>
              </div>
              <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(235px, 1fr)); gap:8px;">
                ${q.opts
                  .map((opt, oIdx) => {
                    let cls = "btn";
                    if (answered) {
                      if (oIdx === q.ans) cls += " forest";
                      else if (oIdx === picked) cls += " terra";
                    }
                    return `<button class="${cls}" style="justify-content:flex-start; text-align:left;" onclick="gradePieceQuestion(${q.qno}, ${oIdx})">${escHtml(opt)}</button>`;
                  })
                  .join("")}
              </div>
              <div style="display:${answered ? "block" : "none"}; margin-top:10px; padding:10px 14px; background:#F4F8F6; border-left:4px solid ${picked === q.ans ? "var(--forest)" : "var(--terra)"}; border-radius:8px; font-size:13.5px; line-height:1.68;">
                <div><strong>${picked === q.ans ? "✅ 稳稳命中考场同义替换！" : "❌ 小心视听原词或偷换概念陷阱！"}</strong></div>
                ${q.loc ? `<div style="margin-top:4px;">🎯 <strong>考场原音定位：</strong><span class="en-crisp" style="font-size:14.5px; color:var(--klein);">${escHtml(q.loc)}</span></div>` : ""}
                ${q.signal ? `<div style="margin-top:3px; color:var(--ink-soft);">🚦 <strong>竖耳听音信号：</strong>${escHtml(q.signal)}</div>` : ""}
                ${q.replace ? `<div style="margin-top:3px; color:var(--forest);">🔗 <strong>同义改写链路：</strong>${escHtml(q.replace)}</div>` : ""}
                ${q.trap ? `<div style="margin-top:3px; color:#8A560C;">💣 <strong>干扰项排雷：</strong>${escHtml(q.trap)}</div>` : ""}
              </div>
            </div>
          `;
        })
        .join("");
    }
  }

  window.gradeSetReading = function (oIdx) {
    const cur = SPRINT.examSets[currentSetIdx];
    if (!cur) return;
    cur.readingOpts.forEach((_, i) => {
      const b = document.getElementById("setR_" + i);
      if (!b) return;
      b.classList.remove("forest", "terra");
      if (i === cur.readingAns) b.classList.add("forest");
      else if (i === oIdx) b.classList.add("terra");
    });
    const fb = document.getElementById("setR_fb");
    if (fb) {
      fb.style.display = "block";
      fb.innerHTML = (oIdx === cur.readingAns ? "✅ <strong>精准锁定核心结构句！</strong> " : "❌ <strong>误入细节干扰项！</strong> ") + escHtml(cur.readingMap);
    }
  };

  window.toggleEssayTimer = function () {
    const btn = document.getElementById("essayTimerBtn");
    if (essayTimer) {
      clearInterval(essayTimer);
      essayTimer = null;
      if (btn) btn.textContent = "▶️ 继续倒计时 (" + fmtSec(essaySecondsLeft) + ")";
      return;
    }
    essaySecondsLeft = 1500;
    if (btn) btn.textContent = "⏸ 剩余 " + fmtSec(essaySecondsLeft);
    essayTimer = setInterval(() => {
      essaySecondsLeft--;
      if (essaySecondsLeft <= 0) {
        clearInterval(essayTimer);
        essayTimer = null;
        if (btn) btn.textContent = "⏰ 25:00 时间到！";
      } else if (btn) {
        btn.textContent = "⏸ 剩余 " + fmtSec(essaySecondsLeft);
      }
    }, 1000);
  };

  window.onEssayInput = function (setId, val) {
    localStorage.setItem(STORE_PREFIX + "essay_" + setId, val);
    const words = (val.trim().match(/\b[a-zA-Z'-]+\b/g) || []).length;
    const wcEl = document.getElementById("essayWordCount");
    if (wcEl) {
      wcEl.textContent = `当前词数：${words} words（四级黄金区间 135–165 words）`;
      wcEl.style.color = words >= 125 && words <= 185 ? "var(--forest)" : "var(--ink-faint)";
    }
    const warnEl = document.getElementById("essayClicheWarn");
    if (warnEl) {
      const cliches = [
        [/\bvery\b/i, "very ➔ 试换 extremely / remarkably / profoundly"],
        [/\bmore and more\b/i, "more and more ➔ 试换 an increasing number of / growing"],
        [/\bi think\b/i, "I think ➔ 试换 From my perspective / Personally"],
        [/\bimportant\b/i, "important ➔ 试换 pivotal / indispensable / integral"],
        [/\bsolve\b/i, "solve ➔ 试换 address / tackle / alleviate"]
      ];
      const hits = cliches.filter(([rx]) => rx.test(val)).map(([, msg]) => `<span class="check-chip warn">💡 ${msg}</span>`);
      warnEl.innerHTML = hits.length ? hits.join("") : (words > 20 ? `<span class="check-chip pass">✨ 零口水词预警！词汇档次很棒</span>` : "");
    }
  };

  window.onSetTransInput = function (setId, val) {
    localStorage.setItem(STORE_PREFIX + "set_trans_" + setId, val);
  };

  function renderExamSetView() {
    if (!SPRINT) return;
    const tabsEl = document.getElementById("examSetTabs");
    if (tabsEl) {
      tabsEl.innerHTML = SPRINT.examSets
        .map((st, i) => `<button class="btn ${i === currentSetIdx ? "primary" : ""}" onclick="selectExamSet(${i})">${escHtml(st.year)}</button>`)
        .join("");
    }
    const cur = SPRINT.examSets[currentSetIdx];
    const stage = document.getElementById("examSetStage");
    if (!stage || !cur) return;

    const savedEssay = localStorage.getItem(STORE_PREFIX + "essay_" + cur.id) || "";
    const savedTrans = localStorage.getItem(STORE_PREFIX + "set_trans_" + cur.id) || "";
    const remoteSafe = safeJsStr(cur.audioRemote || "");
    const backupSafe = safeJsStr(cur.audioBackup || "");

    stage.innerHTML = `
      <div class="card-linen" style="margin-bottom:16px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <div>
          <strong style="font-family:var(--serif); font-size:19px; color:var(--klein);">${escHtml(cur.year)}</strong>
          <span class="pill terra" style="margin-left:8px;">${escHtml(cur.badge)}</span>
        </div>
        <span class="pill forest" id="setListenScorePill">本卷听力进度：0/25</span>
      </div>

      <div class="card" style="margin-bottom:18px;">
        <div class="sec-title">
          <span>🎙️ 模块一 · 全国四级统考真实考场广播原音（全卷 8 篇 · 1–25 题 + 中英双语原文）</span>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button class="btn sm" id="blindStemBtn" onclick="toggleBlindStem()"></button>
            <button class="btn terra" onclick="start15sPreRead()">⏱️ 15 秒抢跑预读 → 自动播本篇原音</button>
          </div>
        </div>

        <p style="font-size:13.5px; color:var(--ink-soft); margin-bottom:8px;">
          任选下方 8 篇（3篇新闻 + 2篇长对话 + 3篇短文），先用 15 秒扫读四个选项动词差异，听完勾选后再点开<strong>「📄 本篇听力原文」</strong>核对连读与同义改写：
        </p>

        <div class="piece-nav" id="pieceNavWrap"></div>

        <div class="exam-audio-console">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <div id="pieceMetaTitle"></div>
            <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
              <button class="btn sm primary" onclick="playCurrentPieceAudio()">▶ 播本篇考场原音</button>
              <button class="btn sm forest" onclick="togglePieceTranscriptOpen()">📄 本篇听力原文</button>
              <button class="btn sm" onclick="playFullExamBroadcast()">📻 连播 25 分钟全卷广播</button>
              <button class="btn sm" data-exam-rate="0.85" onclick="setExamAudioRate(0.85)">0.85x</button>
              <button class="btn sm primary" data-exam-rate="1.0" onclick="setExamAudioRate(1.0)">1.0x 原速</button>
              <button class="btn sm" data-exam-rate="1.15" onclick="setExamAudioRate(1.15)">1.15x</button>
            </div>
          </div>
          <audio id="cetExamAudio" controls preload="metadata" src="${escHtml(cur.audioLocal)}" onerror="onExamAudioError(this, '${remoteSafe}', '${backupSafe}')"></audio>
          <div id="examAudioStatus" style="font-size:12.3px; color:var(--klein); margin-top:6px;">
            ✓ 已就绪高清四级统考录音 + 全卷 8 篇中英双语听力原文（内置双云端自动容灾线路，点开即听）
          </div>
        </div>

        <div id="preReadBarWrap" style="display:none; margin:10px 0 12px;">
          <div style="display:flex; justify-content:space-between; font-size:12.5px; font-weight:700; color:var(--terra); margin-bottom:4px;">
            <span id="preReadLabel">抢跑预读倒计时：15 秒</span>
            <button class="btn sm" onclick="playCurrentPieceAudio()">跳过倒计时直接起播 🔊</button>
          </div>
          <div class="progress-track"><div class="progress-fill" id="preReadFill" style="width:100%; background:var(--terra);"></div></div>
        </div>

        <div id="pieceTranscriptWrap" style="margin:10px 0 14px;"></div>
        <div id="pieceQuestionsWrap"></div>

        <details class="quiz" style="margin-top:14px;">
          <summary style="font-size:14.2px;">📚 一键展开本卷全部 8 篇完整听力原文讲义（${escHtml(cur.year)} · Q1–Q25 全卷中英双语总览）</summary>
          <div class="ans" style="background:#FAF7F0; padding:14px 16px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
              <span style="font-size:13.2px; color:var(--ink-soft);">📖 适合整卷模考后通篇复盘查词，点任意篇右侧按钮可直接跳播对应考场录音区间：</span>
              <button class="btn sm zh-toggle-btn" onclick="toggleScriptZh()">${hideScriptZh ? "👁️ 显示中文译文" : "🙈 隐藏中文（纯英盲跟读）"}</button>
            </div>
            ${cur.pieces
              .map(
                (p, pIdx) => `
                  <div style="margin-bottom:16px; padding-bottom:14px; border-bottom:1px solid var(--line);">
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                      <div>
                        <strong style="color:var(--klein); font-size:15.5px;">${escHtml(p.fullLabel)}</strong>
                        <span class="pill ochre" style="margin-left:6px;">${escHtml(p.genreTip)}</span>
                      </div>
                      <button class="btn sm primary" onclick="jumpPlayPieceFromAll(${pIdx})">▶ 跳播本篇原音 (${fmtSec(p.start)}–${fmtSec(p.end)})</button>
                    </div>
                    <div class="script-list ${hideScriptZh ? "hide-zh" : ""}">
                      ${formatTranscriptParas(p.transcript || [])}
                    </div>
                  </div>
                `
              )
              .join("")}
          </div>
        </details>
      </div>

      <div class="card" style="margin-bottom:18px;">
        <div class="sec-title ochre">
          <span>📖 模块二 · 本卷仔细阅读「抓关键结构」秒定位实战</span>
          <span class="pill ochre">${escHtml(cur.readingStructureType)}</span>
        </div>
        <div class="reading-passage en-crisp" style="margin-bottom:12px; white-space:pre-line;">${escHtml(cur.readingExcerpt)}</div>
        <div class="practice-box" style="background:#FFFFFF;">
          <div class="en-crisp" style="font-weight:700; margin-bottom:8px;">${escHtml(cur.readingQ)}</div>
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:8px;">
            ${cur.readingOpts
              .map((opt, oIdx) => `<button class="btn" style="justify-content:flex-start; text-align:left;" id="setR_${oIdx}" onclick="gradeSetReading(${oIdx})">${escHtml(opt)}</button>`)
              .join("")}
          </div>
          <div id="setR_fb" style="display:none; margin-top:10px; padding:10px 14px; background:#FFFDF6; border-left:4px solid var(--ochre); border-radius:8px; font-size:13.8px;"></div>
        </div>
      </div>

      <div class="grid-equal">
        <div class="card">
          <div class="sec-title forest">
            <span>✍️ 模块三 · 本卷真题 25 分钟限时写作舱</span>
            <button class="btn sm forest" id="essayTimerBtn" onclick="toggleEssayTimer()">⏱️ 开启 25:00 倒计时</button>
          </div>
          <div style="font-size:13.3px; background:#F3F7F5; padding:9px 12px; border-radius:8px; border:1px solid #C5E0D6; margin-bottom:8px;">
            <strong>${escHtml(cur.writingType)}</strong><br>
            <span class="en-crisp" style="font-size:14.2px;">${escHtml(cur.writingPrompt)}</span>
          </div>
          <details class="quiz" style="margin-bottom:8px;">
            <summary>💡 写前卡壳？展开「3 段式高分搭架提示」</summary>
            <div class="ans" style="white-space:pre-line; font-size:13.4px; color:var(--ink-soft);">${escHtml(cur.writingSkeleton)}</div>
          </details>
          <textarea class="try-input tall" style="min-height:145px;" placeholder="在此限时盲写（实时统计词数并预警口水词）..." oninput="onEssayInput('${cur.id}', this.value)">${escHtml(savedEssay)}</textarea>
          <div style="display:flex; justify-content:space-between; font-size:12.5px; color:var(--ink-faint); margin-top:4px;">
            <span id="essayWordCount">当前词数：0 words</span>
            <span>自动保存于本地</span>
          </div>
          <div id="essayClicheWarn" style="margin-top:6px;"></div>
          <details class="quiz" style="margin-top:8px;">
            <summary>✨ 展开本卷 14.5 分高分示范全文与原声朗读</summary>
            <div class="ans">
              <div class="en-crisp" style="white-space:pre-line; font-size:15.2px;">${escHtml(cur.modelEssayFull)}</div>
              <button class="btn sm primary" style="margin-top:8px;" onclick="speakText('${safeJsStr(cur.modelEssayFull)}')">🔊 朗读全文范文</button>
            </div>
          </details>
        </div>

        <div class="card">
          <div class="sec-title terra">
            <span>🏮 模块四 · 本卷真题段落汉译英实战</span>
            <span class="pill terra">${escHtml(cur.transTitle)}</span>
          </div>
          <div style="font-size:14.2px; background:#FDF8EC; padding:10px 13px; border-radius:8px; border:1px solid #EBD6A7; margin-bottom:8px; line-height:1.7;">
            ${escHtml(cur.transCn)}
          </div>
          <textarea class="try-input tall" style="min-height:145px;" placeholder="在此盲打你的英文译文（先定主干时态，次要动作转分词）..." oninput="onSetTransInput('${cur.id}', this.value)">${escHtml(savedTrans)}</textarea>
          <div style="font-size:12.5px; color:var(--ink-faint); margin-top:4px;">✓ 输入自动保存在本地浏览器</div>
          <details class="quiz" style="margin-top:10px;">
            <summary>✨ 展开 14+ 分标准参考译文与朗读</summary>
            <div class="ans">
              <p class="en-crisp" style="font-size:15.2px;">“${escHtml(cur.transRef)}”</p>
              <button class="btn sm primary" style="margin-top:6px;" onclick="speakText('${safeJsStr(cur.transRef)}')">🔊 自然人声朗读译文</button>
            </div>
          </details>
        </div>
      </div>
    `;

    bindExamAudioTimeguard();
    renderListeningPieceStage(false);
    onEssayInput(cur.id, savedEssay);
  }

  // ==================== 4. ROOM 02: HIGH-SCORE WRITING COACH (8 PROMPTS) ====================
  function renderWritingCoach() {
    if (!WCOACH) return;
    const archGrid = document.getElementById("wcArchetypeGrid");
    if (archGrid) {
      archGrid.innerHTML = WCOACH.archetypes
        .map((a) => {
          const fullText = `${a.para1} ${a.para2} ${a.para3}`;
          return `
            <div class="card-linen" style="background:#FFFFFF;">
              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:6px;">
                <span class="pill ${a.color}">${escHtml(a.badge)}</span>
                <button class="btn sm primary" onclick="speakText('${safeJsStr(fullText)}')">🔊 整篇朗读</button>
              </div>
              <div style="font-size:12.8px; color:var(--ink-faint); margin-bottom:8px;"><strong>适用范围：</strong>${escHtml(a.fitTopics)}</div>
              <div class="en-crisp" style="font-size:15.2px; background:#FAF7F0; padding:10px 12px; border-radius:8px; border:1px solid var(--line-soft);">
                <p style="margin:0 0 8px;"><strong>[首段]</strong> ${escHtml(a.para1)}</p>
                <p style="margin:0 0 8px;"><strong>[中段]</strong> ${escHtml(a.para2)}</p>
                <p style="margin:0;"><strong>[尾段]</strong> ${escHtml(a.para3)}</p>
              </div>
              <div style="font-size:13px; color:var(--forest); margin-top:8px;">${escHtml(a.secretTip)}</div>
            </div>
          `;
        })
        .join("");
    }

    const mkGrid = document.getElementById("wcMakeoverGrid");
    if (mkGrid) {
      mkGrid.innerHTML = WCOACH.sentenceMakeovers
        .map(
          (m) => `
          <div class="practice-box" style="background:#FFFFFF; margin-bottom:0;">
            <strong style="color:var(--klein); font-size:14.5px;">${escHtml(m.topic)}</strong>
            <div class="en-crisp" style="font-size:14.6px; color:var(--terra); margin:6px 0; background:#FDF5F3; padding:7px 10px; border-radius:6px;">${escHtml(m.weak)}</div>
            <div style="font-size:12.6px; color:var(--ink-faint); margin-bottom:6px;">💡 升档线索：${escHtml(m.hint)}</div>
            <textarea class="try-input" style="min-height:58px;" data-key="wc_${m.id}" placeholder="先自己试着改写这句..."></textarea>
            <details class="quiz" style="margin-top:6px;">
              <summary>✨ 翻开 14.5 分高阶换血示范</summary>
              <div class="ans">
                <div class="en-crisp" style="font-size:15.2px; color:var(--forest);">${escHtml(m.strong)}</div>
                <button class="btn sm" style="margin-top:6px;" onclick="speakText('${safeJsStr(m.strong.replace(/^✅\s*/, ""))}')">🔊 跟读高分句</button>
              </div>
            </details>
          </div>
        `
        )
        .join("");
    }

    renderWcSandbox();
  }

  window.selectWcPrompt = function (idx) {
    wcIdx = idx;
    if (wcTimer) {
      clearInterval(wcTimer);
      wcTimer = null;
    }
    renderWcSandbox();
  };

  window.toggleWcTimer = function () {
    const btn = document.getElementById("wcTimerBtn");
    if (wcTimer) {
      clearInterval(wcTimer);
      wcTimer = null;
      if (btn) btn.textContent = "▶️ 继续 (" + fmtSec(wcSecLeft) + ")";
      return;
    }
    wcSecLeft = 1500;
    if (btn) btn.textContent = "⏸ 剩余 " + fmtSec(wcSecLeft);
    wcTimer = setInterval(() => {
      wcSecLeft--;
      if (wcSecLeft <= 0) {
        clearInterval(wcTimer);
        wcTimer = null;
        if (btn) btn.textContent = "⏰ 25:00 到点交卷！";
      } else if (btn) {
        btn.textContent = "⏸ 剩余 " + fmtSec(wcSecLeft);
      }
    }, 1000);
  };

  window.gradeWcEssay = function () {
    const p = WCOACH.prompts[wcIdx];
    const inp = document.getElementById("wcDraftBox");
    const out = document.getElementById("wcRadarOut");
    if (!p || !inp || !out) return;
    const txt = inp.value.trim();
    localStorage.setItem(STORE_PREFIX + "wc_draft_" + p.id, inp.value);

    const words = (txt.match(/\b[a-zA-Z'-]+\b/g) || []).length;
    const paras = txt.split(/\n\s*\n/).filter((x) => x.trim().length > 10).length;
    const hasConnector = /\b(first and foremost|furthermore|moreover|that being said|on the flip side|conversely|by contrast|ultimately|therefore|hence|in conclusion)\b/i.test(txt);
    const hasAdvSyntax = /\b(only by|only in this way|witnessed|not only|whether|contributing to|having|faced with|just because)\b/i.test(txt);
    const chunkHits = p.targetChunks.filter((c) => txt.toLowerCase().includes(c.toLowerCase()));
    const badHits = [];
    if (/\bfrom my opinion\b/i.test(txt)) badHits.push("误写 From my opinion（应为 From my perspective 或 In my opinion）");
    if (/\bin a conclusion\b/i.test(txt)) badHits.push("误写 In a conclusion（conclusion 前零冠词！）");
    if (/\bliteratures\b/i.test(txt)) badHits.push("literature 不可数，请删掉末尾 s");
    if (/\bknowledges\b|\badvices\b/i.test(txt)) badHits.push("knowledge / advice 不可数，请删掉末尾 s");
    if (/\bmore and more\b/i.test(txt)) badHits.push("口水词 more and more 可升级为 an increasing number of");

    const checks = [
      { ok: words >= 120 && words <= 190, msg: `词数达标检测：当前 ${words} 词（目标 125–180 词）` },
      { ok: paras >= 3, msg: `三段论结构清晰度：当前分 ${paras} 段（推荐标准 3 段式）` },
      { ok: hasConnector, msg: "高阶逻辑路标词（That being said / Conversely / Ultimately 等）" },
      { ok: hasAdvSyntax, msg: "高分亮眼句法（无灵主语 witnessed / 分词前置 / Only 倒装等）" },
      { ok: chunkHits.length >= 3, msg: `命中本题高分语块 ${chunkHits.length}/${p.targetChunks.length} 个` },
      { ok: badHits.length === 0, msg: badHits.length === 0 ? "零中式英语硬伤！" : "发现细节雷区：" + badHits.join("；") }
    ];

    if (words >= 80) {
      const doneMap = getJSON("wc_done_map", {});
      doneMap[p.id] = true;
      setJSON("wc_done_map", doneMap);
      const pill = document.getElementById("wcMasteryPill");
      if (pill) pill.textContent = `已完成写作自检 ${Object.keys(doneMap).length} / ${WCOACH.prompts.length} 篇`;
      updateHeroMastery();
    }

    out.style.display = "block";
    out.innerHTML = `
      <div style="font-weight:700; margin-bottom:6px; color:var(--klein);">📊 6 维四级阅卷雷达诊断结果：</div>
      <div>${checks.map((c) => `<span class="check-chip ${c.ok ? "pass" : "warn"}">${c.ok ? "✅" : "⚠️"} ${escHtml(c.msg)}</span>`).join("")}</div>
    `;
  };

  function renderWcSandbox() {
    const tabs = document.getElementById("wcPromptTabs");
    const stage = document.getElementById("wcSandboxStage");
    if (!tabs || !stage || !WCOACH) return;

    const doneMap = getJSON("wc_done_map", {});
    const pill = document.getElementById("wcMasteryPill");
    if (pill) pill.textContent = `已完成写作自检 ${Object.keys(doneMap).length} / ${WCOACH.prompts.length} 篇`;

    tabs.innerHTML = WCOACH.prompts
      .map((p, i) => `<button class="btn sm ${i === wcIdx ? "primary" : ""}" onclick="selectWcPrompt(${i})">${doneMap[p.id] ? "✅ " : ""}${escHtml(p.title.split("（")[0])}</button>`)
      .join("");

    const cur = WCOACH.prompts[wcIdx];
    const saved = localStorage.getItem(STORE_PREFIX + "wc_draft_" + cur.id) || "";
    stage.innerHTML = `
      <div class="practice-box" style="background:#FFFFFF;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          <div>
            <span class="pill terra">${escHtml(cur.tag)}</span>
            <strong style="font-size:16px; margin-left:6px;">${escHtml(cur.title)}</strong>
          </div>
          <button class="btn sm forest" id="wcTimerBtn" onclick="toggleWcTimer()">⏱️ 开启 25:00 限时秒表</button>
        </div>
        <div class="en-crisp" style="font-size:14.6px; background:#FAF7F0; padding:10px 13px; border-radius:8px; border:1px solid var(--line); margin-bottom:10px;">
          ${escHtml(cur.directions)}
        </div>
        <div style="font-size:13.3px; color:var(--ink-soft); white-space:pre-line; background:#F4F8F6; padding:9px 12px; border-radius:8px; margin-bottom:10px;">${escHtml(cur.coachGuide)}</div>
        <div style="font-size:12.5px; color:var(--ink-faint); margin-bottom:6px;">
          🎯 推荐嵌入语块：${cur.targetChunks.map((c) => `<code>${escHtml(c)}</code>`).join(" ")}
        </div>
        <textarea class="try-input tall" id="wcDraftBox" style="min-height:175px;" placeholder="在此脱稿盲写（分段空一行更清晰，自动保存在本地）..." oninput="localStorage.setItem('${STORE_PREFIX}wc_draft_${cur.id}', this.value)">${escHtml(saved)}</textarea>
        <div style="margin-top:8px; display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn primary" onclick="gradeWcEssay()">🔍 启动 6 维阅卷雷达自检</button>
        </div>
        <div id="wcRadarOut" style="display:none; margin-top:10px; padding:12px 14px; background:#FCF9F2; border-radius:8px; border:1px solid var(--line);"></div>
        <details class="quiz" style="margin-top:10px;">
          <summary>✨ 展开本题 14.5 分高分示范作文（点 🔊 整篇跟读）</summary>
          <div class="ans">
            <div class="en-crisp" style="white-space:pre-line; font-size:15.5px;">${escHtml(cur.sample145)}</div>
            <button class="btn sm primary" style="margin-top:8px;" onclick="speakText('${safeJsStr(cur.sample145)}')">🔊 朗读满分范文</button>
          </div>
        </details>
      </div>
    `;
  }

  // ==================== 5. ROOM 03: TRANSLATION HUB (12 PASSAGES) ====================
  function renderTransHub() {
    if (!TRANS) return;
    const rescueTb = document.getElementById("transRescueTbody");
    if (rescueTb) {
      rescueTb.innerHTML = TRANS.paraphraseRescue
        .map(
          (r) => `
          <tr>
            <td><strong>${escHtml(r.cn)}</strong></td>
            <td><code>${escHtml(r.hard)}</code></td>
            <td>
              <strong class="en-crisp" style="font-size:15px; color:var(--forest);">${escHtml(r.easy)}</strong>
              <button class="btn sm" onclick="speakText('${safeJsStr(r.easy.split("/")[0])}')">🔊</button>
            </td>
            <td><span class="pill ochre">${escHtml(r.source)}</span></td>
          </tr>
        `
        )
        .join("");
    }

    const formGrid = document.getElementById("transFormulaGrid");
    if (formGrid) {
      formGrid.innerHTML = TRANS.sentenceUpgrades
        .map(
          (f) => `
          <div class="card-linen" style="background:#FFFFFF;">
            <strong style="color:var(--klein); font-size:14.6px;">${escHtml(f.formula)}</strong>
            <div class="en-crisp" style="font-size:14.3px; color:var(--terra); margin:6px 0;">${escHtml(f.bad)}</div>
            <div class="en-crisp" style="font-size:14.8px; color:var(--forest); margin-bottom:6px;">${escHtml(f.good)}</div>
            <div style="font-size:12.8px; color:var(--ink-soft);">${escHtml(f.why)}</div>
          </div>
        `
        )
        .join("");
    }

    const hotGrid = document.getElementById("hotPredictGrid");
    if (hotGrid) {
      hotGrid.innerHTML = TRANS.hotPredict2026
        .map(
          (h) => `
          <div class="card-linen" style="background:#FFFFFF;">
            <span class="pill ${h.color}" style="margin-bottom:8px;">${escHtml(h.theme)}</span>
            <ul style="margin-left:16px; font-size:13.6px;">
              ${h.chunks
                .map((c) => {
                  const enOnly = c.split("（")[0];
                  return `<li style="margin:6px 0;"><span class="en-crisp" style="font-size:14.2px;">${escHtml(c)}</span> <button class="btn sm" onclick="speakText('${safeJsStr(enOnly)}')">🔊</button></li>`;
                })
                .join("")}
            </ul>
          </div>
        `
        )
        .join("");
    }

    renderTransPassagesList();
  }

  window.filterTransPassages = function (cat, btn) {
    activeTransCat = cat;
    document.querySelectorAll("[data-tr-cat]").forEach((b) => b.classList.toggle("primary", b === btn));
    renderTransPassagesList();
  };

  window.gradeTransPassage = function (pid) {
    const p = TRANS.passages.find((x) => x.id === pid);
    const inp = document.getElementById("tr_in_" + pid);
    const out = document.getElementById("tr_fb_" + pid);
    if (!p || !inp || !out) return;
    const val = inp.value.trim();
    localStorage.setItem(STORE_PREFIX + "tr_draft_" + pid, inp.value);

    const results = p.checks.map((ck) => ({
      label: ck.label,
      ok: new RegExp(ck.regex, "i").test(val)
    }));
    const hitCnt = results.filter((r) => r.ok).length;
    if (hitCnt >= 3 || val.length > 80) {
      const doneMap = getJSON("tr_done_map", {});
      doneMap[pid] = true;
      setJSON("tr_done_map", doneMap);
      const pill = document.getElementById("transMasteryPill");
      if (pill) pill.textContent = `已精练自检 ${Object.keys(doneMap).length} / ${TRANS.passages.length} 篇`;
      updateHeroMastery();
    }
    out.style.display = "block";
    out.innerHTML = `
      <div style="font-weight:700; margin-bottom:5px;">🎯 采分点扫描命中 ${hitCnt}/${results.length} 项：</div>
      <div>${results.map((r) => `<span class="check-chip ${r.ok ? "pass" : "warn"}">${r.ok ? "✅" : "🔍"} ${escHtml(r.label)}</span>`).join("")}</div>
    `;
  };

  function renderTransPassagesList() {
    const wrap = document.getElementById("transPassagesStage");
    if (!wrap || !TRANS) return;
    const doneMap = getJSON("tr_done_map", {});
    const pill = document.getElementById("transMasteryPill");
    if (pill) pill.textContent = `已精练自检 ${Object.keys(doneMap).length} / ${TRANS.passages.length} 篇`;

    const list = activeTransCat === "all" ? TRANS.passages : TRANS.passages.filter((p) => p.cat === activeTransCat);
    wrap.innerHTML = list
      .map((p) => {
        const saved = localStorage.getItem(STORE_PREFIX + "tr_draft_" + p.id) || "";
        return `
          <div class="practice-box" style="background:#FFFFFF; margin-bottom:14px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:6px;">
              <div>
                <span class="pill klein">${escHtml(p.catLabel)}</span>
                <strong style="font-size:16px; margin-left:6px;">${doneMap[p.id] ? "✅ " : ""}${escHtml(p.title)}</strong>
              </div>
              <span class="pill ochre">${escHtml(p.examSource)}</span>
            </div>
            <div style="font-size:14.4px; background:#FDF8EC; padding:10px 13px; border-radius:8px; border:1px solid #EBD6A7; margin-bottom:8px; line-height:1.72;">
              ${escHtml(p.cn)}
            </div>
            <div style="font-size:12.8px; color:var(--ink-soft); margin-bottom:8px;">💡 <strong>断句锦囊：</strong>${escHtml(p.splitTip)}</div>
            <textarea class="try-input tall" id="tr_in_${p.id}" style="min-height:110px;" placeholder="在此盲打英文译文（自动保存在本地）..." oninput="localStorage.setItem('${STORE_PREFIX}tr_draft_${p.id}', this.value)">${escHtml(saved)}</textarea>
            <div style="margin-top:8px;">
              <button class="btn sm forest" onclick="gradeTransPassage('${p.id}')">🔍 扫描 5 大阅卷采分点</button>
            </div>
            <div id="tr_fb_${p.id}" style="display:none; margin-top:8px;"></div>
            <details class="quiz" style="margin-top:8px;">
              <summary>✨ 展开「稳妥大白话满分版」与「外刊高阶 14.5+ 版」双参考译文</summary>
              <div class="ans">
                <div style="margin-bottom:10px;">
                  <span class="pill forest">版本 A · 稳妥零失误满分版</span>
                  <button class="btn sm" style="margin-left:6px;" onclick="speakText('${safeJsStr(p.stdSample)}')">🔊 朗读</button>
                  <p class="en-crisp" style="font-size:15px; margin-top:5px;">${escHtml(p.stdSample)}</p>
                </div>
                <div style="padding-top:8px; border-top:1px dashed var(--line);">
                  <span class="pill klein">版本 B · 外刊语块高阶惊艳版 (14.5+)</span>
                  <button class="btn sm" style="margin-left:6px;" onclick="speakText('${safeJsStr(p.gardenSample)}')">🔊 朗读</button>
                  <p class="en-crisp" style="font-size:15px; margin-top:5px; color:var(--klein);">${escHtml(p.gardenSample)}</p>
                </div>
              </div>
            </details>
          </div>
        `;
      })
      .join("");
  }

  // ==================== 6. ROOM 04 (02): 9 CULTURE ESSAYS ====================
  function renderCultureSoil() {
    const grid = document.getElementById("cultureEssaysGrid");
    if (!grid || !DATA.cultureEssays) return;
    grid.innerHTML = DATA.cultureEssays
      .map(
        (c) => `
        <div class="card" style="display:flex; flex-direction:column; justify-content:space-between;">
          <div>
            <span class="pill ${c.color}">${escHtml(c.tag)}</span>
            <h3 style="margin-top:10px; line-height:1.45;">${escHtml(c.title)}</h3>
            <p style="font-size:14px; color:var(--ink-soft); line-height:1.68;">${escHtml(c.body1)}</p>
            <p style="font-size:14px; color:var(--ink-soft); line-height:1.68;">${escHtml(c.body2)}</p>
          </div>
          <div style="margin-top:12px; padding-top:10px; border-top:1px dashed var(--line);">
            <div class="en-crisp" style="font-size:14.2px; color:var(--klein); margin-bottom:6px;">“${escHtml(c.quote)}”</div>
            <button class="btn sm primary" onclick="speakText('${safeJsStr(c.quote)}')">🔊 朗读思辨金句</button>
          </div>
        </div>
      `
      )
      .join("");
  }

  // ==================== 7. ROOM 05 (03): 8 LISTENING DICTATION DRILLS ====================
  window.onDrillAudioError = function (aud, remoteUrl) {
    if (remoteUrl && !aud.dataset.triedRemote) {
      aud.dataset.triedRemote = "1";
      aud.src = remoteUrl;
      aud.load();
    }
  };

  window.checkListeningDrill = function (dIdx) {
    const d = DATA.listeningDrills[dIdx];
    if (!d) return;
    let right = 0;
    d.answers.forEach((ans, i) => {
      const inp = document.getElementById(`ld_${dIdx}_${i}`);
      if (!inp) return;
      const clean = inp.value.trim().toLowerCase();
      const ok = clean === ans.toLowerCase();
      inp.style.borderColor = ok ? "var(--forest)" : "var(--terra)";
      inp.style.background = ok ? "#EAF5F0" : "#FDF2EF";
      if (ok) right++;
    });
    const fb = document.getElementById(`ld_fb_${dIdx}`);
    if (fb) {
      fb.style.display = "block";
      fb.innerHTML = `<strong>批改结果：命中 ${right} / ${d.answers.length} 空</strong> ｜ 标准答案：${d.answers.map((a, i) => `<code>(${i + 1}) ${escHtml(a)}</code>`).join(" ")}<br><span style="color:var(--ink-soft);">${escHtml(d.phoneticNote)}</span>`;
    }
  };

  function renderListeningStudio() {
    const wrap = document.getElementById("listeningContainer");
    if (!wrap || !DATA.listeningDrills) return;
    wrap.innerHTML = DATA.listeningDrills
      .map((d, dIdx) => {
        let slotCounter = 0;
        const htmlTpl = escHtml(d.template).replace(/______\(\d+\)______/g, () => {
          const cur = slotCounter++;
          return `<input type="text" class="cloze-in" id="ld_${dIdx}_${cur}" placeholder="(${cur + 1})" autocomplete="off" />`;
        });
        return `
          <div class="card" style="margin-bottom:16px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
              <div>
                <span class="pill ${d.isOfficialExam ? "terra" : "klein"}">${escHtml(d.badge)}</span>
                <strong style="font-size:16px; margin-left:6px;">${escHtml(d.title)}</strong>
              </div>
              <button class="btn sm" onclick="speakText('${safeJsStr(d.audioText)}')">🗣️ 备用清晰慢读</button>
            </div>
            <audio controls preload="metadata" style="width:100%; height:38px; margin-bottom:10px;" src="${escHtml(d.audioLocal)}" onerror="onDrillAudioError(this, '${safeJsStr(d.audioRemote || "")}')"></audio>
            <div class="en-crisp" style="line-height:2.1; background:#FAF7F0; padding:12px 15px; border-radius:10px; border:1px solid var(--line);">
              ${htmlTpl}
            </div>
            <div style="margin-top:10px; display:flex; gap:8px;">
              <button class="btn sm forest" onclick="checkListeningDrill(${dIdx})">✓ 核对填词与连读解析</button>
            </div>
            <div id="ld_fb_${dIdx}" style="display:none; margin-top:10px; padding:10px 14px; background:#F4F8F6; border-left:4px solid var(--forest); border-radius:8px; font-size:13.6px;"></div>
          </div>
        `;
      })
      .join("");
  }

  // ==================== 8. ROOM 06 (04): SPEAKING & VLOG STUDIO ====================
  function renderSpeakingStudio() {
    const pGrid = document.getElementById("pronGrid");
    if (pGrid && DATA.pronunciationTargets) {
      pGrid.innerHTML = DATA.pronunciationTargets
        .map(
          (p) => `
          <div class="card-linen" style="background:#FFFFFF;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <strong class="en-crisp" style="font-size:15.5px; color:var(--klein);">${escHtml(p.word)}</strong>
              <button class="btn sm primary" onclick="speakText('${safeJsStr(p.sentence)}')">🔊 听例句</button>
            </div>
            <div style="font-family:var(--mono); font-size:12.8px; color:var(--terra); margin:3px 0;">${escHtml(p.ipa)}</div>
            <div style="font-size:13.2px; color:var(--ink-soft); margin-bottom:5px;">${escHtml(p.trap)}</div>
            <div class="en-crisp" style="font-size:14.2px; background:#FAF7F0; padding:6px 9px; border-radius:6px;">“${escHtml(p.sentence)}”</div>
          </div>
        `
        )
        .join("");
    }

    const sGrid = document.getElementById("shadowingGrid");
    if (sGrid && DATA.shadowingCards) {
      sGrid.innerHTML = DATA.shadowingCards
        .map(
          (s) => `
          <div class="card-linen" style="background:#FFFFFF;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
              <span class="pill ${s.color}">${escHtml(s.badge)}</span>
              <button class="btn sm primary" onclick="speakText('${safeJsStr(s.clean)}')">🔊 原声示范跟读</button>
            </div>
            <div class="en-crisp" style="font-size:15.5px;">“${escHtml(s.prosody)}”</div>
          </div>
        `
        )
        .join("");
    }

    renderVlogTopicStage();
  }

  window.selectVlogTopic = function (idx) {
    activeVlogIdx = idx;
    renderVlogTopicStage();
    highlightUsedChunks((document.getElementById("spokenBox") || {}).value || "");
  };

  function renderVlogTopicStage() {
    const tabs = document.getElementById("vlogTopicTabs");
    const stage = document.getElementById("vlogScaffoldWrap");
    if (!tabs || !stage || !DATA.vlogTopics) return;
    tabs.innerHTML = DATA.vlogTopics
      .map((t, i) => `<button class="btn sm ${i === activeVlogIdx ? "primary" : ""}" onclick="selectVlogTopic(${i})">话题 0${i + 1}</button>`)
      .join("");
    const cur = DATA.vlogTopics[activeVlogIdx];
    stage.innerHTML = `
      <p class="en-crisp" style="font-weight:700; color:var(--klein); margin-bottom:6px;">🎤 ${escHtml(cur.title)}</p>
      <div class="grow-ex" style="font-size:13.8px; line-height:1.7;">
        <strong>3 步脱稿口语脚手架（顺着逻辑自然张嘴）：</strong><br>
        1. ${escHtml(cur.step1)}<br>
        2. ${escHtml(cur.step2)}<br>
        3. ${escHtml(cur.step3)}
      </div>
    `;
  }

  function highlightUsedChunks(val) {
    const wrap = document.getElementById("chunkHits");
    if (!wrap || !DATA.vlogTopics) return;
    const cur = DATA.vlogTopics[activeVlogIdx];
    const lower = (val || "").toLowerCase();
    wrap.innerHTML = cur.chunks
      .map((c) => {
        const hit = lower.includes(c.toLowerCase());
        return `<span class="check-chip ${hit ? "pass" : "warn"}">${hit ? "✅ 已用上" : "🎯 待挑战"}: ${escHtml(c)}</span>`;
      })
      .join("");
  }

  window.toggleMic = function () {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const st = document.getElementById("micStatus");
    const btn = document.getElementById("micBtn");
    const box = document.getElementById("spokenBox");
    if (!SR) {
      if (st) st.textContent = "⚠️ 当前浏览器暂不支持 Web Speech 麦克风，请使用 Chrome/Edge 或直接打字练习。";
      return;
    }
    if (isMicOn && micRec) {
      micRec.stop();
      isMicOn = false;
      if (btn) btn.textContent = "🎙️ 点击麦克风实时语音转英文";
      return;
    }
    micRec = new SR();
    micRec.lang = "en-US";
    micRec.continuous = true;
    micRec.interimResults = false;
    micRec.onresult = (e) => {
      const transcript = Array.from(e.results).map((r) => r[0].transcript).join(" ");
      if (box) {
        box.value = (box.value ? box.value + " " : "") + transcript;
        box.dispatchEvent(new Event("input"));
      }
    };
    micRec.onend = () => {
      isMicOn = false;
      if (btn) btn.textContent = "🎙️ 点击麦克风实时语音转英文";
    };
    micRec.start();
    isMicOn = true;
    if (btn) btn.textContent = "⏹ 正在聆听你的英文口播（点此结束）";
    if (st) st.textContent = "🎙️ 麦克风已开启！请直接用英文说出你的 3 句观点...";
  };

  // ==================== 9. ROOM 07 (05): READING SCALPEL LAB ====================
  window.selectLensPassage = function (idx) {
    activeLensIdx = idx;
    renderLensPassage();
  };

  window.toggleLens = function (cls, btn) {
    lensState[cls] = !lensState[cls];
    btn.classList.toggle("primary", lensState[cls]);
    document.querySelectorAll("#lensPassageStage ." + cls).forEach((el) => {
      el.classList.toggle("on", lensState[cls]);
    });
  };

  function renderLensPassage() {
    const tabs = document.getElementById("lensPassageTabs");
    const stage = document.getElementById("lensPassageStage");
    if (!tabs || !stage || !DATA.lensPassages) return;
    tabs.innerHTML = DATA.lensPassages
      .map((p, i) => `<button class="btn sm ${i === activeLensIdx ? "primary" : ""}" onclick="selectLensPassage(${i})">${escHtml(p.title.split("（")[0])}</button>`)
      .join("");
    const cur = DATA.lensPassages[activeLensIdx];
    stage.innerHTML = `
      <div style="font-size:13.4px; color:var(--ink-faint); margin-bottom:6px;"><strong>${escHtml(cur.title)}</strong></div>
      <div class="reading-passage en-crisp">${cur.html}</div>
      <div style="margin-top:10px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <span style="font-size:13.4px; color:var(--forest);">${escHtml(cur.takeaway)}</span>
        <button class="btn sm primary" onclick="speakText('${safeJsStr(cur.tts)}')">🔊 朗读精读段落</button>
      </div>
    `;
    Object.keys(lensState).forEach((cls) => {
      document.querySelectorAll("#lensPassageStage ." + cls).forEach((el) => {
        el.classList.toggle("on", lensState[cls]);
      });
    });
  }

  window.gradeSyntaxQuiz = function (qIdx, oIdx) {
    const item = DATA.syntaxQuizzes[qIdx];
    if (!item) return;
    item.opts.forEach((_, i) => {
      const b = document.getElementById(`sq_${qIdx}_${i}`);
      if (!b) return;
      b.classList.remove("forest", "terra");
      if (i === item.ans) b.classList.add("forest");
      else if (i === oIdx) b.classList.add("terra");
    });
    const exp = document.getElementById(`sq_exp_${qIdx}`);
    if (exp) {
      exp.style.display = "block";
      exp.innerHTML = (oIdx === item.ans ? "✅ <strong>命中语法铁律！</strong> " : "❌ <strong>易错警示：</strong> ") + escHtml(item.exp);
    }
  };

  function renderReadingLab() {
    renderLensPassage();
    const wrap = document.getElementById("whomQuizWrap");
    if (wrap && DATA.syntaxQuizzes) {
      wrap.innerHTML = DATA.syntaxQuizzes
        .map(
          (q, qIdx) => `
          <div class="practice-box" style="background:#FFFFFF; margin-bottom:10px;">
            <div class="en-crisp" style="font-size:14.8px; margin-bottom:8px;">${escHtml(q.q)}</div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              ${q.opts.map((o, oIdx) => `<button class="btn sm" id="sq_${qIdx}_${oIdx}" onclick="gradeSyntaxQuiz(${qIdx}, ${oIdx})">${escHtml(o)}</button>`).join("")}
            </div>
            <div id="sq_exp_${qIdx}" style="display:none; margin-top:8px; font-size:13.2px; color:var(--ink-soft); background:#FAF7F0; padding:8px 10px; border-radius:6px;"></div>
          </div>
        `
        )
        .join("");
    }
  }

  // ==================== 10. ROOM 08 (06): CHINGLISH DNA, REGISTER & COFFEE CHAT ====================
  function renderCommAndChinglish() {
    const dnaWrap = document.getElementById("errorDnaWrap");
    if (dnaWrap && DATA.commonChinglish) {
      dnaWrap.innerHTML = DATA.commonChinglish
        .map(
          (e) => `
          <div class="card-linen" style="background:#FFFFFF;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
              <strong style="color:var(--klein); font-size:14.6px;">${escHtml(e.gene)}</strong>
              <span class="pill terra">${escHtml(e.freq)}</span>
            </div>
            <div class="en-crisp" style="font-size:14px; color:var(--terra); margin-bottom:5px;">❌ ${escHtml(e.wrong)}</div>
            <div class="en-crisp" style="font-size:14.4px; color:var(--forest); margin-bottom:5px;">✅ ${escHtml(e.right)}</div>
            <div style="font-size:12.8px; color:var(--ink-soft);">💡 ${escHtml(e.rule)}</div>
          </div>
        `
        )
        .join("");
    }

    const regTb = document.getElementById("registerTbody");
    if (regTb && DATA.registerSwitch) {
      regTb.innerHTML = DATA.registerSwitch
        .map(
          (r) => `
          <tr>
            <td><strong>${escHtml(r.intent)}</strong></td>
            <td><span class="en-crisp" style="font-size:14.6px; color:var(--klein);">${escHtml(r.cetFormal)}</span> <button class="btn sm" onclick="speakText('${safeJsStr(r.cetFormal)}')">🔊</button></td>
            <td><span class="en-crisp" style="font-size:14.6px; color:var(--forest);">${escHtml(r.realChat)}</span> <button class="btn sm" onclick="speakText('${safeJsStr(r.realChat)}')">🔊</button></td>
            <td style="font-size:13px; color:var(--ink-soft);">${escHtml(r.cultureTip)}</td>
          </tr>
        `
        )
        .join("");
    }

    const CD = DATA.cohesiveData;
    if (!CD) return;
    const pairTb = document.getElementById("cohesivePairTbody");
    if (pairTb) {
      pairTb.innerHTML = CD.antiRobotPairs
        .map(
          (p) => `
          <tr>
            <td class="en-crisp" style="font-size:14.5px; color:var(--terra);">${escHtml(p.stiff)}</td>
            <td><strong class="en-crisp" style="font-size:14.8px; color:var(--forest);">${escHtml(p.natural)}</strong> <button class="btn sm" onclick="speakText('${safeJsStr(p.natural.split("/")[0])}')">🔊</button></td>
            <td style="font-size:13.2px; color:var(--ink-soft);">${escHtml(p.why)}</td>
          </tr>
        `
        )
        .join("");
    }

    const earWrap = document.getElementById("cohesiveEarMap");
    if (earWrap) {
      earWrap.innerHTML = `<div class="grid-equal" style="margin-bottom:0;">` + CD.earMapSteps
        .map(
          (st) => `
          <div class="card">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
              <strong style="color:var(--klein); font-size:15.5px;">${escHtml(st.step)}</strong>
              <span class="pill ${st.color}">${escHtml(st.badge)}</span>
            </div>
            <p style="font-size:13.2px; color:var(--ink-soft); margin-bottom:8px;">${escHtml(st.desc)}</p>
            ${st.items
              .map(
                (it) => `
                <div class="card-linen" style="padding:10px 12px; margin-bottom:8px;">
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                    <strong class="en-crisp" style="font-size:14.8px;">${escHtml(it.prosody)}</strong>
                    <button class="btn sm primary" onclick="speakText('${safeJsStr(it.chunk)}')">🔊</button>
                  </div>
                  <div style="font-size:12.6px; color:var(--ink-soft); margin-top:4px;">${escHtml(it.usage)}</div>
                </div>
              `
              )
              .join("")}
          </div>
        `
        )
        .join("") + `</div>`;
    }

    const needleWrap = document.getElementById("cohesiveNeedleWrap");
    if (needleWrap) {
      needleWrap.innerHTML = CD.needleDrills
        .map((nd, nIdx) => {
          activeNeedleSlots[nIdx] = 0;
          let slotIdx = 0;
          const tplHtml = escHtml(nd.template).replace(/______\(\d+\)______/g, () => {
            const cur = slotIdx++;
            return `<input type="text" class="cloze-in" style="width:72px;" id="nd_${nIdx}_${cur}" placeholder="(${cur + 1})" onclick="setNeedleSlot(${nIdx}, ${cur})" readonly />`;
          });
          return `
            <div class="practice-box" style="background:#FFFFFF; margin-bottom:14px;">
              <strong style="color:var(--klein); font-size:15px;">${escHtml(nd.scenario)}</strong>
              <div style="font-size:13.2px; color:var(--terra); background:#FDF6F2; padding:7px 10px; border-radius:6px; margin:6px 0;">${escHtml(nd.rawBroken)}</div>
              <div style="display:flex; gap:6px; flex-wrap:wrap; margin:8px 0;">
                ${nd.options
                  .map((op) => {
                    const letter = op.slice(0, 1);
                    return `<button class="btn sm" onclick="fillNeedleOpt(${nIdx}, '${letter}', ${nd.answers.length})">${escHtml(op)}</button>`;
                  })
                  .join("")}
              </div>
              <div class="en-crisp" style="line-height:2.0; background:#FAF7F0; padding:10px 13px; border-radius:8px;">${tplHtml}</div>
              <div style="margin-top:8px; display:flex; gap:8px; flex-wrap:wrap;">
                <button class="btn sm forest" onclick="gradeNeedle(${nIdx})">✓ 核对穿针效果</button>
                <button class="btn sm primary" onclick="speakText('${safeJsStr(nd.fullAudio)}')">🔊 听丝滑母语连读示范</button>
              </div>
              <div id="nd_fb_${nIdx}" style="display:none; margin-top:8px; font-size:13.5px;"></div>
            </div>
          `;
        })
        .join("");
    }
  }

  window.setNeedleSlot = function (nIdx, sIdx) {
    activeNeedleSlots[nIdx] = sIdx;
  };

  window.fillNeedleOpt = function (nIdx, letter, total) {
    const cur = activeNeedleSlots[nIdx] || 0;
    const inp = document.getElementById(`nd_${nIdx}_${cur}`);
    if (inp) inp.value = letter;
    activeNeedleSlots[nIdx] = (cur + 1) % total;
  };

  window.gradeNeedle = function (nIdx) {
    const nd = DATA.cohesiveData.needleDrills[nIdx];
    if (!nd) return;
    let right = 0;
    nd.answers.forEach((ans, i) => {
      const inp = document.getElementById(`nd_${nIdx}_${i}`);
      if (!inp) return;
      const ok = inp.value.trim().toUpperCase() === ans;
      inp.style.borderColor = ok ? "var(--forest)" : "var(--terra)";
      if (ok) right++;
    });
    const fb = document.getElementById(`nd_fb_${nIdx}`);
    if (fb) {
      fb.style.display = "block";
      fb.innerHTML = `<strong>命中 ${right}/${nd.answers.length} 空！</strong> 正确顺序：<code>${nd.answers.join(" → ")}</code>`;
    }
  };

  function checkCohesiveHits(val) {
    const wrap = document.getElementById("cohHitBadges");
    if (!wrap) return;
    const targets = ["off the top of my head", "two sides", "on top of that", "that being said", "on the flip side", "what i'm getting at", "take", "at the end of the day", "comes down to", "how do you see it"];
    const lower = (val || "").toLowerCase();
    wrap.innerHTML = targets
      .map((t) => {
        const hit = lower.includes(t);
        return `<span class="check-chip ${hit ? "pass" : "warn"}">${hit ? "✅" : "☕"} ${escHtml(t)}</span>`;
      })
      .join("");
  }

  window.toggleCohesiveMic = function () {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const st = document.getElementById("cohMicStat");
    const btn = document.getElementById("cohMicBtn");
    const box = document.getElementById("cohSpokenBox");
    if (!SR) {
      if (st) st.textContent = "⚠️ 当前浏览器暂不支持实时语音转文字，请使用 Chrome/Edge 或直接打字演练。";
      return;
    }
    if (isCohMicOn && cohMicRec) {
      cohMicRec.stop();
      isCohMicOn = false;
      if (btn) btn.textContent = "🎙️ 开启麦克风自由对谈";
      return;
    }
    cohMicRec = new SR();
    cohMicRec.lang = "en-US";
    cohMicRec.continuous = true;
    cohMicRec.onresult = (e) => {
      const t = Array.from(e.results).map((r) => r[0].transcript).join(" ");
      if (box) {
        box.value = (box.value ? box.value + " " : "") + t;
        box.dispatchEvent(new Event("input"));
      }
    };
    cohMicRec.onend = () => {
      isCohMicOn = false;
      if (btn) btn.textContent = "🎙️ 开启麦克风自由对谈";
    };
    cohMicRec.start();
    isCohMicOn = true;
    if (btn) btn.textContent = "⏹ 结束麦克风录音";
  };

  // ==================== 11. ROOM 09 (07): FSRS FLASHCARDS & MINI-CARDS ====================
  function getFilteredCards() {
    if (!DATA.flashcards) return [];
    return fcFilter === "all" ? DATA.flashcards : DATA.flashcards.filter((c) => c.tag === fcFilter);
  }

  function renderFlashcard() {
    const list = getFilteredCards();
    if (!list.length) return;
    if (fcIndex >= list.length) fcIndex = 0;
    const card = list[fcIndex];
    const stage = document.getElementById("fcStage");
    if (stage) stage.classList.remove("flipped");
    const cEl = document.getElementById("fcCounter");
    const fEl = document.getElementById("fcFront");
    const kEl = document.getElementById("fcChunk");
    const sEl = document.getElementById("fcSent");
    if (cEl) cEl.textContent = `卡片 ${fcIndex + 1} / ${list.length}`;
    if (fEl) fEl.textContent = card.front;
    if (kEl) kEl.textContent = card.chunk;
    if (sEl) sEl.textContent = card.sent;

    const ratings = getJSON("fc_ratings", {});
    const mastered = Object.values(ratings).filter((v) => v === "easy" || v === "good").length;
    const stat = document.getElementById("fcMasteryStat");
    if (stat) stat.textContent = `已掌握 ${mastered} / ${DATA.flashcards.length}`;
  }

  window.setFcFilter = function (tag, btn) {
    fcFilter = tag;
    fcIndex = 0;
    document.querySelectorAll("[data-fc-tag]").forEach((b) => b.classList.toggle("primary", b === btn));
    renderFlashcard();
  };

  window.flipCard = function () {
    const st = document.getElementById("fcStage");
    if (st) st.classList.toggle("flipped");
  };

  window.speakCurrentCard = function (ev) {
    if (ev) ev.stopPropagation();
    const list = getFilteredCards();
    const card = list[fcIndex];
    if (card) speakText(card.chunk + ". " + card.sent.replace(/[\u4e00-\u9fa5（）！：；，。]/g, ""));
  };

  window.rateCard = function (grade) {
    const list = getFilteredCards();
    const card = list[fcIndex];
    if (!card) return;
    const ratings = getJSON("fc_ratings", {});
    ratings[card.chunk] = grade;
    setJSON("fc_ratings", ratings);
    fcIndex = (fcIndex + 1) % list.length;
    renderFlashcard();
    updateHeroMastery();
  };

  window.toggleMiniCardMask = function () {
    maskMiniCardCn = !maskMiniCardCn;
    const wrap = document.getElementById("miniCardsVaultWrap");
    const btn = document.getElementById("maskMeaningBtn");
    if (wrap) wrap.classList.toggle("mask-cn-mode", maskMiniCardCn);
    if (btn) {
      btn.textContent = maskMiniCardCn
        ? "👁️ 退出自测 · 显示全部中文释义"
        : "🙈 开启「遮住中文自测模式」（鼠标悬停可单条偷看）";
    }
  };

  function renderMiniCardsVault() {
    if (!WCOACH || !WCOACH.reviewMiniCards) return;
    const M = WCOACH.reviewMiniCards;

    const gsWrap = document.getElementById("mcGoldenSentWrap");
    if (gsWrap) {
      gsWrap.innerHTML = M.goldenSentences
        .map(
          (g) => `
          <div class="practice-box" style="background:#FFFFFF; margin-bottom:10px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:5px;">
              <div>
                <span class="pill klein">${escHtml(g.tag)}</span>
                <span class="pill ochre" style="margin-left:5px;">⚠️ ${escHtml(g.warn)}</span>
              </div>
              <button class="btn sm primary" onclick="speakText('${safeJsStr(g.en)}')">🔊 朗读背诵</button>
            </div>
            <div class="en-crisp" style="font-size:15.6px;">“${escHtml(g.en)}”</div>
            <div class="mc-cn-target" style="font-size:13.8px; color:var(--ink-soft); margin-top:4px;">${escHtml(g.cn)}</div>
          </div>
        `
        )
        .join("");
    }

    const epGrid = document.getElementById("mcErrorPairGrid");
    if (epGrid) {
      epGrid.innerHTML = M.errorPairs
        .map(
          (e) => `
          <div class="card-linen" style="background:#FFFFFF;">
            <strong style="color:var(--klein);">${escHtml(e.title)}</strong>
            <div class="en-crisp" style="font-size:14.2px; color:var(--terra); margin-top:4px;">❌ ${escHtml(e.bad)}</div>
            <div class="en-crisp" style="font-size:14.8px; color:var(--forest); margin:3px 0;">✅ ${escHtml(e.good)} <button class="btn sm" onclick="speakText('${safeJsStr(e.good.split("≠")[0])}')">🔊</button></div>
            <div class="mc-cn-target" style="font-size:12.8px; color:var(--ink-soft);">💡 ${escHtml(e.note)}</div>
          </div>
        `
        )
        .join("");
    }

    const poGrid = document.getElementById("mcPolysemyGrid");
    if (poGrid) {
      poGrid.innerHTML = M.polysemy10
        .map(
          (p) => `
          <div class="card-linen" style="background:#FFFFFF;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div>
                <strong class="en-crisp" style="font-size:16.5px; color:var(--forest);">${escHtml(p.word)}</strong>
                <span style="font-family:var(--mono); font-size:12.5px; color:var(--ink-faint); margin-left:6px;">${escHtml(p.ipa)}</span>
              </div>
              <button class="btn sm" onclick="speakText('${safeJsStr(p.word + ". " + p.ex)}')">🔊</button>
            </div>
            <div style="font-size:12.6px; color:var(--ink-faint); margin-top:3px;">${escHtml(p.oldMean)}</div>
            <div class="mc-cn-target" style="font-size:14px; font-weight:700; color:var(--terra); margin:4px 0;">🎯 必考熟词生义：${escHtml(p.newMean)}</div>
            <div class="en-crisp" style="font-size:14.2px; background:#FAF7F0; padding:5px 8px; border-radius:6px;">${escHtml(p.ex)}</div>
          </div>
        `
        )
        .join("");
    }

    const phGrid = document.getElementById("mcPhrasalGrid");
    if (phGrid) {
      phGrid.innerHTML = M.phrasalVerbs8
        .map(
          (v) => `
          <div class="card-linen" style="background:#FFFFFF;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <strong class="en-crisp" style="font-size:15.5px; color:var(--klein);">${escHtml(v.chunk)}</strong>
              <button class="btn sm" onclick="speakText('${safeJsStr(v.ex)}')">🔊</button>
            </div>
            <div class="mc-cn-target" style="font-size:13.6px; color:var(--forest); font-weight:600; margin:4px 0;">${escHtml(v.cn)}</div>
            <div class="en-crisp" style="font-size:14.2px; color:var(--ink-soft);">“${escHtml(v.ex)}”</div>
          </div>
        `
        )
        .join("");
    }
  }

  // ==================== 12. AUTO-SAVE TEXTAREAS & BOOT ====================
  function bindTextareas() {
    document.querySelectorAll("textarea.try-input[data-key]").forEach((el) => {
      const k = STORE_PREFIX + "try_" + el.dataset.key;
      const saved = localStorage.getItem(k);
      const st = document.getElementById("st_" + el.dataset.key);
      if (saved) {
        el.value = saved;
        if (st) st.textContent = "✓ 已恢复上次本地练习记录";
      }
      el.addEventListener("input", () => {
        localStorage.setItem(k, el.value);
        if (st) st.textContent = el.value.trim() ? "✓ 已自动保存于本地" : "未作答";
        if (el.dataset.key === "open_vlog_pitch") highlightUsedChunks(el.value);
        if (el.dataset.key === "open_coh_free") checkCohesiveHits(el.value);
      });
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.code === "Space" && document.getElementById("view-garden")?.classList.contains("active")) {
      const tag = (document.activeElement?.tagName || "").toUpperCase();
      if (tag !== "TEXTAREA" && tag !== "INPUT") {
        e.preventDefault();
        flipCard();
      }
    }
  });

  document.addEventListener("DOMContentLoaded", () => {
    if ("speechSynthesis" in window) {
      populateHumanVoiceSelect();
      window.speechSynthesis.onvoiceschanged = populateHumanVoiceSelect;
    }
    renderCountdown();
    renderParaphraseAndSchedule();
    renderExamSetView();
    renderWritingCoach();
    renderTransHub();
    renderCultureSoil();
    renderListeningStudio();
    renderSpeakingStudio();
    renderReadingLab();
    renderCommAndChinglish();
    renderFlashcard();
    renderMiniCardsVault();
    bindTextareas();
    highlightUsedChunks(localStorage.getItem(STORE_PREFIX + "try_open_vlog_pitch") || "");
    checkCohesiveHits(localStorage.getItem(STORE_PREFIX + "try_open_coh_free") || "");
    updateHeroMastery();

    const lastTab = getJSON("last_tab", "cet6sets");
    if (document.getElementById("view-" + lastTab)) {
      switchTab(lastTab);
    }
  });
})();
