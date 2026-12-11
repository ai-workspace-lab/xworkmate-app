# XWorkmate 八套主题设计方案

现状见 [改造前画廊](00-gallery-before.jpg)。在设置内容列中，八张卡共享同一窗口轮廓，深色遮罩压暗浅色插画，文本与色点抢占同一行，导致中文、英文副标题和 Auto 解析结果都容易被省略。

## Token 与材质矩阵

色阶顺序为侧栏 / 画布 / 强调色，半透侧栏列出合成前基色。文字和交互状态按六位 RGB 相对亮度计算，普通文本至少 4.5:1，焦点环和独立状态标识至少 3:1。正文、弱文字、主按钮前景、链接、选中导航和有意保留的渐变底均纳入配色验证。

| 主题 | Light | Dark | 卡片 / 控件 | 材质、排版及导航 |
| --- | --- | --- | --- | --- |
| 简约工作 | #F4F6FA / #FFFFFF / #0B57D0 | #171C28 / #141422 / #4B8FE8 | 14 / 8 px | 平整蓝灰、发丝线、轻阴影、默认系统字、背景色选中 |
| CodeX | #F4F4F5 / #FAFAFA / #111827 | #0D0E11 / #090A0D / #10A37F | 8 / 6 px | 石墨网格、紧凑、代码和状态用等宽字、几何选中 |
| Auto | 随宿主解析 | 随宿主解析 | 随宿主解析 | 保留用户选择，同时展示宿主与当前实际模板 |
| Google | #F8FAFD / #FFFFFF / #0B57D0 | #1E1F20 / #131314 / #A8C7FA | 20 px / 胶囊 | Material 3 色调层级、平整面板、胶囊导航与主按钮 |
| Windows | #F3F3F3 / #F9F9F9 / #0067C0 | #202020 / #191919 / #60CDFF | 8 / 6 px | Mica 晕染、1 px 顶部高光、3 px Azure 导航指标 |
| macOS | #F2F4F8 / #FFFFFF / #007AFF | #1C1F26 / #16181D / #0A84FF | 12 / 8 px | 20 px 模糊与 180% 饱和、窗口阴影、发丝分隔、System Blue 焦点 |
| iOS | #F1F6FF / #F3F7FD / #007AFF | #11192C / #0B1222 / #38BDF8 | 22 px / 胶囊 | 24 px 模糊与 190% 饱和、双层高光、流光画布与浮动 Composer |
| Android | #EEF5F0 / #F7FAF7 / #006C4C | #161D19 / #0F1512 / #6DD5A6 | 24 px / 胶囊 | 松石绿调性色容器、大触控区、柔和选中反馈 |

## 八张离线 SVG 的构图

| 主题 | 微缩场景 |
| --- | --- |
| 简约工作 | 明亮三栏编辑工作台，正文周围留白，右侧检查栏和底部输入卡明确分区 |
| CodeX | 石墨代码编辑器，文件树、编号行、红绿 Diff 和终端提示符分层 |
| Auto | 通向中心切换节点的四端设备轮廓与分层棱镜 |
| Google | 胶囊侧栏带色调选中、并列内容卡、蓝色主按钮 |
| Windows | 浅云母窗口、窗口控制图形、左侧 Azure 竖条和顶部反光 |
| macOS | 三色交通灯、半透明侧栏、清透阅读面板 |
| iOS | 冷暖流光上的前后玻璃卡片，用高光描边与浮动胶囊表达深度 |
| Android | 松石绿动态取色手机壳、表达性大圆角内容块和状态胶囊 |

画廊的封面独立于文字。标题和副标题自然换行，Auto 匹配提示另占一行。色点来自封面代表色阶。完整操作支持鼠标、键盘和触控，减少动态效果偏好会关闭过渡。

## 实测对比度

每格为已测配对中的最低相对亮度对比度。半透明侧栏使用画布色合成，iOS 的玻璃层另外复核了实际合成与弹窗边界。Auto 一行汇总可解析主题的最小值。验收范围为主题令牌与已检查的界面状态。

| 模板 | Light 文字 | Light 控件 | Dark 文字 | Dark 控件 |
| --- | ---: | ---: | ---: | ---: |
| 简约工作 | 5.14 | 3.38 | 5.25 | 3.69 |
| CodeX | 4.94 | 3.86 | 6.19 | 3.66 |
| Auto | 4.95 | 3.31 | 5.06 | 3.32 |
| Google | 5.43 | 3.45 | 5.69 | 3.58 |
| Windows | 5.23 | 3.52 | 5.86 | 3.45 |
| macOS | 5.37 | 3.34 | 5.06 | 3.32 |
| iOS | 5.37 | 3.31 | 6.54 | 3.78 |
| Android | 4.95 | 3.41 | 5.54 | 3.88 |

[WCAG 2.2 文字对比度](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [控件与状态对比度](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)

## 视觉与交互验收

1. **通用设置 → 外观 → 展开画廊**。八张封面均可独立辨认，色点与封面代表色一致。中文浅色、英文深色和窄屏检查均未见标题或 Auto 提示横向溢出。320 px 切为单列，390 px 为双列。[浅色中文](01-gallery-light-zh.jpg) · [深色英文](02-gallery-dark-en.jpg) · [390 px](05-gallery-390px-en.jpg)
2. **分类、搜索和详情**。系统分类显示六卡，搜索 Liquid Glass 只返回 iOS。键盘 Home / End 切换分类，Enter 打开详情，Escape 关闭。触控入口使用显式详情按钮及 44 px 点击区域，窄屏验收来自桌面浏览器视口。
3. **切换 Auto / 自定义主题**。Auto 在 macOS 主机正确解析为 Aqua。临时主题导入后立即可用，刷新后继续选中。从浏览器实际下载的 Auto JSON 保留 `isAuto: true`。自动化测试覆盖其他宿主映射及 JSON 无损往返。[Auto 深色工作台](03-auto-macos-dark.jpg)
4. **回到三栏工作台并打开关于页**。实测 简约 14 px、CodeX 8 px、Google 20 px、macOS 12 px、iOS 22 px、Windows 8 px、Android 24 px Composer 圆角。iOS Composer 模糊 24 px，macOS 侧栏模糊 20 px，Windows 会话选中条 3 px。设置弹窗仍使用 28 px 圆角，实测 backdrop-filter 为 none。[浏览器属性记录](runtime-evidence.json) · [Android 浅色关于页](04-about-android-light.jpg)

| 工作台 | Light | Dark |
| --- | --- | --- |
| 简约工作 | [截图](light-minimal-work.jpg) | [截图](dark-minimal-work.jpg) |
| CodeX | [截图](light-codex-style.jpg) | [截图](dark-codex-style.jpg) |
| Auto（macOS） | [截图](light-platform-auto.jpg) | [截图](dark-platform-auto.jpg) |
| Google | [截图](light-google-material.jpg) | [截图](dark-google-material.jpg) |
| macOS | [截图](light-macos-native.jpg) | [截图](dark-macos-native.jpg) |
| iOS | [截图](light-ios-glass.jpg) | [截图](dark-ios-glass.jpg) |
| Windows | [截图](light-windows-fluent.jpg) | [截图](dark-windows-fluent.jpg) |
| Android | [截图](light-android-material.jpg) | [截图](dark-android-material.jpg) |

## 实现与回退

改动收敛在发行版 UI 插件。独立封面、主题配色和局部材质各自定义。主题选择、插件注册和自定义模板通过同一个运行时注册表生效。移除遮住当前选色的 Bot Team / 关于页深色特判、统一深色封面遮罩、重复标题徽章以及按本地化标签给原生发送按钮强制着色的规则。回退点为主题改造前的 `04d52b2b`。

插件 TypeScript 检查、62 项 Vitest、插件构建、发行版 23 个 Bundle 校验和 33 项 Flutter Shell 测试通过。旧的 4 个 Flutter desktop controller / ACP 回归路径在当前分支已不存在。Flutter analyze 在未改动的 Dart 文件中报告 11 条 Flutter SDK 弃用信息。

浏览器验收运行本地 DSH 0.2.2-rc.5 和实际发行版 UI 插件。临时 profile 排除了在基线启动时异常的 dsh-mobile-plugin 及会尝试连接远程服务的 ds-harness-remote，用于离线验收。发行版配置校验仍针对完整配置。未覆盖真机 WKWebView、移动触屏设备或真实模型对话的消息渲染。

## 八个子代理的逐主题实施

三个并行子代理槽位分三批执行，统一合入同一工作树。

| 主题 | 子代理改动 |
| --- | --- |
| 简约工作 | 拉开深色次要文字和辅助文字层级，继续满足文字对比度 |
| CodeX | 给实际的首页徽章和侧栏快捷键应用等宽字，并优先使用用户设置的代码字体 |
| Auto | 导出和复制当前选项时保留 Auto，支持跨平台重新解析 |
| Google | Composer 使用色调表面，原生选择控件和按钮采用胶囊圆角 |
| Windows | 将原生添加及发送/停止控件改为 6 px 圆角，合入后通过浏览器实测 |
| macOS | 在实际工作区滚动列表应用细胶囊滚动条，保留内外滚动交接 |
| iOS | 玻璃卡片透出底色，并为降低透明度偏好提供实色表面 |
| Android | 给原生工具栏胶囊和选择器应用色调，粗指针下目标至少 44 × 44 px |
