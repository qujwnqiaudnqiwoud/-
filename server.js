const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");
const pdfParse = require("pdf-parse");

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");

const runtimeConfig = {
  provider: process.env.DEFAULT_API_PROVIDER || "deepseek",
  externalApiUrl: process.env.DEFAULT_EXTERNAL_API_URL || "",
  apiKey: process.env.DEFAULT_API_KEY || ""
};

const sampleDatabase = {
  "600519.SH": {
    company: "贵州茅台",
    industry: "白酒",
    years: ["2021", "2022", "2023", "2024"],
    revenue: [1094, 1276, 1506, 1738],
    netProfit: [524, 627, 747, 812],
    grossMargin: [91.2, 91.7, 92.0, 91.8],
    roe: [29.8, 31.2, 34.1, 33.5],
    cashFlow: [641, 668, 721, 758],
    liabilitiesRatio: [18.1, 17.9, 18.7, 19.2],
    quarters: ["2023Q1", "2023Q2", "2023Q3", "2023Q4", "2024Q1", "2024Q2", "2024Q3", "2024Q4"],
    quarterlyRevenue: [387, 646, 1035, 1506, 457, 781, 1180, 1738],
    quarterlyNetProfit: [207, 359, 528, 747, 240, 416, 612, 812],
    quarterlyGrossMargin: [91.5, 91.8, 92.1, 92.0, 91.4, 91.7, 91.9, 91.8],
    quarterlyLiabilitiesRatio: [18.9, 18.6, 18.4, 18.7, 18.8, 19.1, 19.0, 19.2]
  },
  "000858.SZ": {
    company: "五粮液",
    industry: "白酒",
    years: ["2021", "2022", "2023", "2024"],
    revenue: [662, 739, 832, 901],
    netProfit: [233, 266, 302, 327],
    grossMargin: [75.4, 76.1, 76.8, 77.2],
    roe: [24.8, 25.7, 26.3, 26.8],
    cashFlow: [221, 236, 248, 267],
    liabilitiesRatio: [24.4, 23.8, 23.3, 22.7],
    quarters: ["2023Q1", "2023Q2", "2023Q3", "2023Q4", "2024Q1", "2024Q2", "2024Q3", "2024Q4"],
    quarterlyRevenue: [311, 529, 651, 832, 348, 581, 716, 901],
    quarterlyNetProfit: [125, 176, 232, 302, 137, 195, 254, 327],
    quarterlyGrossMargin: [76.0, 76.3, 76.6, 76.8, 76.5, 76.9, 77.1, 77.2],
    quarterlyLiabilitiesRatio: [23.9, 23.7, 23.5, 23.3, 23.1, 22.9, 22.8, 22.7]
  },
  AAPL: {
    company: "Apple",
    industry: "消费电子",
    years: ["2021", "2022", "2023", "2024"],
    revenue: [3658, 3943, 3833, 3910],
    netProfit: [946, 998, 970, 1012],
    grossMargin: [41.8, 43.3, 44.1, 44.6],
    roe: [147.4, 154.2, 161.1, 159.8],
    cashFlow: [1040, 1222, 1105, 1183],
    liabilitiesRatio: [83.4, 81.8, 80.2, 79.6],
    quarters: ["2023Q1", "2023Q2", "2023Q3", "2023Q4", "2024Q1", "2024Q2", "2024Q3", "2024Q4"],
    quarterlyRevenue: [948, 1172, 2140, 3833, 907, 1196, 2234, 3910],
    quarterlyNetProfit: [241, 282, 478, 970, 236, 306, 511, 1012],
    quarterlyGrossMargin: [43.1, 43.5, 44.0, 44.1, 43.8, 44.2, 44.5, 44.6],
    quarterlyLiabilitiesRatio: [81.4, 80.9, 80.5, 80.2, 80.0, 79.9, 79.8, 79.6]
  }
};

const comparisonMetricMap = {
  revenue: { label: "营业收入", annualKey: "revenue", quarterKey: "quarterlyRevenue", unit: "亿元" },
  netProfit: { label: "净利润", annualKey: "netProfit", quarterKey: "quarterlyNetProfit", unit: "亿元" },
  grossMargin: { label: "毛利率", annualKey: "grossMargin", quarterKey: "quarterlyGrossMargin", unit: "%" },
  liabilitiesRatio: { label: "资产负债率", annualKey: "liabilitiesRatio", quarterKey: "quarterlyLiabilitiesRatio", unit: "%" }
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function sendText(res, statusCode, text, contentType) {
  res.writeHead(statusCode, { "Content-Type": contentType });
  res.end(text);
}

function sendFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const typeMap = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg"
  };

  fs.readFile(filePath, (err, data) => {
    if (err) {
      sendJson(res, 404, { error: "文件不存在" });
      return;
    }
    res.writeHead(200, { "Content-Type": typeMap[ext] || "application/octet-stream" });
    res.end(data);
  });
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 25 * 1024 * 1024) {
        reject(new Error("请求体过大，请上传更小的文件"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(new Error("请求体不是合法 JSON"));
      }
    });
    req.on("error", reject);
  });
}

function decodeChineseText(input) {
  return String(input || "").replace(/\u0000/g, "").replace(/\s+/g, " ").trim();
}

function stripMarkdown(value) {
  return String(value || "").replace(/[#>*`-]/g, "").trim();
}

function toParagraphs(text) {
  return decodeChineseText(text)
    .split(/(?<=[。；!?])/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function clampScore(value) {
  return Math.max(30, Math.min(95, Math.round(value)));
}

function normalizeNumber(raw, unit = "") {
  if (raw == null || raw === "") return null;
  const numeric = Number(String(raw).replace(/,/g, ""));
  if (!Number.isFinite(numeric)) return null;
  if (unit.includes("万亿")) return numeric * 10000;
  if (unit.includes("亿元") || unit === "亿") return numeric;
  if (unit.includes("万元")) return numeric / 10000;
  if (unit === "元" || unit.includes("元")) return numeric / 100000000;
  if (unit.includes("%")) return numeric;
  return numeric;
}

function formatMetric(raw, unit) {
  if (raw == null) return "未识别";
  return `${raw}${unit || ""}`;
}

function extractMetric(text, label, patterns, unitHint = "") {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const raw = match[1];
      const unit = match[2] || unitHint;
      return { label, rawValue: raw, unit, normalizedValue: normalizeNumber(raw, unit) };
    }
  }
  return { label, rawValue: null, unit: unitHint, normalizedValue: null };
}

function findExcerpt(text, keywordGroups, fallback, maxLength = 140) {
  const paragraphs = toParagraphs(text);
  for (const group of keywordGroups) {
    const found = paragraphs.find((paragraph) => group.every((keyword) => paragraph.includes(keyword)));
    if (found) return found.slice(0, maxLength);
  }
  return fallback;
}

function detectCompanyName(text, fileName) {
  const cleanedFileName = path.basename(fileName || "", path.extname(fileName || ""));
  const fileGuess = cleanedFileName.replace(/20\d{2}.*/, "").replace(/年度报告|年报|全文|摘要/g, "").trim();
  const companyMatch = text.match(/公司(?:名称|全称)[：: ]{0,3}([^\n。；;]{2,40})/);
  return stripMarkdown(companyMatch?.[1] || fileGuess || "上传企业");
}

function detectReportYear(text, fileName) {
  const match = text.match(/(20\d{2})年(?:年度)?报告/);
  const fileMatch = String(fileName || "").match(/(20\d{2})/);
  return match?.[1] || fileMatch?.[1] || "最新年度";
}

function extractAnnualReportPayload(uploadedReport) {
  if (!uploadedReport?.contentBase64) throw new Error("未检测到年报文件内容");
  const ext = path.extname(uploadedReport.fileName || "").toLowerCase();
  const buffer = Buffer.from(uploadedReport.contentBase64, "base64");
  return { ext, buffer };
}

async function parseAnnualReport(uploadedReport) {
  const { ext, buffer } = extractAnnualReportPayload(uploadedReport);
  if (ext === ".pdf") {
    const result = await pdfParse(buffer);
    return { text: decodeChineseText(result.text), pages: result.numpages || 0 };
  }
  if (ext === ".txt" || ext === ".md") {
    return { text: decodeChineseText(buffer.toString("utf8")), pages: 1 };
  }
  throw new Error("当前仅支持上传 PDF、TXT、Markdown 年报文件");
}

function buildSampleAnalysis(record, options = {}) {
  const latestIndex = record.years.length - 1;
  const revenueGrowth = (((record.revenue[latestIndex] - record.revenue[latestIndex - 1]) / record.revenue[latestIndex - 1]) * 100).toFixed(1);
  const profitGrowth = (((record.netProfit[latestIndex] - record.netProfit[latestIndex - 1]) / record.netProfit[latestIndex - 1]) * 100).toFixed(1);
  const safeDebt = record.liabilitiesRatio[latestIndex] < 60;
  const prompt = options.prompt || "请综合分析企业财务状况与估值合理性。";

  const modules = [
    {
      key: "profitability",
      title: "盈利能力",
      score: clampScore(record.roe[latestIndex] * 2.4),
      summary: `${record.company}最新 ROE 为 ${record.roe[latestIndex]}%，最新毛利率为 ${record.grossMargin[latestIndex]}%，盈利水平保持强势。`,
      points: [
        `净利润同比增长 ${profitGrowth}%`,
        `毛利率维持在 ${record.grossMargin[latestIndex]}%`,
        safeDebt ? "杠杆水平温和，有助于利润稳定兑现" : "杠杆水平偏高，需要关注利息与偿债压力"
      ]
    },
    {
      key: "growth",
      title: "成长质量",
      score: clampScore(Number(revenueGrowth) * 4.6),
      summary: `营收同比增长 ${revenueGrowth}%，经营现金流为 ${record.cashFlow[latestIndex]}，增长与现金回笼相对匹配。`,
      points: [
        `营收规模从 ${record.revenue[0]} 增长到 ${record.revenue[latestIndex]}`,
        "增长趋势延续性较好",
        "建议继续观察高基数下的增速韧性"
      ]
    },
    {
      key: "risk",
      title: "风险与估值",
      score: safeDebt ? 80 : 62,
      summary: `资产负债率 ${record.liabilitiesRatio[latestIndex]}%，整体风险水平${safeDebt ? "可控" : "偏高"}。`,
      points: [
        safeDebt ? "资本结构健康" : "偿债与现金流压力需要重点观察",
        "估值应结合行业地位与利润兑现能力交叉判断",
        prompt
      ]
    }
  ];

  return {
    sourceType: "sample-financials",
    summary: `${record.company}近四年营收、利润和现金流总体呈上行趋势，样例分析认为公司具备较强盈利能力与较好的经营质量。`,
    scorecards: [
      { label: "营收同比", value: `${revenueGrowth}%`, tone: Number(revenueGrowth) >= 10 ? "good" : "neutral" },
      { label: "净利同比", value: `${profitGrowth}%`, tone: Number(profitGrowth) >= 8 ? "good" : "neutral" },
      { label: "毛利率", value: `${record.grossMargin[latestIndex]}%`, tone: "good" },
      { label: "资产负债率", value: `${record.liabilitiesRatio[latestIndex]}%`, tone: safeDebt ? "good" : "warn" }
    ],
    sections: [
      { title: "盈利能力", body: modules[0].summary },
      { title: "成长质量", body: modules[1].summary },
      { title: "风险观察", body: modules[2].summary },
      { title: "估值结论", body: "当前更适合结合行业可比估值与未来利润增长兑现度进行综合定价判断。" }
    ],
    modules,
    report: {
      title: `${record.company}财务分析汇总报告`,
      executiveSummary: `${record.company}在样例财务数据下呈现出收入增长、利润扩张和现金流相互验证的特征，整体经营质量较优。`,
      highlights: modules.map((module) => module.summary),
      recommendations: [
        "继续跟踪营收增速与净利润兑现是否同步。",
        "关注经营现金流与利润增速之间的匹配程度。",
        "估值判断需结合行业景气、竞争格局和未来增速预期。"
      ]
    }
  };
}

function buildAnnualReportAnalysis(reportText, uploadedReport, options = {}) {
  const company = detectCompanyName(reportText, uploadedReport.fileName);
  const reportYear = detectReportYear(reportText, uploadedReport.fileName);
  const revenue = extractMetric(reportText, "营业收入", [
    /营业收入[^0-9]{0,20}([0-9][0-9,.\uFF0C]{0,20})\s*(万亿|亿元|亿|万元|元)/,
    /实现营业收入[^0-9]{0,20}([0-9][0-9,.\uFF0C]{0,20})\s*(万亿|亿元|亿|万元|元)/
  ]);
  const netProfit = extractMetric(reportText, "归母净利润", [
    /归属于上市公司股东的净利润[^0-9]{0,20}([0-9][0-9,.\uFF0C]{0,20})\s*(万亿|亿元|亿|万元|元)/,
    /净利润[^0-9]{0,20}([0-9][0-9,.\uFF0C]{0,20})\s*(万亿|亿元|亿|万元|元)/
  ]);
  const cashFlow = extractMetric(reportText, "经营现金流", [
    /经营活动产生的现金流量净额[^0-9]{0,20}([0-9][0-9,.\uFF0C]{0,20})\s*(万亿|亿元|亿|万元|元)/
  ]);
  const grossMargin = extractMetric(reportText, "毛利率", [
    /毛利率[^0-9]{0,12}([0-9][0-9,.]{0,8})\s*(%)/,
    /销售毛利率[^0-9]{0,12}([0-9][0-9,.]{0,8})\s*(%)/
  ], "%");
  const roe = extractMetric(reportText, "净资产收益率", [
    /净资产收益率[^0-9]{0,12}([0-9][0-9,.]{0,8})\s*(%)/,
    /ROE[^0-9]{0,12}([0-9][0-9,.]{0,8})\s*(%)/
  ], "%");
  const liabilitiesRatio = extractMetric(reportText, "资产负债率", [
    /资产负债率[^0-9]{0,12}([0-9][0-9,.]{0,8})\s*(%)/
  ], "%");

  const metrics = { revenue, netProfit, cashFlow, grossMargin, roe, liabilitiesRatio };
  const excerptOperation = findExcerpt(
    reportText,
    [["经营", "分析"], ["主营业务"], ["核心竞争力"]],
    "年报中已提及公司的主营业务与经营情况，建议结合管理层讨论与分析章节继续复核增长驱动。"
  );
  const excerptRisk = findExcerpt(
    reportText,
    [["风险"], ["不确定性"], ["挑战"]],
    "风险章节未明显提取到完整表述，建议继续关注行业竞争、需求波动和原材料价格等变量。"
  );

  const profitabilityScore = clampScore((roe.normalizedValue || 18) * 3 + (grossMargin.normalizedValue || 20));
  const growthScore = clampScore((revenue.normalizedValue || 15) * 1.2 + (netProfit.normalizedValue || 12) * 1.4);
  const cashScore = clampScore((cashFlow.normalizedValue || 10) * 1.5);
  const debtScore = clampScore(100 - (liabilitiesRatio.normalizedValue || 45));
  const valuationScore = clampScore((profitabilityScore + growthScore) / 2 - 6);
  const riskScore = clampScore((debtScore + cashScore) / 2);

  const modules = [
    {
      key: "business",
      title: "经营概览",
      score: growthScore,
      summary: `${company}${reportYear}年年报显示，公司经营重点围绕主营业务推进，报告文本提及的经营主线为：${excerptOperation}`,
      points: [
        `营业收入：${formatMetric(revenue.rawValue, revenue.unit)}`,
        `归母净利润：${formatMetric(netProfit.rawValue, netProfit.unit)}`,
        "建议重点对照管理层讨论与分析、主营业务分部及产品结构章节。"
      ]
    },
    {
      key: "profitability",
      title: "盈利能力",
      score: profitabilityScore,
      summary: `从年报提取信息看，毛利率为 ${formatMetric(grossMargin.rawValue, grossMargin.unit)}，净资产收益率为 ${formatMetric(roe.rawValue, roe.unit)}，盈利质量处于${profitabilityScore >= 75 ? "较强" : "中等"}区间。`,
      points: [
        grossMargin.rawValue ? "公司具备一定产品议价能力或成本控制能力。" : "年报中未成功提取毛利率，建议人工核对财务摘要表。",
        roe.rawValue ? "ROE 可作为股东回报能力的关键参考。" : "建议补充核验净资产收益率数据。",
        "需结合非经常性损益与费用率变化判断利润质量。"
      ]
    },
    {
      key: "cash-debt",
      title: "现金流与偿债",
      score: Math.round((cashScore + debtScore) / 2),
      summary: `经营现金流为 ${formatMetric(cashFlow.rawValue, cashFlow.unit)}，资产负债率为 ${formatMetric(liabilitiesRatio.rawValue, liabilitiesRatio.unit)}，整体偿债与现金保障水平${debtScore >= 70 ? "偏稳健" : "需继续观察"}。`,
      points: [
        cashFlow.rawValue ? "经营现金流可用于验证利润兑现质量。" : "未识别到经营现金流净额，建议复核现金流量表。",
        liabilitiesRatio.rawValue ? "资产负债率可反映杠杆水平与偿债压力。" : "未识别到资产负债率，建议从资产负债表摘要提取。",
        "建议继续比较利润增速与现金流增速是否匹配。"
      ]
    },
    {
      key: "risk",
      title: "风险与展望",
      score: riskScore,
      summary: `从风险章节提取的重点信息为：${excerptRisk}`,
      points: [
        "年报风险章节通常反映行业、监管、成本、市场竞争和技术迭代等不确定性。",
        "建议将风险提示与后续季度经营数据联动跟踪。",
        options.prompt || "可结合你的补充要求，进一步聚焦估值与经营风险。"
      ]
    },
    {
      key: "valuation",
      title: "综合判断",
      score: valuationScore,
      summary: `${company}${reportYear}年年报可支持形成“经营质量 + 盈利能力 + 现金流匹配 + 风险提示”四维研判框架，当前更适合做中长期基本面跟踪。`,
      points: [
        "估值判断不能仅看年报单点数据，还需结合行业景气度与未来增长预期。",
        "若后续接入外部大模型 API，可进一步生成更长篇幅的投研风格结论。",
        "当前版本适合先做年报导入后的快速研判与结果归档。"
      ]
    }
  ];

  return {
    sourceType: "annual-report",
    summary: `${company}${reportYear}年年报已完成文本提取和初步分析。当前结果基于年报正文中的关键财务指标与章节描述生成，适合用于快速阅读、初筛和形成统一汇总报告。`,
    scorecards: [
      { label: "营业收入", value: formatMetric(revenue.rawValue, revenue.unit), tone: revenue.rawValue ? "good" : "neutral" },
      { label: "归母净利润", value: formatMetric(netProfit.rawValue, netProfit.unit), tone: netProfit.rawValue ? "good" : "neutral" },
      { label: "经营现金流", value: formatMetric(cashFlow.rawValue, cashFlow.unit), tone: cashFlow.rawValue ? "good" : "neutral" },
      { label: "资产负债率", value: formatMetric(liabilitiesRatio.rawValue, liabilitiesRatio.unit), tone: liabilitiesRatio.normalizedValue > 65 ? "warn" : "good" }
    ],
    sections: modules.map((module) => ({ title: module.title, body: module.summary })),
    modules,
    extractedMetrics: Object.values(metrics),
    report: {
      title: `${company}${reportYear}年报分析汇总报告`,
      executiveSummary: `${company}${reportYear}年报已完成自动解析。系统从年报正文中提取了收入、利润、现金流、毛利率、ROE、资产负债率等关键线索，并生成了经营概览、盈利能力、现金流与偿债、风险与展望、综合判断五类结果。`,
      highlights: modules.map((module) => `${module.title}：${module.summary}`),
      recommendations: [
        "对照财务报表摘要表，复核已提取到的收入、利润和现金流指标。",
        "阅读管理层讨论与分析章节，验证经营主线与风险提示是否与自动分析一致。",
        "若需要更深度研判，可继续接入外部大模型 API，对整份年报做章节级分析。"
      ]
    },
    meta: {
      company,
      reportYear,
      fileName: uploadedReport.fileName,
      pages: uploadedReport.pages || 0,
      excerptOperation,
      excerptRisk
    }
  };
}

function buildReportMarkdown(financials, analysis) {
  const lines = [
    `# ${analysis.report?.title || "企业年报分析报告"}`,
    "",
    "## 一、执行摘要",
    analysis.report?.executiveSummary || analysis.summary,
    "",
    "## 二、关键指标",
    ...(analysis.scorecards || []).map((item) => `- ${item.label}：${item.value}`),
    "",
    "## 三、各类分析结果汇总",
    ...(analysis.modules || []).flatMap((module) => [`### ${module.title}`, module.summary, ...(module.points || []).map((point) => `- ${point}`), ""]),
    "## 四、建议动作",
    ...(analysis.report?.recommendations || []).map((item) => `- ${item}`),
    "",
    "## 五、数据来源",
    financials?.sourceLabel || "系统样例数据"
  ];
  return lines.join("\n");
}

function buildReportHtml(financials, analysis) {
  const moduleHtml = (analysis.modules || [])
    .map(
      (module) => `
        <section style="margin-bottom:24px;padding:18px;border-radius:18px;background:#111827;color:#e5eefc;border:1px solid rgba(148,163,184,.12)">
          <h3 style="margin:0 0 10px;font-size:20px">${module.title}</h3>
          <p style="margin:0 0 12px;line-height:1.8;color:#bfd0ea">${module.summary}</p>
          <ul style="margin:0;padding-left:18px;color:#d8e3f3;line-height:1.8">
            ${(module.points || []).map((point) => `<li>${point}</li>`).join("")}
          </ul>
        </section>
      `
    )
    .join("");

  return `
    <!DOCTYPE html>
    <html lang="zh-CN">
      <head>
        <meta charset="UTF-8" />
        <title>${analysis.report?.title || "企业年报分析报告"}</title>
      </head>
      <body style="margin:0;padding:32px;background:#090b10;font-family:'Microsoft YaHei UI',sans-serif;color:#eef4ff">
        <main style="max-width:980px;margin:0 auto">
          <section style="padding:28px;border-radius:24px;background:linear-gradient(135deg,#163866,#0b8d77);margin-bottom:24px">
            <h1 style="margin:0 0 12px;font-size:32px">${analysis.report?.title || "企业年报分析报告"}</h1>
            <p style="margin:0;line-height:1.85;color:#e8f4ff">${analysis.report?.executiveSummary || analysis.summary}</p>
          </section>
          <section style="padding:22px;border-radius:22px;background:#0f1623;border:1px solid rgba(148,163,184,.12);margin-bottom:24px">
            <h2 style="margin:0 0 16px">关键指标</h2>
            <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">
              ${(analysis.scorecards || [])
                .map(
                  (item) => `
                    <div style="padding:14px 16px;border-radius:16px;background:#111827">
                      <div style="font-size:13px;color:#8fa3c0">${item.label}</div>
                      <div style="margin-top:8px;font-size:24px;font-weight:700">${item.value}</div>
                    </div>
                  `
                )
                .join("")}
            </div>
          </section>
          ${moduleHtml}
          <section style="padding:22px;border-radius:22px;background:#0f1623;border:1px solid rgba(148,163,184,.12)">
            <h2 style="margin:0 0 12px">建议动作</h2>
            <ul style="margin:0;padding-left:18px;line-height:1.85;color:#d7e4f5">
              ${(analysis.report?.recommendations || []).map((item) => `<li>${item}</li>`).join("")}
            </ul>
            <p style="margin-top:18px;color:#8fa3c0">数据来源：${financials?.sourceLabel || "系统样例数据"}</p>
          </section>
        </main>
      </body>
    </html>
  `;
}

function computeChange(current, previous) {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) return null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

function buildComparisonData() {
  return Object.entries(sampleDatabase).map(([ticker, record]) => {
    const latestAnnualIndex = record.years.length - 1;
    const latestQuarterIndex = record.quarters.length - 1;
    const latestQuarterRevenue = record.quarterlyRevenue[latestQuarterIndex];
    const prevQuarterRevenue = record.quarterlyRevenue[latestQuarterIndex - 1];
    const sameQuarterPrevYearRevenue = record.quarterlyRevenue[latestQuarterIndex - 4];
    const latestQuarterProfit = record.quarterlyNetProfit[latestQuarterIndex];
    const prevQuarterProfit = record.quarterlyNetProfit[latestQuarterIndex - 1];
    const sameQuarterPrevYearProfit = record.quarterlyNetProfit[latestQuarterIndex - 4];

    return {
      ticker,
      company: record.company,
      industry: record.industry,
      annual: {
        year: record.years[latestAnnualIndex],
        revenue: record.revenue[latestAnnualIndex],
        netProfit: record.netProfit[latestAnnualIndex],
        grossMargin: record.grossMargin[latestAnnualIndex],
        liabilitiesRatio: record.liabilitiesRatio[latestAnnualIndex],
        revenueYoY: computeChange(record.revenue[latestAnnualIndex], record.revenue[latestAnnualIndex - 1]),
        netProfitYoY: computeChange(record.netProfit[latestAnnualIndex], record.netProfit[latestAnnualIndex - 1])
      },
      quarter: {
        quarter: record.quarters[latestQuarterIndex],
        revenue: latestQuarterRevenue,
        netProfit: latestQuarterProfit,
        grossMargin: record.quarterlyGrossMargin[latestQuarterIndex],
        liabilitiesRatio: record.quarterlyLiabilitiesRatio[latestQuarterIndex],
        revenueYoY: computeChange(latestQuarterRevenue, sameQuarterPrevYearRevenue),
        revenueQoQ: computeChange(latestQuarterRevenue, prevQuarterRevenue),
        netProfitYoY: computeChange(latestQuarterProfit, sameQuarterPrevYearProfit),
        netProfitQoQ: computeChange(latestQuarterProfit, prevQuarterProfit),
        grossMarginYoY: computeChange(record.quarterlyGrossMargin[latestQuarterIndex], record.quarterlyGrossMargin[latestQuarterIndex - 4]),
        grossMarginQoQ: computeChange(record.quarterlyGrossMargin[latestQuarterIndex], record.quarterlyGrossMargin[latestQuarterIndex - 1]),
        liabilitiesRatioYoY: computeChange(record.quarterlyLiabilitiesRatio[latestQuarterIndex], record.quarterlyLiabilitiesRatio[latestQuarterIndex - 4]),
        liabilitiesRatioQoQ: computeChange(record.quarterlyLiabilitiesRatio[latestQuarterIndex], record.quarterlyLiabilitiesRatio[latestQuarterIndex - 1])
      },
      trend: {
        quarters: record.quarters,
        revenue: record.quarterlyRevenue,
        netProfit: record.quarterlyNetProfit,
        grossMargin: record.quarterlyGrossMargin,
        liabilitiesRatio: record.quarterlyLiabilitiesRatio
      }
    };
  });
}

async function proxyExternalAnalysis(payload) {
  const target = payload.externalApiUrl || runtimeConfig.externalApiUrl;
  const apiKey = payload.apiKey || runtimeConfig.apiKey;
  if (!target) return null;
  const response = await fetch(target, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
    body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error(`外部 API 调用失败：${response.status}`);
  return response.json();
}

const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url, `http://${req.headers.host}`);
  const { pathname } = requestUrl;

  if (req.method === "GET" && pathname === "/api/config") {
    sendJson(res, 200, {
      provider: runtimeConfig.provider,
      externalApiUrl: runtimeConfig.externalApiUrl,
      apiKeyConfigured: Boolean(runtimeConfig.apiKey)
    });
    return;
  }

  if (req.method === "POST" && pathname === "/api/config") {
    try {
      const body = await parseBody(req);
      runtimeConfig.provider = body.provider || runtimeConfig.provider;
      runtimeConfig.externalApiUrl = body.externalApiUrl || "";
      runtimeConfig.apiKey = body.apiKey || "";
      sendJson(res, 200, {
        ok: true,
        config: {
          provider: runtimeConfig.provider,
          externalApiUrl: runtimeConfig.externalApiUrl,
          apiKey: runtimeConfig.apiKey ? "***" : ""
        }
      });
    } catch (error) {
      sendJson(res, 400, { error: error.message });
    }
    return;
  }

  if (req.method === "GET" && pathname === "/api/companies") {
    sendJson(
      res,
      200,
      Object.entries(sampleDatabase).map(([ticker, record]) => ({
        ticker,
        company: record.company,
        industry: record.industry
      }))
    );
    return;
  }

  if (req.method === "GET" && pathname === "/api/compare-data") {
    sendJson(res, 200, {
      metrics: Object.entries(comparisonMetricMap).map(([key, value]) => ({ key, ...value })),
      items: buildComparisonData()
    });
    return;
  }

  if (req.method === "POST" && pathname === "/api/analyze") {
    try {
      const body = await parseBody(req);
      if (body.uploadedReport?.contentBase64) {
        const parsed = await parseAnnualReport(body.uploadedReport);
        const uploadedReport = { fileName: body.uploadedReport.fileName, pages: parsed.pages };
        const annualAnalysis = buildAnnualReportAnalysis(parsed.text, uploadedReport, body);

        try {
          const externalResult = await proxyExternalAnalysis({
            ...body,
            reportText: parsed.text.slice(0, 16000),
            extractedMetrics: annualAnalysis.extractedMetrics,
            company: annualAnalysis.meta.company
          });
          if (externalResult) {
            sendJson(res, 200, {
              source: "external-api",
              financials: {
                company: annualAnalysis.meta.company,
                industry: "年报原文导入",
                years: [annualAnalysis.meta.reportYear],
                sourceLabel: `上传年报：${body.uploadedReport.fileName}`
              },
              analysis: {
                ...annualAnalysis,
                ...externalResult,
                report: externalResult.report || annualAnalysis.report,
                modules: externalResult.modules || annualAnalysis.modules,
                scorecards: externalResult.scorecards || annualAnalysis.scorecards,
                sections: externalResult.sections || annualAnalysis.sections,
                meta: annualAnalysis.meta
              }
            });
            return;
          }
        } catch (error) {
          sendJson(res, 502, { error: error.message, hint: "外部 API 失败，已终止外部分析。" });
          return;
        }

        sendJson(res, 200, {
          source: "annual-report-parser",
          financials: {
            company: annualAnalysis.meta.company,
            industry: "年报原文导入",
            years: [annualAnalysis.meta.reportYear],
            sourceLabel: `上传年报：${body.uploadedReport.fileName}`
          },
          analysis: annualAnalysis
        });
        return;
      }

      const record = sampleDatabase[body.ticker] || sampleDatabase["600519.SH"];
      sendJson(res, 200, {
        source: "sample-financials",
        financials: { ...record, sourceLabel: "系统样例数据" },
        analysis: buildSampleAnalysis(record, body)
      });
    } catch (error) {
      sendJson(res, 400, { error: error.message });
    }
    return;
  }

  if (req.method === "POST" && pathname === "/api/export-report") {
    try {
      const body = await parseBody(req);
      const format = body.format || "markdown";
      const financials = body.financials || {};
      const analysis = body.analysis || {};
      if (format === "html") {
        sendText(res, 200, buildReportHtml(financials, analysis), "text/html; charset=utf-8");
        return;
      }
      sendText(res, 200, buildReportMarkdown(financials, analysis), "text/markdown; charset=utf-8");
    } catch (error) {
      sendJson(res, 400, { error: error.message });
    }
    return;
  }

  const safePath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.join(PUBLIC_DIR, safePath);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { error: "禁止访问" });
    return;
  }
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    sendFile(res, filePath);
    return;
  }
  sendJson(res, 404, { error: "未找到资源" });
});

server.listen(PORT, () => {
  console.log(`Financial analysis app is running at http://localhost:${PORT}`);
});
