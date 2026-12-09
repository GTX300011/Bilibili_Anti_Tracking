# Bilibili 去跟踪参数（Bilibili Anti Tracking）

打开 B 站时自动把地址里的跟踪参数（`spm_id_from`、`trackid`、`vd_source`、`share_*` …）
清掉：地址栏、站内路由、链接点击、`window.open` 全覆盖，不影响正常播放和站内跳转。

- 脚本源码：[`Bilibili_Anti_Tracking.user.js`](./Bilibili_Anti_Tracking.user.js)
- 直接安装（GitHub）：<https://raw.githubusercontent.com/GTX300011/Bilibili_Anti_Tracking/main/Bilibili_Anti_Tracking.user.js>
- Greasy Fork：<https://greasyfork.org/zh-CN/scripts/609718>
- ScriptCat：<https://scriptcat.org/zh-CN/script-show-page/9511>
- 仓库：<https://github.com/GTX300011/Bilibili_Anti_Tracking>

## 效果

| 清理前 | 清理后 |
| --- | --- |
| `https://www.bilibili.com/?spm_id_from=333.788.0.0` | `https://www.bilibili.com/` |
| `https://www.bilibili.com/video/BV1srKCzEpMm/?trackid=web_pegasus_0.router-web-pegasus-2479516-gfii4.1796714605215.415&spm_id_from=333.1007.tianma.1-2-2.click` | `https://www.bilibili.com/video/BV1srKCzEpMm/` |
| `.../video/BV1x?buvid=…&share_source=COPY&share_medium=android&unique_k=…&timestamp=…` | `.../video/BV1x` |
| `.../video/BV1?spm_id_from=333.1&p=2&t=30` | `.../video/BV1?p=2&t=30` |

## 处理方式

| 场景 | 处理方式 |
| --- | --- |
| 打开带跟踪参数的页面 | `document-start` 阶段用 `history.replaceState` 立即清掉，地址栏不留痕 |
| 点卡片/推荐位（站内路由） | 包装 `history.pushState` / `replaceState`，写进地址栏之前就改干净 |
| 点 `<a>` 链接（含中键、Ctrl 点击、键盘 Enter） | capture 阶段只改 `href`，不 `preventDefault`、不改 `target` |
| 站点 JS 调 `window.open` | 链式包装，只清理第一个参数，其余行为原样透传 |
| 悬停 / 聚焦链接 | 顺手清掉 `href` 里的参数，状态栏预览也是干净地址 |
| 页面渲染完 | 空闲时扫一遍 `<a>`，把带参数的链接统一清理 |

永久保留的功能参数：`p`（分 P）、`t`（播放进度）、`bvid` / `aid` / `cid` / `mid`、
`page` / `page_size`、`keyword` / `search_type` / `order`、`tab`、`type`、`oid` 等。

## 会去掉的参数

- `spm` 系列：`spm_id_from`、`spmid`、`spm_id`、`spm`
- 来源/追踪：`from_source`、`from_spmid`、`from_module`、`trackid`、`track_id`、`unique_k`、`bcut_source`
- 推荐位：`vd_source`、`msource`、`csource`、`bsource`、`bbiz`
- 分享：`share_source`、`share_medium`、`share_plat`、`share_session_id`、`share_tag`、`share_from`、`share_times`、`share_id`、`share_origin`
- 设备指纹：`buvid`、`buvid3`、`buvid4`、`buvid_fp`、`b_nut`、`b_lsid`、`_uuid`、`bbid`、`plat_id`、`is_story_h5`
- 其它：`seid`、`session_id`、`timestamp`、`hot_rank`、`live_from`

按前缀匹配的规则（`spm`、`share_`、`buvid`、`bcut_`、`from_spmid`、`trackid`、`track_`、`vd_source`）
是为了应对 B 站以后新加同类参数。想增删规则，改脚本顶部的 `TRACKING_EXACT` / `TRACKING_PREFIX` / `KEEP_PARAMS` 即可。

## 和其它 B 站脚本共存

同时装「[原页面打开（增强版）](https://greasyfork.org/zh-CN/scripts/609689)」之类改 B 站行为的脚本也没问题：

- 不 `preventDefault`，不碰 `target`，不调 `location.assign` —— 只管 URL 参数。
- `history.pushState` / `replaceState`、`window.open` 都是**链式包装**：调用之前先保存原实现，
  别的脚本先包装就先调用它、后包装就包在外层，谁先加载都不冲突。
- 支持 Shadow DOM、深层嵌套链接（用 `composedPath()` 找 `<a>`）。

## 安装

1. 装好 Tampermonkey / Violentmonkey。
2. 打开 Greasy Fork 页面点「安装此脚本」，或把 `.user.js` 全文粘进「添加新脚本」。
3. 刷新 B 站页面即可；不需要重启浏览器。

## 已知限制

- 跨域 iframe（广告、部分第三方播放器）里的链接脚本注入不进去，那里面的参数清不到。
- B 站若用 `location.assign()` / `location.href =` 直接跳转，跳转瞬间地址栏仍会带参数，
  但新页面在 `document-start` 就会清掉，最终地址栏是干净的。
- 站点接口本身收到的埋点参数不受影响（脚本只处理地址栏和导航 URL），所以不会弄坏播放、登录、投币等功能。

## 测试

```bash
node --test test/clean-url.test.mjs
```

## License

MIT
