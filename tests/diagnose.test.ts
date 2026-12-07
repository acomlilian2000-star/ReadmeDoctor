import { afterEach, describe, expect, it, vi } from "vitest";
import { diagnoseRepository } from "../src/index.js";

const repositoryMetadata = {
  description: "A useful open-source project",
  topics: ["open-source", "javascript"],
  open_issues_count: 3,
  pushed_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

const healthyContents = [
  { name: "README.md" },
  { name: "LICENSE" },
  { name: "CONTRIBUTING.md" },
  { name: "CODE_OF_CONDUCT.md" },
];

function mockGitHub(contents: Array<{ name: string }>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith("/contents")) {
        return new Response(JSON.stringify(contents), { status: 200 });
      }
      return new Response(JSON.stringify(repositoryMetadata), { status: 200 });
    }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("diagnoseRepository", () => {
  it("scores a healthy repository 100/100", async () => {
    mockGitHub(healthyContents);

    const diagnosis = await diagnoseRepository("owner/project");

    expect(diagnosis.score).toBe(100);
    expect(diagnosis.status).toBe("Healthy");
    expect(diagnosis.checks.every((check) => check.passed)).toBe(true);
  });

  it("subtracts missing file points and includes prescriptions", async () => {
    mockGitHub([{ name: "README.md" }, { name: "CODE_OF_CONDUCT.md" }]);

    const diagnosis = await diagnoseRepository("owner/project");
    const missingChecks = diagnosis.checks.filter((check) => !check.passed);

    expect(diagnosis.score).toBe(60);
    expect(missingChecks.map((check) => check.name)).toContain("LICENSE");
    expect(missingChecks.map((check) => check.name)).toContain("CONTRIBUTING.md");
    expect(missingChecks.find((check) => check.name === "LICENSE")?.prescription).toMatch(/LICENSE file/i);
    expect(missingChecks.find((check) => check.name === "CONTRIBUTING.md")?.prescription).toMatch(/CONTRIBUTING\.md/i);
  });

  it("reports a missing repository clearly", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ message: "Not Found" }), { status: 404 })),
    );

    await expect(diagnoseRepository("owner/missing")).rejects.toThrow(
      'Repository "owner/missing" was not found or is not publicly accessible.',
    );
  });
});
