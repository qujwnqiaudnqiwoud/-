# 企业年报分析网站

这是一个面向“导入企业年报后自动分析”的中文网站，前端使用 React + ECharts，后端使用 Node.js，当前支持上传 PDF / TXT / Markdown 年报文本后生成统一分析报告，并导出 Markdown / HTML。

## 当前能力

- 导入企业年报原文后自动分析，而不是手动录入财务指标
- 支持上传 PDF、TXT、Markdown 年报文件
- 自动提取年报正文中的关键财务线索，生成经营概览、盈利能力、现金流与偿债、风险与展望、综合判断五类结果
- 将各类分析结果汇总为统一报告
- 支持导出 Markdown 和 HTML 报告
- 可接入外部大模型 API 做更深入的长文本分析

## 本地运行

```powershell
npm.cmd install
npm.cmd run build
node server.js
```

浏览器打开 `http://localhost:3000`

如果 `3000` 已被占用，也可以这样运行：

```powershell
$env:PORT=3001
node server.js
```

## 公网部署

推荐使用 Render 部署这个项目。原因是它官方支持 Node/Express 类 Web Service，并要求应用监听 `0.0.0.0` 和指定端口；当前项目已经准备好了 `Dockerfile` 和 `render.yaml`，适合直接部署。

参考文档：

- [Render Web Services](https://render.com/docs/web-services)
- [Render Deploys](https://render.com/docs/deploys/)

### 最短部署步骤

1. 把这个项目推送到 GitHub 仓库
2. 登录 Render
3. 选择 `New +` -> `Blueprint`
4. 连接你的 GitHub 仓库
5. Render 会自动识别根目录下的 `render.yaml`
6. 点击创建服务，等待首次构建完成
7. 构建完成后，你会拿到一个 `onrender.com` 公网地址

### 当前已准备好的部署文件

- [Dockerfile](C:\Users\36153\Documents\New%20project\Dockerfile)
- [render.yaml](C:\Users\36153\Documents\New%20project\render.yaml)
- [.dockerignore](C:\Users\36153\Documents\New%20project\.dockerignore)

## 外部 API 接入

如果你配置了外部模型接口，系统会把解析后的年报文本摘要与提取指标发给外部接口继续分析；如果未配置，则使用本地规则分析引擎。

### 建议的外部接口返回结构

```json
{
  "summary": "公司整体经营稳健，建议关注行业需求与现金流质量。",
  "scorecards": [
    { "label": "营业收入", "value": "1738亿元", "tone": "good" }
  ],
  "sections": [
    { "title": "盈利能力", "body": "毛利率和 ROE 维持高位，盈利能力较强。" }
  ],
  "modules": [
    {
      "key": "profitability",
      "title": "盈利能力",
      "score": 86,
      "summary": "盈利能力较强",
      "points": ["毛利率维持高位", "净资产收益率表现优秀"]
    }
  ],
  "report": {
    "title": "企业年报分析汇总报告",
    "executiveSummary": "这是汇总摘要",
    "recommendations": ["继续跟踪行业景气度"]
  }
}
```
