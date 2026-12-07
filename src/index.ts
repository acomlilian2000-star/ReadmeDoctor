#!/usr/bin/env node

import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import chalk from "chalk";
import { Command } from "commander";
import ora from "ora";

type Check = {
  name: string;
  passed: boolean;
  points: number;
  prescription: string;
};

type Repository = {
  description: string | null;
  topics?: string[];
  open_issues_count: number;
  pushed_at: string | null;
  updated_at: string;
};

export type Diagnosis = {
  repository: string;
  score: number;
  status: "Healthy" | "Needs Checkup" | "Critical";
  checks: Check[];
};

export class DiagnosisError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DiagnosisError";
  }
}

const checksToRun = [
  {
    name: "README.md",
    points: 25,
    prescription: "Add a README.md with a project overview, setup steps, and usage examples.",
    matches: (name: string) => name.toLowerCase() === "readme.md",
  },
  {
    name: "LICENSE",
    points: 20,
    prescription: "Add a LICENSE file that clearly states how others may use your project.",
    matches: (name: string) => name.toLowerCase() === "license" || name.toLowerCase().startsWith("license."),
  },
  {
    name: "CONTRIBUTING.md",
    points: 20,
    prescription: "Add CONTRIBUTING.md with contribution workflow, coding standards, and testing guidance.",
    matches: (name: string) => name.toLowerCase() === "contributing.md",
  },
  {
    name: "CODE_OF_CONDUCT.md",
    points: 15,
    prescription: "Add CODE_OF_CONDUCT.md to set clear expectations for a welcoming community.",
    matches: (name: string) => name.toLowerCase() === "code_of_conduct.md",
  },
] as const;

async function fetchGitHub<T>(url: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown network error";
    throw new DiagnosisError(`Unable to reach the GitHub API: ${detail}`);
  }

  if (response.status === 403) {
    throw new DiagnosisError("GitHub API rate limit reached. Try again later or authenticate your API requests.");
  }
  if (!response.ok) {
    throw new DiagnosisError(`GitHub API request failed with status ${response.status}.`);
  }

  return (await response.json()) as T;
}

export async function diagnoseRepository(repository: string): Promise<Diagnosis> {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository)) {
    throw new DiagnosisError('Invalid repository format. Use "owner/name", for example "facebook/react".');
  }

  let metadata: Repository;
  try {
    metadata = await fetchGitHub<Repository>(`https://api.github.com/repos/${repository}`);
  } catch (error) {
    if (error instanceof DiagnosisError && error.message.includes("status 404")) {
      throw new DiagnosisError(`Repository "${repository}" was not found or is not publicly accessible.`);
    }
    throw error;
  }

  let contents: Array<{ name: string }>;
  try {
    contents = await fetchGitHub<Array<{ name: string }>>(
      `https://api.github.com/repos/${repository}/contents`,
    );
  } catch (error) {
    // GitHub returns 404 for the contents endpoint when a repository has no files yet.
    if (error instanceof DiagnosisError && error.message.includes("status 404")) {
      contents = [];
    } else {
      throw error;
    }
  }

  const names = contents.map((entry) => entry.name);
  const checks: Check[] = checksToRun.map((file) => {
    const passed = names.some(file.matches);
    return {
      name: file.name,
      passed,
      points: passed ? file.points : 0,
      prescription: file.prescription,
    };
  });

  const hasDescriptionAndTopics = Boolean(metadata.description?.trim()) && (metadata.topics?.length ?? 0) > 0;
  checks.push({
    name: "Description and topics",
    passed: hasDescriptionAndTopics,
    points: hasDescriptionAndTopics ? 10 : 0,
    prescription: "Add a concise repository description and relevant GitHub topics to improve discoverability.",
  });

  const recentCutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
  const activityDates = [metadata.pushed_at, metadata.updated_at]
    .filter((date): date is string => Boolean(date))
    .map((date) => Date.parse(date))
    .filter(Number.isFinite);
  const isRecentlyActive = activityDates.some((date) => date >= recentCutoff);
  const hasActivity = metadata.open_issues_count > 0 || isRecentlyActive;
  checks.push({
    name: "Open issues or recent activity",
    passed: hasActivity,
    points: hasActivity ? 10 : 0,
    prescription: "Open an issue for community participation or make a recent project update to show the repository is active.",
  });

  const score = checks.reduce((total, check) => total + check.points, 0);
  const status = score >= 80 ? "Healthy" : score >= 50 ? "Needs Checkup" : "Critical";

  return { repository, score, status, checks };
}

export function formatMarkdownReport(diagnosis: Diagnosis): string {
  const rows = diagnosis.checks.map(
    (check) => `| ${check.passed ? "PASS" : "NEEDS ATTENTION"} | ${check.name} | ${check.points} |`,
  );
  const prescriptions = diagnosis.checks
    .filter((check) => !check.passed)
    .map((check) => `- **${check.name}:** ${check.prescription}`);

  return [
    `# ReadmeDoctor report: ${diagnosis.repository}`,
    "",
    `**Health score:** ${diagnosis.score}/100 — ${diagnosis.status}`,
    "",
    "| Result | Check | Points |",
    "| --- | --- | ---: |",
    ...rows,
    "",
    "## Prescription",
    "",
    ...(prescriptions.length > 0 ? prescriptions : ["No treatment needed. Keep up the great work!"]),
    "",
  ].join("\n");
}

export function printScorecard(diagnosis: Diagnosis): void {
  const scoreColor = diagnosis.score >= 80 ? chalk.green : diagnosis.score >= 50 ? chalk.yellow : chalk.red;
  console.log(`\n${chalk.bold("ReadmeDoctor")} ${chalk.gray(`— ${diagnosis.repository}`)}`);
  console.log(`${chalk.bold("Overall Health Score:")} ${scoreColor(`${diagnosis.score}/100 — ${diagnosis.status}`)}\n`);

  for (const check of diagnosis.checks) {
    const indicator = check.passed ? chalk.green("✓") : chalk.red("✗");
    const points = check.passed ? chalk.green(`+${check.points}`) : chalk.gray("+0");
    console.log(`  ${indicator} ${check.name} ${chalk.gray(`(${points} pts)`)}`);
  }

  const missingChecks = diagnosis.checks.filter((check) => !check.passed);
  console.log(`\n${chalk.bold("Prescription")}`);
  if (missingChecks.length === 0) {
    console.log(`  ${chalk.green("You're in great shape! Keep welcoming contributors.")}`);
  } else {
    for (const check of missingChecks) {
      console.log(`  ${chalk.yellow("→")} ${check.prescription}`);
    }
  }
}

const program = new Command();
program
  .name("readme-doctor")
  .description("Check a GitHub repository's readiness for open-source contributors.")
  .version("1.0.0")
  .command("diagnose")
  .description("Diagnose contributor readiness for a GitHub repository.")
  .argument("<repo>", "GitHub repository in owner/name format")
  .option("-e, --export <file>", "save the health report as Markdown")
  .action(async (repository: string, options: { export?: string }) => {
    const spinner = ora(`Checking ${repository}...`).start();
    try {
      const diagnosis = await diagnoseRepository(repository);
      spinner.stop();
      printScorecard(diagnosis);
      if (options.export) {
        await writeFile(options.export, formatMarkdownReport(diagnosis), "utf8");
        console.log(`\n${chalk.green("Report exported to")} ${options.export}`);
      }
    } catch (error) {
      spinner.fail("Diagnosis failed");
      const message = error instanceof Error ? error.message : "An unexpected error occurred.";
      console.error(chalk.red(message));
      process.exitCode = 1;
    }
  });

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await program.parseAsync(process.argv);
}
