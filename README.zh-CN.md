<img src="docs/images/lgtm.svg" width="1280" alt="大字 LGTM（看起来不错）被红铅笔划掉，旁边写着：no.">

# your-result-critic

**Claude 说做完了。第二个智能体会实际试用，按 100 分制打分，不够好就退回去重做。**

[English](README.md) | [简体中文](README.zh-CN.md) | [हिन्दी](README.hi.md) | [Русский](README.ru.md)

[![tests](https://github.com/JovianOps/your-result-critic/actions/workflows/tests.yml/badge.svg)](https://github.com/JovianOps/your-result-critic/actions/workflows/tests.yml)

```
/plugin install your-result-critic --marketplace JovianOps/your-result-critic
```

适用于网站、应用和游戏。在 Claude Code 中输入上面的命令，然后新开一个会话。需要 [Node.js](https://nodejs.org) 和 Claude Code 2.1.335 或更新版本。

> [!WARNING]
> **它可能耗尽你的使用额度。** 默认最多 1000 轮，每一轮都会消耗额度。建议设为 5 或 10。不要搭配小模型使用：它们改不好评审指出的问题，只会不停循环。

**仍在开发中。** 测试全部通过，评审也在真实项目里抓到过真实问题，但这个版本还没有经历过完整的项目。可能会有 bug。

## 一次真实的评审

<img src="docs/images/keyboard-smash.png" width="800" alt="Keyboard Smash 的评分卡，共 1 轮。68 分，被划掉。红字批注：七条规则里有三条可以跳过。尚未通过。">

Keyboard Smash 是一门故意做得很难的编程语言：七条规则只要违反一条，程序就什么都不输出。它是 Claude 做的。结果评审写了一个无视其中三条规则的程序，居然照样能运行。

于是它得了 68 分，被退回修改。现在同一个程序会被拒绝，并列出 17 处违规。

*分数和发现的问题都是真实的，红字是评审报告的缩写。修改后还没有重新评分。*

## 对自己的代码也不留情

<img src="docs/images/own-rounds.png" width="800" alt="本插件自己的评分卡：69、81、66 分，全部被划掉，尚未通过。每个分数旁都有红铅笔批注。">

这个插件也得过自己评审这一关。每一轮都由一个没看过这份作品的新评审来打分，所以分数也可能下降。

## 分享你的评分卡

输入 `critic card`，就会得到一张和上面类似的图片，上面是你自己的每一轮分数和评审的批注。没通过时也能用，而且往往更好笑。图片在你的电脑上生成，不会上传任何内容。

## 工作过程

<img src="docs/images/how-it-works.png" width="1600" alt="步骤：提问、方向、制作、评审、完成。一支红色箭头从评审指回制作：不够好？改完再来。">

遇到真正的项目，Claude 会先向你提问，再给出三个方向，然后按你选的那个来做。做完后交给评审。计划、方向和最终结果都由你确认。

改错别字之类的小修改会跳过这些步骤，普通提问也一样。

评审从五个方面打分，每项最高 20 分：能不能用、是不是你要的、有没有新意、做工好不好、是否完整。总分至少 85，每项至少 15，并且没有严重问题，才算通过。通过之后如果又改了代码，之前的通过就作废。

说到底，这还是 AI 在评价 AI，所以结果请你自己也看一看。

## 控制

- 输入 `critic off` 或 `critic on`，可以在当前会话中关闭或开启。如果 Claude 正在工作，先按 Esc。
- 输入 `critic card`，可以把你的分数做成图片。
- 插件设置里可以调整 “Maximum critic rounds”（最多评审轮数）和 “Score needed to pass”（通过所需分数）。

## 修改规则

禁用的俗套清单在 `skills/web-quality/SKILL.md` 和 `skills/game-quality/SKILL.md` 中。评分方式在 `agents/critic.md` 中。

运行测试：`node --test`。

插件会在你的电脑上保存一份日志，记录分数、代码文件的路径和每行代码的指纹，保留约一周。插件脚本不会向任何地方发送数据。

## 更多（以下均为英文）

[工作原理](docs/how-it-works.md) · [故障排查](docs/troubleshooting.md) · [常见问题](docs/faq.md) · [自定义规则](docs/custom-rules.md)

[参与贡献](CONTRIBUTING.md) · [获取帮助](SUPPORT.md) · [更新日志](CHANGELOG.md) · [路线图](ROADMAP.md)

[无障碍](ACCESSIBILITY.md) · [隐私](PRIVACY.md) · [安全](SECURITY.md) · [行为准则](CODE_OF_CONDUCT.md)

## 许可证

[Apache 2.0](LICENSE)
