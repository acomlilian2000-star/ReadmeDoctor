# ReadmeDoctor

ReadmeDoctor is a command-line health check for GitHub repositories. It scores the essentials that help people discover a project, understand its rules, and start contributing.

## Requirements

- Node.js 18 or newer
- npm

## Setup

```bash
npm install
npm run build
```

## Usage

Diagnose a repository using its `owner/name`:

```bash
npm start -- diagnose facebook/react
```

Export the scorecard and prescriptions as Markdown:

```bash
npm start -- diagnose facebook/react --export report.md
```

ReadmeDoctor checks for a README, license, contribution guide, code of conduct, a description and topics, and open issues or recent repository activity. File checks are worth 25, 20, 20, and 15 points; the metadata and activity checks are worth 10 points each.

## Sample output

```text
ReadmeDoctor — facebook/react
Overall Health Score: 90/100 — Healthy

  ✓ README.md (+25 pts)
  ✓ LICENSE (+20 pts)
  ✗ CONTRIBUTING.md (+0 pts)
  ✓ CODE_OF_CONDUCT.md (+15 pts)
  ✓ Description and topics (+10 pts)
  ✓ Open issues or recent activity (+10 pts)

Prescription
  → Add CONTRIBUTING.md with contribution workflow, coding standards, and testing guidance.
```

## Development

```bash
npm test
npm run build
```

ReadmeDoctor uses GitHub's unauthenticated REST API, so requests are subject to GitHub's API rate limit.
