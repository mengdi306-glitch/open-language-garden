# 🌿 语言的花园 · Open Language Garden

> **拒绝“哑巴应试”与“机械 AI 八股模板”——以中西文化与思维逻辑为土壤，打通「大学英语四级（CET-4 550+）真题冲刺」与「听说读写 + 跨文化真实交流」的开源自修工作台。**

👉 **在线直达体验（无需下载·点开即用）**：https://mengdi306-glitch.github.io/open-language-garden/

![License: MIT](https://img.shields.io/badge/License-MIT-1F6350.svg)
![Zero-Backend](https://img.shields.io/badge/Architecture-Pure%20Static%20HTML%2FJS-1E3F8F.svg)
![Privacy](https://img.shields.io/badge/Privacy-100%25%20LocalStorage-C85232.svg)

---

## ✨ 为什么做这个开源项目？

大多数四六级备考工具要么只有冷冰冰的 ABCD 刷题，要么教你背千篇一律的 *Nowadays, with the development of...* 低分模板。**Open Language Garden（语言的花园）** 采用 **马蒂斯剪纸 × 现代美术馆亚麻画布（Matisse Cut-Outs × Gallery Linen）** 视觉风格，将语言放回文化与认知根系中：

1. **🎯 6 套全国四级统考真题冲刺舱（2022.09 – 2024.12）**
   - 内置 **150 道真实考场广播原音听力**（配备「放音前 15 秒抢跑预读倒计时」与「隐藏问题题干真卷模式」）；
   - **全量覆盖 48 篇（281 段）中英双语逐段精校听力原文**，支持「一键遮中文做纯英影子跟读（Shadowing）」与「全卷 8 篇讲义总览」；
   - 三级音频自动容灾引擎（同源 `./audio/` ➔ GitHub Pages 原音镜像 ➔ jsDelivr 全球 CDN），无论在线部署还是单文件离线打开均可秒播。
2. **✍️ 四级作文 14+ 高分陪跑馆（8 大真题/热点沙盘）**
   - 提炼通杀 95% 考题的**四大黄金母题 7 句骨架**（科技双刃剑、校报文化征稿、公共设施争议权衡、芒格逆向个人素养）；
   - **8 组平庸口水句 ➔ 14.5 分高阶句亲手换血训练** + **6 维智能阅卷雷达**（实时统计词数、拦截中式英语硬伤与口水词）。
3. **🏮 四级汉译英重装破局馆（12 篇统考真题双版本）**
   - **20 组「生僻词大白话降维替身」**（不会高级词照样拿满分）+ **6 大专治“一逗到底”断句公式**；
   - 覆盖 City Walk、哈尔滨冰雪游、民营经济、新能源汽车、莫高窟科保、中国高铁、中国茶申遗、餐桌礼仪、春节福字等 **12 篇高频真题**，每篇均配「稳妥大白话版」与「外刊高阶 14.5+ 版」。
4. **🌍 02 文化与思想土壤（9 篇底层认知随笔）**
   - 讲透南北战争电报如何催生新闻听力「倒金字塔导语」、实证主义为何偏爱 `Hedging` 模糊限制语、英汉「树状形合 vs. 竹节意合」语法哲学、项飙「消失的附近」与查理·芒格「逆向思维」。
5. **🎧 03 听 · 🗣️ 04 说 · 📖 05 读 · 💬 06 跨文化交流 · 🌱 07 FSRS 闪卡**
   - **磨耳精听室**：8 段真题广播与英美播音连读吞音盲听填词；
   - **开口口播室**：12 组静音字母/重音刺客 + 6 张意群节奏跟读卡 + 5 大口播话题（支持浏览器麦克风实时语音转文字）；
   - **解构精读台**：3 篇可开关的「三色手术刀透镜」精读 + 8 道核心语法快测；
   - **排雷 & Coffee Chat**：中国学生 10 大中式英语排雷图鉴 + 考场书面语 vs. 真实老外口语语域转换 + 口语路标词穿针沙盘；
   - **记忆花园**：42 张 FSRS 间隔重复闪卡 + 考前「遮住中文自测」随身小卡柜。

---

## 🚀 30 秒零门槛部署上线（点开链接即可访问）

本项目为 **纯静态零依赖网页（Zero-Build Static Web App）**，无需任何后端服务器或数据库：

### 方式一：一键发布到 GitHub Pages（永久免费公开链接）
在终端进入本项目目录运行内置脚本：
```bash
bash publish_to_github.sh
```
脚本会自动引导登录 GitHub、创建公开仓库并开启 GitHub Pages，约 40 秒后即可获得形如 `https://<你的用户名>.github.io/open-language-garden/` 的永久公开网址！

### 方式二：拖拽上传至 Netlify Drop / Cloudflare Pages（免命令行 10 秒上线）
1. 打开 [Netlify Drop](https://app.netlify.com/drop) 或 [Cloudflare Pages](https://pages.cloudflare.com/)；
2. 将整个 `open-language-garden` 文件夹直接拖入网页窗口；
3. 10 秒即生成全球可访问的 `https://xxx.netlify.app` 或 `https://xxx.pages.dev` 链接！

### 方式三：本地二次开发与修改题库
所有模块化源码均位于 `src/` 目录：
- `src/cet4_sets.js` — 6 套四级真题与 48 篇双语听力原文
- `src/cet4_writing_coach.js` — 四大母题、换血句与 8 篇写作沙盘
- `src/cet4_trans_hub.js` — 降维替身表与 12 篇汉译英双阶译文
- `src/open_garden_data.js` — 文化随笔、听说读写交流五维与 FSRS 闪卡
- 修改后执行 `python3 build.py` 即可一键重新编译根目录 `index.html`。

---

## 📜 开源协议
本项目基于 [MIT License](./LICENSE) 开源，欢迎自由分享给身边备考四六级或希望摆脱哑巴英语的同学与朋友！
