# PROJECT 18.0

> 一场跨越数学、代码与魔法的成年礼
> A personal digital experience for a coming-of-age birthday — made to be personalised.

五个章节，一条时间线。不是五个页面，是一段连续播放的仪式：

| # | 章节 | 内容 |
|---|------|------|
| 01 | 分形宇宙 | Mandelbrot 集向坐标原点连续放大 18 层 → 定格 → 粒子聚成 **18** |
| 02 | 系统异常 | 全屏终端自检、报错、格言、404、字符爆炸 → 0/1 织成莫比乌斯环 |
| 03 | 魔法部 | 金粉、羊皮纸、魔法部徽记、会呼吸的魔法身份档案、蜡封契约 |
| 04 | 魔法的艺术 | 写给 17 岁的最后一句话（DeepSeek 以八位角色之一回信）+ 魔药调配 |
| 05 | 新纪元 | 关机日志、代码雨倒流成 18、四重粒子烟花、粒子排版、最终诗行 |

---

## 运行

**Windows 上直接双击 `start.bat`** —— 它会拉起 WSL 里的服务器，然后打开
<http://localhost:8787>。窗口别关，关掉就停服。

手动启动（在 WSL 里）：

```bash
cp .env.example .env      # 填入 DEEPSEEK_API_KEY
npm start                 # http://127.0.0.1:8787
```

`npm start` 起的是一个**零依赖**的 Node 进程：它既提供静态站点，也提供两个 AI 接口。
需要 Node ≥ 18。没有 `npm install` 这一步。

> **为什么不能双击 `index.html`？** 页面是原生 ES module（`<script type="module"
> src="js/main.js">`）。`file://` 协议下浏览器对模块加载执行同源检查，取
> `js/main.js` 直接失败 —— 你会看到 boot 屏（CSS 和 HTML 都正常），但 `main.js`
> 一行都没跑，点 BEGIN 没有反应，控制台里是
> `Failed to fetch dynamically imported module`。这不是 bug，是 file:// 的限制；
> 走 HTTP 就没问题。`start.bat` 就是为了省掉这条命令。

> `start.bat` 通过 `server/run.sh` 启动服务器：非交互的 `wsl.exe` shell 不会读
> `~/.bashrc`，而 node 是通过 nvm 装在那里的，所以 `run.sh` 自己先加载 nvm。

### 环境变量

| 变量 | 默认 | 说明 |
|------|------|------|
| `DEEPSEEK_API_KEY` | — | **必需**。只存在于服务端进程环境，浏览器拿不到 |
| `DEEPSEEK_BASE_URL` | `https://api.deepseek.com` | 可指向兼容网关 |
| `DEEPSEEK_MODEL` | `deepseek-chat` | |
| `PORT` | `8787` | |
| `HOST` | `127.0.0.1` | 想用手机在局域网里看，设成 `0.0.0.0` |

`.env` 已在 `.gitignore` 里。仓库中没有任何密钥字面量 —— 前端 JS、HTML、
构建产物全都没有；`/api/health` 只会返回 `{ ok, letter: true/false }`，
不会回显 key。

### 操作

- 点击 **BEGIN** 开始；`→` / `PageDown` / 右下角 **SKIP** 跳到下一章
- 右下角喇叭开关声音（全部由 Web Audio 实时合成，无音频文件）
- `?chapter=fractal|terminal|ministry|magic|finale` 直接进入某一章
- `?debug=1` 显示章节跳转按钮

---

## 目录

```
index.html              入口（五张样式表按章节顺序加载）
css/
  main.css              全局变量、boot 屏、外壳、转场、噪点/扫描线
  ch1.css … ch5.css     各章样式
js/
  main.js               装配：引擎、音频、场景管理器、五章实例
  core/
    chapter.js          Chapter 基类（build / enter / leave 契约）
    scene-manager.js    章节状态机、幕间黑场、进度条
    timeline.js         可取消的时间轴（wait / tween / loop）
    engine.js           多层 canvas + DPR + resize
    particles.js        统一 Particle / ParticleField（弹簧归位）
    text-sampler.js     文字 → 粒子坐标（离屏取样）
    moebius.js          莫比乌斯环几何
    audio-engine.js     Web Audio 合成器与全部音效
    utils.js            缓动、颜色、数学
  data/content.js       所有文案、人物设定的单一来源
  chapters/ch1…ch5      五章
server/
  server.js             静态服务 + /api/letter + /api/potion
  prompts.js            八位角色的人设提示词、魔药 alchemist 提示词与 JSON schema
  nlp.js                轻量情绪分析（只作为辅助上下文，不替代模型判断）
python/
  mandelbrot.py         任务书里要求的 NumPy 分形脚本（独立于网页）
  preview.png           起始帧    preview-18.png   定格帧
assets/
  fonts/                字体（本地 woff2，含 latin 子集）
  img/                  魔法部徽记等
```

---

## 第一章的 Python 版本

任务书要求「用 NumPy 写一段代码计算并绘制 Mandelbrot 集」。
网页版是 GPU 着色器实现，`python/mandelbrot.py` 是同一件事的“数学优先”版本：
**纯 NumPy + Pillow**，不依赖 matplotlib。

```bash
python3 python/mandelbrot.py --still                 # 一张静帧
python3 python/mandelbrot.py --levels 18 --gif       # 18 层动画 + GIF
python3 python/mandelbrot.py --size 480x300 --levels 6 --hold 2   # 快速试跑
```

要点：

- `C = X + iY` 由一次广播生成**复数矩阵**，迭代 `Z ← Z² + C` 是矩阵运算，
  没有逐像素的 Python 循环；逃逸计数用平滑公式 `n+1−log₂log|Z|` 消除色带。
- 颜色映射为 `log1p(n)` 在余弦缓动的五段渐变色上往返 2.4 个来回 ——
  线性映射在深放大时会整屏发黑，单趟渐变又只剩两三圈等值线。
- 镜头从原点（整个集合）起手，前三层平移到海马谷，之后每层按固定比例
  缩小，**正好 18 层**；第 18 层不再移动，画面压暗、加暗角，粒子从四周
  飞入拼出 **18**。
- 输出 `--out` 目录下 `0000.png…`；`--gif` 额外生成 `mandelbrot.gif`。

---

## AI 接口

两个端点都只接受 JSON，都由服务端调用 DeepSeek：

```http
POST /api/letter
{ "character": "dumbledore", "message": "马上要 18 岁了……" }
→ { "ok": true, "source": "deepseek", "text": "……", "persona": { "id": "dumbledore", "name": "邓布利多", "title": "Headmaster of Hogwarts" }, "analysis": {...} }

POST /api/potion
{ "wish": "……" }
→ { "ok": true, "potion": { "nameLatin": "...", "color": "...", ... } }
```

- `character` 必须是 `dumbledore / voldemort / snape / draco / harry / cho / scorpius / albus`
  之一；为空或非法会 400。
- 请求体必须是 `Content-Type: application/json` 的 JSON 对象（否则 415 / 400）；
  `Origin` 头若不是本机回环地址，会在调用模型之前直接 403。
- 模型如果超时或不可用，接口降级为本地生成的回信（`source: "offline"`），
  页面不会卡住 —— 但内容是模板，不是模型真正读懂了你的那句话。
- 密钥只在 `server/server.js` 的进程环境里读取一次，**任何响应都不回显**。

### 在线模式会发送什么

配置了密钥、走在线模式时，第四章的两个接口会把你输入的内容发给所配置的服务
（默认 DeepSeek）：

| 接口 | 会发送 | 绝不发送 |
|------|--------|----------|
| `POST /api/letter` | 你写的那句话、`name`、`nameCn`、`magicName`、`house`、`age` | 头像图片、完整生日 |
| `POST /api/potion` | 你的愿望、`name`、`nameCn`、`magicName`、`house`、`age` | 头像图片、完整生日 |

这些字段正是 `js/data/profile.js` 里 `promptProfile()` 返回的集合 —— 它按白名单
拼装，`localStorage` 里的其他内容一律留在本机。第四章两个提交按钮旁也有中英文
说明。**没有配置密钥时什么都不发送**：两个接口都走本地生成，页面不会连接任何网络服务。

---

## 一些实现注记

- **零构建**：没有打包器、没有框架。原生 ES module + Canvas 2D + WebGL 1。
- **状态统一**：五章都继承同一个 `Chapter`，由 `SceneManager` 管切换；
  每章拿到的 `Timeline` 在离开时统一 `cancel()`，不会留下跑飞的计时器。
- **第一章**用 WebGL 片元着色器做双单精度（hi/lo）运算，约 48 位尾数，
  足以撑住 18 层放大。
- **粒子**只有一套 `Particle`：文字取样、烟花、尘埃、莫比乌斯环都是它，
  归位用的是临界阻尼弹簧（`ω = ease`，阻尼 `2ω`），不会冲过头。
- **音频**完全合成：没有 mp3。浏览器要求首次交互后才能出声，所以从
  `BEGIN` 按钮里启动。
- **响应式**：竖屏手机、横屏矮窗口各有降级（字号、留白、隐藏次要标签），
  第一、三、四章的画布按 DPR 缩放。
