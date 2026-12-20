@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title 同步學習進度

echo.
echo  === 同步學習進度到 GitHub ===
echo.

where git >nul 2>&1 || (echo  [錯誤] 找不到 git，請先安裝 Git for Windows。& goto :end)

rem 1. 只收「進度」資料夾，其他改到一半的檔案一律不碰
git add -- "進度"
git diff --cached --quiet -- "進度"
if errorlevel 1 (
  git commit -q -m "更新學習進度" -- "進度" || (echo  [錯誤] commit 失敗。& goto :end)
  echo  已記錄這台電腦的新進度。
) else (
  echo  這台電腦沒有新的進度要上傳。
)

rem 2. 先拿 GitHub 上的版本（例如手機上傳的）。同一個檔兩邊都改了，以這台電腦的為準：
rem    網站開啟時會先合併 GitHub 上的進度，所以本機寫回的檔通常已經包含兩邊。
echo  正在取得 GitHub 上的最新版本...
git pull -q --rebase --autostash -X theirs origin main
if errorlevel 1 (
  git rebase --abort >nul 2>&1
  echo  [錯誤] 和 GitHub 上的版本合併失敗，什麼都沒有上傳。請把這個視窗的內容告訴 Claude。
  goto :end
)

rem 3. 推上去
echo  正在上傳...
git push -q origin main
if errorlevel 1 (
  echo  [錯誤] 上傳失敗，請確認網路或 GitHub 登入狀態。
  goto :end
)

echo.
echo  完成！約 1～2 分鐘後網站會更新，其他裝置重新整理就會讀到新進度。

:end
echo.
pause
