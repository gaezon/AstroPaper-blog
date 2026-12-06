#!/usr/bin/env tsx

import fs from "node:fs";
import path from "node:path";
import { styleText } from "node:util";
import { SITE } from "../src/config";
import { isPostFile } from "../src/utils/post-extensions";
import { parseMarkdownFrontmatter } from "./lib/frontmatter";

const SCRIPT_DIR = import.meta.dirname;
const MIN_LENGTH = 120;
const MAX_LENGTH = 160;
const OPTIMAL_LENGTH = 155;

interface ValidationIssue {
  file: string;
  issue: string;
  description?: string;
  length?: number;
  severity: "error" | "warning" | "good";
}

function collectMarkdownFiles(
  dir: string,
  predicate: (name: string) => boolean
): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!entry.name.startsWith("_")) {
        results.push(...collectMarkdownFiles(fullPath, predicate));
      }
    } else if (
      entry.isFile() &&
      !entry.name.startsWith("_") &&
      predicate(entry.name)
    ) {
      results.push(fullPath);
    }
  }

  return results.sort();
}

function checkMarkdownFiles(): boolean {
  const blogDir = path.join(SCRIPT_DIR, "../src/data/blog");
  const pagesDir = path.join(SCRIPT_DIR, "../src/pages");
  const allFiles = [
    ...collectMarkdownFiles(blogDir, isPostFile),
    ...collectMarkdownFiles(pagesDir, name => name.endsWith(".md")),
  ];

  const issues: ValidationIssue[] = [];

  console.log(styleText("bold", "📝 Meta Description 验证报告"));
  console.log(styleText("blue", "=".repeat(50)));
  console.log(
    `${styleText("green", "✅ 最佳长度:")} ${MIN_LENGTH}-${MAX_LENGTH} 字符`
  );
  console.log(
    `${styleText("blue", "🎯 推荐长度:")} ${OPTIMAL_LENGTH} 字符左右`
  );
  console.log("");

  let totalFiles = 0;
  let passedFiles = 0;

  for (const filePath of allFiles) {
    const fileName = path.relative(process.cwd(), filePath);
    try {
      const content = fs.readFileSync(filePath, "utf-8");
      const { data, hasFrontmatter } = parseMarkdownFrontmatter(content);

      if (!hasFrontmatter) {
        issues.push({
          file: fileName,
          issue: "No frontmatter found",
          severity: "error",
        });
        continue;
      }

      if (data.draft === true) continue;

      totalFiles++;

      if (typeof data.description !== "string" || !data.description.trim()) {
        issues.push({
          file: fileName,
          issue: "No description field",
          severity: "error",
        });
        continue;
      }

      const description = data.description.trim();
      const length = description.length;

      let status: string;
      let severity: ValidationIssue["severity"];

      if (length < MIN_LENGTH) {
        status = `太短 (${length} 字符)`;
        severity = "warning";
      } else if (length > MAX_LENGTH) {
        status = `太长 (${length} 字符)`;
        severity = "warning";
      } else {
        status = `合适 (${length} 字符)`;
        severity = "good";
        passedFiles++;
      }

      if (severity === "good") {
        console.log(`${styleText("green", "✅")} ${fileName}`);
        console.log(`   ${styleText("green", status)}`);
      } else {
        console.log(`${styleText("yellow", "⚠️")} ${fileName}`);
        console.log(`   ${styleText("yellow", status)}`);
        console.log(
          `   ${styleText("blue", `"${description.substring(0, 100)}${description.length > 100 ? "..." : ""}"`)}`
        );

        issues.push({
          file: fileName,
          issue: status,
          description,
          length,
          severity: "warning",
        });
      }
      console.log("");
    } catch (error) {
      issues.push({
        file: fileName,
        issue: `Error reading file: ${(error as Error).message}`,
        severity: "error",
      });
    }
  }

  const passRate =
    totalFiles > 0 ? ((passedFiles / totalFiles) * 100).toFixed(1) : "0.0";

  console.log(styleText("bold", "📊 汇总报告"));
  console.log(styleText("blue", "=".repeat(50)));
  console.log(`${styleText("blue", "总文件数:")} ${totalFiles}`);
  console.log(`${styleText("green", "通过检查:")} ${passedFiles}`);
  console.log(
    `${styleText("yellow", "需要优化:")} ${issues.filter(i => i.severity === "warning").length}`
  );
  console.log(
    `${styleText("red", "错误:")} ${issues.filter(i => i.severity === "error").length}`
  );
  console.log(
    `${styleText(passedFiles >= totalFiles * 0.8 ? "green" : "yellow", "通过率:")} ${passRate}%`
  );

  if (issues.length > 0) {
    console.log("\n" + styleText("bold", "🔍 需要关注的问题:"));
    console.log(styleText("blue", "-".repeat(50)));

    for (const issue of issues) {
      const color = issue.severity === "error" ? "red" : "yellow";
      console.log(`${styleText(color, "▶")} ${issue.file}`);
      console.log(`  ${styleText(color, issue.issue)}`);
      if (issue.description && issue.length !== undefined) {
        console.log(
          `  建议: ${issue.length < MIN_LENGTH ? "增加更多描述性内容" : "精简描述内容"}`
        );
      }
      console.log("");
    }
  }

  return issues.length === 0;
}

function checkSiteDefaults(): void {
  console.log(styleText("bold", "🔧 默认配置检查"));
  console.log(styleText("blue", "=".repeat(50)));
  console.log(`默认描述长度: ${SITE.desc.length} 字符`);

  if (SITE.desc.length < MIN_LENGTH) {
    console.log(
      styleText("yellow", "⚠️  默认描述太短，建议增加到 150-160 字符")
    );
  } else if (SITE.desc.length > MAX_LENGTH) {
    console.log(
      styleText("yellow", "⚠️  默认描述太长，建议控制在 150-160 字符")
    );
  } else {
    console.log(styleText("green", "✅ 默认描述长度合适"));
  }
  console.log("");
}

function main(): void {
  console.log(styleText("bold", "🚀 开始验证 Meta Descriptions..."));
  console.log("");

  checkSiteDefaults();
  const allPassed = checkMarkdownFiles();

  console.log(styleText("bold", "🎉 验证完成！"));

  if (allPassed) {
    console.log(
      styleText("green", "所有页面的 Meta descriptions 都符合 SEO 最佳实践！")
    );
    process.exit(0);
  } else {
    console.log(styleText("yellow", "部分页面需要优化，请查看上方详细信息。"));
    process.exit(1);
  }
}

main();
