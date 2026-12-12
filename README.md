# 🎄 Christmas Tree — 3D 圣诞树祝福墙

一棵可以转着看、放大看的 3D 圣诞树。访客挑选一张卡片（圣诞老人 / 球形铃铛 / 温暖贺卡）写下祝福挂在枝叶间，点击就能放大查看；树主人有一个小后屋（管理后台）。还能申请自己的圣诞树，加入主树旁边的「群岛」。

> 纯前端 Three.js 程序化建模（无外部模型资源），Cloudflare Pages Functions + D1 + Secrets 无服务器后端。

## ✨ 功能

### 场景
- 程序化圣诞树：14 层层叠树枝 + 侧枝分叉 + 锥度枝干 + 约 15 万根实例化细针（精致模式）
- 群岛：主树旁的背景小树是别人的圣诞树，点击即可前往
- 雪夜氛围：飘雪、星空、月亮、雪人、礼物盒、灯串
- 双画质：均衡（流畅）/ 精致（AgX 电影级色调映射 + MSAA + 夜色环境光 + 高精度软阴影）

### 祝福
- 三种挂件载体：卡通圣诞老人头像牌 / 球形铃铛 / 竖版贺卡（均贴在树枝间）
- 内置 Emoji、颜文字表情包、温馨问题；署名昵称 + 可上传真实头像（D1 内容寻址去重存储）
- 🔒 仅 TA 可看：勾选后只有树主人能看到
- 点击挂件 → 镜头聚焦 + 弹窗展示完整祝福

### 用户系统
- 在页面申请自己的圣诞树（姓名 / 联系方式 / 理由）→ 通过 Resend 发邮件通知树主人
- 主管理员批准后自动生成子树：专属管理链接 + 随机密码
- 子管理员可管理自己的树（名称 / 开关 / 祝福 / 群岛可见性），但不能批准新申请
- 群岛可见性：公开（出现在群岛）/ 仅链接访问 / 需要查看密码 / 「只挂位」模式（查看跳转到外部链接）

### 管理后台 `/admin`
- 主管理员：批准申请、管理所有树、开关活动、修改树名、访客与祝福统计、祝福管理
- 子管理员：除批准申请外的一切（自己树的范围内）

## 🚀 自己部署

1. **Fork / Clone 本仓库**

2. **创建 Cloudflare 资源**
   - Pages 项目（如 `christmas-tree`）
   - D1 数据库：`wrangler d1 create christmas-tree-db`，把返回的 id 写入 `wrangler.toml`
   - 应用表结构：`wrangler d1 execute christmas-tree-db --remote --file schema.sql`

3. **配置 Secrets**（Pages 项目 → Settings → Environment Variables，或 `wrangler pages secret put`）：

   | Secret | 说明 |
   | --- | --- |
   | `ADMIN_PASSWORD` | 主管理员密码（登录 `/admin`） |
   | `RESEND_API_KEY` | Resend API Key（发送审核通知邮件） |

   > 提示：Resend 未验证发件域名时，通知邮件只能送达 Resend 账号本身的邮箱；申请记录始终保存在 D1，主管理员也可直接在后台批准。

4. **自定义域名（可选）**：推荐用同账号 Worker 反代绑定（见 `worker/`），避免 Pages 自定义域的跨账号 CNAME 限制（1014）

5. **CI（可选）**：在 GitHub 仓库 Secrets 配置 `CLOUDFLARE_API_TOKEN`（需 Pages / D1 / Workers 权限）与 `ADMIN_PASSWORD`、`RESEND_API_KEY`，push 即自动部署

## 🧱 结构

```
public/            静态站点（主页 + /admin 后台）
src/               Three.js 场景与 UI 源码（esbuild 打包）
functions/         Pages Functions（/api/*，D1）
worker/            自定义域名反代 Worker（可选）
schema.sql         D1 数据库结构
.github/workflows  自动部署流水线
```

## 🔐 安全说明

- 主管理员密码只存在于 Cloudflare Secrets，不进入代码与数据库
- 会话使用 HMAC 签名的 HttpOnly Cookie
- 所有敏感值通过 GitHub Secrets / Cloudflare Secrets 注入，仓库内不含任何密钥

## 📄 License

[AGPL-3.0](LICENSE)（GNU Affero General Public License v3.0）

本项目采用最严格的开源 copyleft 许可证：任何修改本项目的衍生作品，以及通过网络提供服务（SaaS）的形式，都必须向用户公开对应的完整源代码。第三方依赖（如 Three.js）保留其各自的原始许可。
