# Youme 模块架构与扩展指南

![Youme 架构图](Youme-architecture.svg)

## 从界面追踪一次操作

以钱包上架商品为例，`miniprogram/pages/wallet/goods.js` 的 `submitGoods` 校验表单，借助 `pages/panel-state.js` 的 `submit` 管理提交状态，经 `utils/service.js` 调用 `addGoods`。成功结果通过 `app.js` 同步缓存。首页读取由 `utils/page.js` 的 `loadHomeSWR` 负责。

- 云端入口为 `cloudfunctions/coupleService/index.js`。`runtime.js` 初始化 SDK，`homes.js` 在事务中重读文档并核实成员和伴侣，调用 `actions/wallet.js` 后统一提交变更。`defaults.js` 管理初始数据和迁移。
- 本地入口为 `miniprogram/utils/mockDb.js`。`mock/store.js` 管理角色、示例数据和持久化，`mock/actions/wallet.js` 执行对应操作。调试存储与云数据库独立。
- 绑定由云端 `homes.js` 单独处理。本地绑定走 `mock/actions/profile.js`。ChatLab 授权、解密和同步在云端 `chatlab.js`，本地只模拟同步状态。游戏增量查询继续走 `getHome` 的 `mode: 'game'`。

## 按需求定位文件

云端目录为 `cloudfunctions/coupleService/actions/`，本地目录为 `miniprogram/utils/mock/actions/`。下表中的前端路径相对于 `miniprogram/`。

| 功能 | 两端处理文件 | 前端位置 |
| --- | --- | --- |
| 个人资料、主题、解绑 | profile.js | pages/mine |
| 纪念日、回忆 | memories.js | pages/home/panel.js |
| 积分、商品 | wallet.js | pages/wallet/score.js、goods.js |
| 盲盒与转盘 | blindBox.js | pages/wallet/wheel.js |
| 券的使用和确认 | coupons.js | pages/wallet/coupons.js、pages/notify |
| 通知 | notifications.js | pages/notify |
| 双人游戏 | games.js | subpackages/games/truth.js、duels.js |

钱包和游戏各自的 `index.js` 负责面板注册、生命周期和共享状态。游戏分包的 `dice.js` 负责本地骰子，`storageKeys.js` 集中定义存储键。主包不要直接引入游戏题库。

## 增加一个业务操作

1. 先确定唯一的操作名、请求字段和成功及失败返回值。已有业务直接在对应文件中导出处理函数。
2. 云端处理函数按顺序接收 `doc, role, other, payload, patch, pushNotify, today`。变更要同时反映到返回文档和 `patch`，通知使用 `pushNotify`。事务可能重试，避免在处理函数里执行外部发送。
3. 本地处理函数按顺序接收 `doc, role, other, payload, pushNotify, today`，直接更新内存文档。先完成校验，避免失败时留下部分变更。
4. 新建业务文件时，在两端各自的 `actions.js` 顶部显式引入并合并导出。注册测试会检查漏注册、重名和两端操作名差异。
5. 页面用 `service.call(action, payload)` 调用。若拆出新的面板方法文件，在面板入口顶部引入，再合并进 `registerPanel`，保持 WXML 的方法名唯一。
6. 在项目根目录运行 `node --test tests/*.test.cjs`。新功能还需验证两端结果和异常分支。微信开发者工具中重新编译，进入对应面板检查实际渲染和交互。

云函数与小程序分开打包。部署时需包含整个 coupleService 目录中的运行模块。线上发布前分别验证云端和客户端版本兼容性。
