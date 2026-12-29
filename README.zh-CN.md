# your-result-critic

[English](README.md) | [简体中文](README.zh-CN.md) | [हिन्दी](README.hi.md) | [Русский](README.ru.md)

<img src="docs/images/rounds.png" width="1600" alt="同一个潮汐时刻页面的八张草图，用红铅笔批改。前七张被否决，旁边写着“又是三张卡片”“谁数的？”“按钮没反应”等批注，第八张被圈出来。">

*这是示意图，不是真实运行记录。*

这是一个 Claude Code 插件。网站、应用或游戏做完后，必须先由第二个智能体实际试用并打分，Claude 才能说“完成了”。分数太低，Claude 就得修改，然后重新评分。

**仍在开发中。** 测试全部通过，评审循环也在一次真实构建中运行过，但这个版本还没有经历过完整的项目。可能会有 bug。

**它可能耗尽你的使用额度。** 默认最多 1000 轮，每一轮都会消耗额度。建议设为 5 或 10。不要搭配小模型使用：它们改不好评审指出的问题，只会不停循环。

## 安装

需要 [Node.js](https://nodejs.org)。在 Claude Code 中输入：

```
/plugin install your-result-critic --marketplace JovianOps/your-result-critic
```

安装后请新开一个会话。

## 工作过程

<img src="docs/images/how-it-works.png" width="1600" alt="步骤：提问、方向、制作、评审、完成。一支红色箭头从评审指回制作：不够好？改完再来。">

遇到真正的项目，Claude 会先向你提问，再给出三个方向，然后按你选的那个来做。做完后交给评审。计划、方向和最终结果都由你确认。

改错别字之类的小修改会跳过这些步骤，普通提问也一样。

评审从五个方面打分，每项最高 20 分：能不能用、是不是你要的、有没有新意、做工好不好、是否完整。总分至少 85，每项至少 15，并且没有严重问题，才算通过。通过之后如果又改了代码，之前的通过就作废。

说到底，这还是 AI 在评价 AI，所以结果请你自己也看一看。

## 控制

- 输入 `critic off` 或 `critic on`，可以在当前会话中关闭或开启。如果 Claude 正在工作，先按 Esc。
- 插件设置里可以调整 “Maximum critic rounds”（最多评审轮数）和 “Score needed to pass”（通过所需分数）。

## 修改规则

禁用的俗套清单在 `skills/web-quality/SKILL.md` 和 `skills/game-quality/SKILL.md` 中。评分方式在 `agents/critic.md` 中。

运行测试：`node --test tests/gate.test.mjs`。

插件会在你的电脑上保存一份日志，记录改动过的文件路径和分数，保留约一周。插件脚本不会向任何地方发送数据。

## 更多（以下均为英文）

[工作原理](docs/how-it-works.md) · [故障排查](docs/troubleshooting.md) · [常见问题](docs/faq.md) · [自定义规则](docs/custom-rules.md)

[参与贡献](CONTRIBUTING.md) · [获取帮助](SUPPORT.md) · [更新日志](CHANGELOG.md) · [路线图](ROADMAP.md)

[无障碍](ACCESSIBILITY.md) · [隐私](PRIVACY.md) · [安全](SECURITY.md) · [行为准则](CODE_OF_CONDUCT.md)

## 许可证

[Apache 2.0](LICENSE)
