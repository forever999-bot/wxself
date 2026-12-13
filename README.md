<img src="Youme-avatar.png" alt="Youme" width="88" align="right">

# Youme · 双人小家

猫咪主题的微信小程序。两个人可以一起记下纪念日、收藏想吃的美食，也可以用攒下的积分兑换对方准备的奶茶券。

- **我们**　记录共同回忆，给心愿清单配上照片。
- **小金库**　管理积分、商品和兑换券，抽盲盒或转动幸运转盘。
- **互动**　查看彼此的动态，玩真心话、大冒险和数字炸弹。

## 本地体验

用微信开发者工具导入仓库根目录，选择测试号或填写自己的 AppID，点击「编译」。仓库默认使用本地模拟数据，无需部署云函数。

## 开启双人同步

1. 在微信云开发中创建 `youme_homes` 集合，限制客户端直接读写。
2. 右键 `cloudfunctions/coupleService`，选择「上传并部署：云端安装依赖」。
3. 在 [miniprogram/config.js](miniprogram/config.js) 填入同一云环境的 `envId`，将 `useCloud` 设为 `true`，重新编译。

ChatLab 为可选功能。聊天数据、同步配置和加密密钥均不随仓库分发。

## 开发

前端使用微信原生 WXML、WXSS 和 JavaScript。查看[模块架构与扩展指南](docs/Architecture.md)了解页面、云函数和本地模拟服务的对应关系。猫咪素材来源见[素材清单](cat_assets/manifest.json)。

在仓库根目录使用 Node.js 22 运行测试。

```sh
node --test tests/*.test.cjs
```
