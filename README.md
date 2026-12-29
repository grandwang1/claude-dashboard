# agent-watch

Claude Code 的 mod：用會動的 Clawd（Claude 的小螃蟹）即時顯示每個 agent 在做什麼。主對話是樹幹，每個 subagent 從派它出來的 agent 分支出去。

本專案由 user 負責設計和規劃，實作皆由 Claude 負責。

## 顯示在哪裡

| 位置 | 什麼時候出現 | 內容 |
| --- | --- | --- |
| 主畫面工作列下方 | Claude 工作時 | 目前 session 和工作中的 subagent，排成分支樹 |
| 輸入框上方 | Claude 閒置、但還有背景 agent 在跑時 | 同上 |
| 側邊面板（`/agent-watch` 開關） | 一直都在 | 四個區塊，由上到下：目前 session、Context 與用量、修改過的檔案（點進去看 diff）、其他 session |

## Subagent 清單

主對話在左，subagent 在右；寬度不夠時清單改排在主對話下方。

- 標頭：每個 agent 一格（實心是已結束），加上進行、完成、失敗的數量和總 token。
- 工作中的 agent 佔兩行：任務、類型、時間；彩色標籤是它正在用的工具，右側是 token 和成長圖。面板會多一行最新進度。
- 已結束的 agent 收成一行。
- 有 agent 工作時，會有一道光沿著連線往 agent 流動。

## 其他 session

- 忙碌的 session 各有一間像素房間，旁邊是名稱、忙了多久、資料夾、正在用的工具和最近的要求；面板太窄時文字排在房間下方。
- 每個 session 有固定的配色。螢幕的顏色和內容依工具而不同；閒置時關燈、螢幕變黑，角色蓋著被子睡覺，頭上飄 Zzz。
- 閒置的 session 收成一行，前面是 💤，後面是睡了多久；全部閒置時，最近的那個保留一間關燈的房間。
- 一次最多 3 間房間，畫面內容太多時會更少（引擎對畫面大小有上限），其餘的排成一行，總共列 10 個。
- **Sessions 分頁**列出全部（最多 50 個），睡覺中的也有房間，放得下幾間就畫幾間（上限 5）。

## 面板的分頁

面板最上方有一排按鈕：**Dashboard**（四個區塊的總覽）、**Diff**、**Agents**（只看目前 session 的 agent）、**Usage**（只看 context 與用量）、**Sessions**（所有其他 session）。新增分頁從 `view.tsx` 的 `TABS` 開始。

## Diff 分頁

上半部是修改過的檔案，點一個就看它的 diff，最新的修改在最上面。在 Dashboard 點檔案也會直接跳過來。

- 滑鼠點擊要在全螢幕模式（`/tui fullscreen`）。一般模式先按 `ctrl+x` 再按 `tab` 把焦點移到面板，再用快捷鍵。
- 快捷鍵：`1`～`5` 切換分頁，Diff 分頁裡 `p` / `n` 是上一個 / 下一個檔案。
- 顯示的是每一次修改，不是合併後的結果。每個檔案保留最近 20 次，單次最多 400 行。

## 設定（`/config` → agent-watch）

- **角色**：`clawd`（預設）、`stick`（火柴人）、`castorice`（遐蝶）、`cyrene`（昔漣）、`firefly`（流螢）、`jhin`（燼）、`ezreal`（伊澤瑞爾）、`teemo`（提摩），或 `mix`（主對話用 Clawd，其他 agent 輪流分配）。
- **subagent 角色**：`clawd`（預設，兩行高）、`stick`（三行）、`cyrene`（五行）、`firefly`（五行）、`jhin`（五行）、`ezreal`（五行）、`teemo`（五行）、`castorice`（八行）。
- **subagent 大小**：`small`（預設）或 `large`（原尺寸）。超過 3 個 subagent 同時工作時自動用小號。
- **小人大小**（主對話）：`small`（預設，整隻等比例縮小，Clawd 2 行高）或 `large`（原尺寸，3 行高）。

## 檔案

```
hooks/
  register.tsx        hooks 模組：收集 agent、工具呼叫、檔案修改、其他 session，交給畫面
  view.tsx            畫面：分支樹、側邊面板的四個區塊、動畫（在終端機的繪圖執行緒上跑）
  diff.tsx            側邊面板的 Diff 分頁：整理工具回傳的修改內容，畫出每一次修改
  characters/
    types.ts          角色和動作的格式，以及擴充說明
    clawd.ts          Clawd：姿勢只寫一次，大號和小號各用自己的零件畫
    stick.ts          火柴人：最精簡的角色範例（沒有小號，就照原尺寸畫）
    cyrene.ts         昔漣：手畫；大號有七種表情和動作道具，小號（subagent）13×10 像素
    firefly.ts        流螢：手畫，格式同昔漣，另有抱枕頭睡覺的圖
    jhin.ts           燼：照美術圖手畫，一直舉著黑金長槍
    ezreal.ts         伊澤瑞爾：照美術圖手畫，拳套一直發著藍光
    teemo.ts          提摩：照美術圖手畫，一直扛著吹箭
    bust.ts           大號半身像共用的道具和動作
    index.ts          角色清單
types/index.d.ts      $.state 的型別
tests/                測試（claude plugin test）
```

## 擴充

**新增角色**：寫 `hooks/characters/<id>.ts` 匯出一個 `CharacterSpec`，加進 `index.ts` 的 `CHARACTERS`，再把 id 加到 `.claude-plugin/plugin.json` 的 `userConfig.character.options`（和 `subagent.options`）。只有 `idle` 是必要的動作；想支援小號就加上 `small`。測試會檢查每一格的大小。

**新增動作**：在角色的 `actions` 加一筆。沒定義的動作會依序退回：`work.<kind>` → `work` → `idle`，`think` → `idle`，依此類推（見 `types.ts`）。新的工具類別從 `register.tsx` 的 `describeCall` 開始。

## 限制

- 「修改過的檔案」只記錄 mod 載入後、透過 Edit / Write / NotebookEdit 做的修改；用 Bash 指令改的檔案追蹤不到。
- 「其他 session」讀 `~/.claude/sessions/*.json` 的登記檔和對話紀錄的結尾；旁邊的 `.key` 金鑰檔從不開啟。
