# 在 Cline VS Code Extension 使用 `cline-skill-creator`

這份文件示範如何在 VS Code 的 Cline extension 中，使用 `cline-skill-creator` 建立新的 Cline skill。

## 前置條件

- 已安裝 VS Code
- 已安裝並登入 Cline extension
- 專案可寫入 `./.cline/skills/`

## Step 1: 安裝 `cline-skill-creator`

把 `cline-skill-creator` 資料夾放到以下任一位置：

- 專案技能（推薦）：
  - `<project-root>/.cline/skills/cline-skill-creator`
- 全域技能：
  - `~/.cline/skills/cline-skill-creator`

專案技能適合跟 repo 一起版本控管；全域技能適合跨專案重複使用。

## Step 2: 在 Cline 面板確認技能已載入

1. 開啟 VS Code 的 Cline 視窗。
2. 切到 `Skills` 分頁。
3. 檢查 `cline-skill-creator` 是否存在並啟用。

如果沒出現：

1. 確認路徑有 `SKILL.md`
2. 檢查 frontmatter 至少有 `name` 與 `description`
3. 重新整理 VS Code 視窗後再看一次 Skills 分頁

## Step 3: 在聊天中要求建立新 skill

可直接下這類指令：

```text
請使用 cline-skill-creator 幫我建立一個 skill：
- 名稱：sql-migration-helper
- 放在：./.cline/skills
- 目標：把舊 SQL migration 轉成我們團隊格式並加上 rollback 區段
- 請建立 docs 與 scripts 資料夾，並產生初版 SKILL.md
```

## Step 4: 讓 Cline 執行初始化腳本

`cline-skill-creator` 會使用內建腳本建立骨架。你也可以手動執行：

```bash
python ./cline-skill-creator/scripts/init_skill.py sql-migration-helper --path ./.cline/skills --resources docs,scripts,templates
```

完成後應該有：

```text
./.cline/skills/sql-migration-helper/
  SKILL.md
  docs/
  scripts/
  templates/
```

## Step 5: 驗證 skill 結構

請 Cline 執行：

```bash
python ./cline-skill-creator/scripts/quick_validate.py ./.cline/skills/sql-migration-helper
```

若有錯誤，先修正以下常見問題：

- `name` 不是 kebab-case
- `description` 太短或不清楚觸發情境
- 目錄名稱與 frontmatter `name` 不一致
- `SKILL.md` 有壞掉的本地連結

## Step 6: 測試觸發行為

建立 2 類測試 prompt：

- 應觸發：
  - `幫我把這份 migration SQL 改成團隊規範，並補 rollback`
- 不應觸發（近似但不同任務）：
  - `幫我解釋 SQL JOIN 差異`

如果不觸發或亂觸發，優先調整 `SKILL.md` frontmatter 的 `description`。

## 建議提示詞模板

```text
請用 cline-skill-creator 迭代這個 skill：
1) 檢查 SKILL.md 的 description 是否能正確觸發
2) 補齊 workflow（輸入、處理步驟、輸出）
3) 若有重複性動作，新增 scripts
4) 跑 quick_validate 並回報修正點
```

## 參考

- Cline Skills 官方文件：https://docs.cline.bot/customization/skills
