# 留言举报处理

在项目根目录使用有该项目 D1 权限的 Cloudflare 账号。以下命令默认仅操作本地库。处理正式举报时，在脚本名之后、命令之前加入 `--remote`。不要在共享屏幕、公开日志或 CI 中查看个案。

1. `node scripts/review-reports.mjs list` 列出最早的 50 个待审编号、原因和时间。用户在 More 中看到的是编号前八位，联系支持时邮件主题会带完整编号。
2. `node scripts/review-reports.mjs show UUID` 仅检查指定举报的文字、约定、歌单地址和有无语音。不要打开不可信链接。工具不下载录音。若需要语音核实或进一步处置，保持待审，由支持人员跟进。
3. 实际处理后再执行 `node scripts/review-reports.mjs reviewed UUID`。重新打开日历后，主人可在该礼物的 More 中看到 Reviewed。此操作只记录审核时间，不发邮件、不删留言。主人可以自行移除礼物，移除后关联举报一并删除。
