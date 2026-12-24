import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type {
  FullResult,
  Reporter,
  TestCase,
  TestResult,
} from '@playwright/test/reporter';

interface DashboardReporterOptions {
  outputFolder?: string;
}

interface TestRecord {
  test: TestCase;
  projectName: string;
  browserName: string;
  attempts: TestResult[];
}

interface ReportTest {
  name: string;
  file: string;
  project: string;
  browser: string;
  status: 'passed' | 'failed' | 'skipped' | 'flaky';
  duration: number;
  errors: string[];
  artifacts: Array<{ label: string; href: string }>;
}

interface ReportCounts {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  flaky: number;
}

const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character];
  });

const stripAnsi = (value: string): string =>
  value.replace(/\u001B\[[0-?]*[ -/]*[@-~]/g, '');

const formatDuration = (durationMs: number): string =>
  durationMs < 1000
    ? `${durationMs} ms`
    : `${(durationMs / 1000).toFixed(2)} s`;

const artifactLabel = (name: string, contentType: string): string | undefined => {
  const attachmentType = `${name} ${contentType}`.toLowerCase();

  if (attachmentType.includes('screenshot') || contentType.startsWith('image/')) {
    return 'Screenshot';
  }
  if (attachmentType.includes('video') || contentType.startsWith('video/')) {
    return 'Video';
  }
  if (attachmentType.includes('trace')) {
    return 'Trace';
  }
  return undefined;
};

export default class DashboardReporter implements Reporter {
  private readonly outputFolder: string;
  private readonly records = new Map<string, TestRecord>();

  constructor(options: DashboardReporterOptions = {}) {
    this.outputFolder = path.resolve(
      process.cwd(),
      options.outputFolder ?? 'dashboard-report',
    );
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const project = test.parent.project();
    const record = this.records.get(test.id) ?? {
      test,
      projectName: project?.name ?? 'default',
      browserName: String(project?.use.channel ?? project?.use.browserName ?? 'unknown'),
      attempts: [],
    };

    record.attempts.push(result);
    this.records.set(test.id, record);
  }

  async onEnd(result: FullResult): Promise<void> {
    await mkdir(this.outputFolder, { recursive: true });
    await rm(path.join(this.outputFolder, 'attachments'), {
      recursive: true,
      force: true,
    });

    const tests = [...this.records.values()].sort((left, right) => {
      const fileOrder = left.test.location.file.localeCompare(right.test.location.file);
      return fileOrder || left.test.title.localeCompare(right.test.title);
    });

    const reportTests = await Promise.all(
      tests.map((record, index) => this.createReportTest(record, index)),
    );
    const counts = this.countTests(reportTests);
    const html = this.renderDashboard(reportTests, counts, result.duration);

    await writeFile(path.join(this.outputFolder, 'index.html'), html, 'utf8');
    console.log(
      `Custom dashboard report written to ${path.join(this.outputFolder, 'index.html')}`,
    );
  }

  private async createReportTest(
    record: TestRecord,
    testIndex: number,
  ): Promise<ReportTest> {
    const status = this.getStatus(record.test);
    const attachmentDirectory = `test-${testIndex + 1}`;
    const artifacts: ReportTest['artifacts'] = [];
    let attachmentIndex = 0;

    for (const attempt of record.attempts) {
      for (const attachment of attempt.attachments) {
        const label = artifactLabel(attachment.name, attachment.contentType);
        if (!label || !attachment.path) {
          continue;
        }

        attachmentIndex += 1;
        const extension = path.extname(attachment.path);
        const fileName = `${label.toLowerCase()}-${attachmentIndex}${extension}`;
        const targetDirectory = path.join(
          this.outputFolder,
          'attachments',
          attachmentDirectory,
        );
        await mkdir(targetDirectory, { recursive: true });
        await copyFile(attachment.path, path.join(targetDirectory, fileName));

        artifacts.push({
          label,
          href: `attachments/${attachmentDirectory}/${encodeURIComponent(fileName)}`,
        });
      }
    }

    const errors =
      status === 'failed' || status === 'flaky'
        ? record.attempts.flatMap((attempt) =>
            attempt.errors.map((error) =>
              stripAnsi(error.message ?? 'No error message provided'),
            ),
          )
        : [];

    return {
      name: record.test.title,
      file: path.relative(process.cwd(), record.test.location.file),
      project: record.projectName,
      browser: record.browserName,
      status,
      duration: record.attempts.reduce((total, attempt) => total + attempt.duration, 0),
      errors,
      artifacts,
    };
  }

  private getStatus(test: TestCase): ReportTest['status'] {
    switch (test.outcome()) {
      case 'expected':
        return 'passed';
      case 'flaky':
        return 'flaky';
      case 'skipped':
        return 'skipped';
      case 'unexpected':
        return 'failed';
    }
  }

  private countTests(tests: ReportTest[]): ReportCounts {
    return tests.reduce<ReportCounts>(
      (counts, test) => {
        counts.total += 1;
        counts[test.status] += 1;
        return counts;
      },
      { total: 0, passed: 0, failed: 0, skipped: 0, flaky: 0 },
    );
  }

  private renderDashboard(
    tests: ReportTest[],
    counts: ReportCounts,
    durationMs: number,
  ): string {
    const executedTests = counts.total - counts.skipped;
    const passPercentage =
      executedTests === 0 ? 0 : Math.round((counts.passed / executedTests) * 100);
    const distribution = [
      { label: 'Passed', count: counts.passed, color: '#16834a' },
      { label: 'Failed', count: counts.failed, color: '#c23838' },
      { label: 'Skipped', count: counts.skipped, color: '#657187' },
      { label: 'Flaky', count: counts.flaky, color: '#b76a06' },
    ];
    let chartCursor = 0;
    const chartGradient =
      counts.total === 0
        ? '#e2e7ef 0% 100%'
        : distribution
            .map(({ count, color }) => {
              const start = chartCursor;
              chartCursor += (count / counts.total) * 100;
              return `${color} ${start.toFixed(2)}% ${chartCursor.toFixed(2)}%`;
            })
            .join(', ');
    const chartLegend = distribution
      .map(({ label, count, color }) => {
        const percentage =
          counts.total === 0 ? 0 : (count / counts.total) * 100;
        return `<li><span class="legend-label"><span class="legend-swatch" style="background:${color}"></span>${label}</span><span>${count} · ${percentage.toFixed(1)}%</span></li>`;
      })
      .join('');
    const chartDescription = distribution
      .map(({ label, count }) => `${label}: ${count}`)
      .join(', ');

    const rows = tests
      .map((test) => {
        const errors = test.errors.length
          ? `<details class="error-details"><summary>Error details</summary><pre>${test.errors
              .map(escapeHtml)
              .join('\n\n')}</pre></details>`
          : '';
        const artifacts = test.artifacts.length
          ? test.artifacts
              .map(
                (artifact) =>
                  `<a class="artifact-link" href="${escapeHtml(artifact.href)}" target="_blank" rel="noopener">${escapeHtml(artifact.label)}</a>`,
              )
              .join('')
          : '<span class="muted">—</span>';

        return `<tr>
          <td><strong>${escapeHtml(test.name)}</strong><small>${escapeHtml(test.file)}</small>${errors}</td>
          <td>${escapeHtml(test.browser)}</td>
          <td>${escapeHtml(test.project)}</td>
          <td><span class="status status-${test.status}">${test.status}</span></td>
          <td>${escapeHtml(formatDuration(test.duration))}</td>
          <td><div class="artifacts">${artifacts}</div></td>
        </tr>`;
      })
      .join('\n');

    const generatedAt = escapeHtml(new Date().toLocaleString());
    const runDuration = escapeHtml(formatDuration(durationMs));

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Playwright Test Dashboard</title>
  <style>
    :root {
      color-scheme: light;
      font-family: Inter, "Segoe UI", Arial, sans-serif;
      color: #172033;
      background: #f4f6fa;
      font-synthesis: none;
    }
    * { box-sizing: border-box; }
    body { margin: 0; }
    .page { width: min(1440px, 100% - 40px); margin: 32px auto; }
    .header { display: flex; justify-content: space-between; align-items: end; gap: 16px; margin-bottom: 24px; }
    h1 { margin: 0; font-size: clamp(1.6rem, 3vw, 2.2rem); }
    .subtitle, .muted, small { color: #68748a; }
    .subtitle { margin: 8px 0 0; }
    .run-info { color: #68748a; text-align: right; font-size: .9rem; line-height: 1.6; }
    .summary { display: grid; grid-template-columns: repeat(6, minmax(120px, 1fr)); gap: 14px; margin-bottom: 24px; }
    .card, .table-card, .distribution-card { background: #fff; border: 1px solid #e2e7ef; border-radius: 12px; box-shadow: 0 3px 14px rgb(28 42 68 / 5%); }
    .card { padding: 18px; }
    .card-label { color: #68748a; font-size: .9rem; }
    .card-value { margin-top: 8px; font-size: 1.8rem; font-weight: 700; }
    .card-passed .card-value, .pass-rate .card-value { color: #16834a; }
    .card-failed .card-value { color: #c23838; }
    .card-skipped .card-value { color: #657187; }
    .card-flaky .card-value { color: #b76a06; }
    .distribution-card { overflow: hidden; margin-bottom: 24px; }
    .distribution-content { display: flex; align-items: center; gap: 28px; padding: 20px; }
    .pie-chart { width: 180px; height: 180px; flex: 0 0 180px; border-radius: 50%; box-shadow: inset 0 0 0 1px rgb(23 32 51 / 8%); }
    .chart-legend { display: grid; gap: 12px; width: min(100%, 320px); margin: 0; padding: 0; list-style: none; }
    .chart-legend li, .legend-label { display: flex; align-items: center; }
    .chart-legend li { justify-content: space-between; gap: 20px; color: #68748a; font-size: .92rem; }
    .legend-label { gap: 9px; color: #172033; }
    .legend-swatch { width: 12px; height: 12px; border-radius: 3px; }
    .table-card { overflow: hidden; }
    .table-heading { padding: 18px 20px; border-bottom: 1px solid #e8ecf2; }
    .table-heading h2 { margin: 0; font-size: 1.15rem; }
    .table-scroll { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; text-align: left; }
    th, td { padding: 14px 16px; border-bottom: 1px solid #edf0f5; vertical-align: top; }
    th { background: #fafbfd; color: #68748a; font-size: .78rem; letter-spacing: .04em; text-transform: uppercase; white-space: nowrap; }
    td:first-child { min-width: 250px; }
    td small { display: block; margin-top: 5px; font-size: .78rem; overflow-wrap: anywhere; }
    tr:last-child td { border-bottom: 0; }
    .status { display: inline-block; padding: 4px 9px; border-radius: 999px; font-size: .78rem; font-weight: 700; text-transform: capitalize; }
    .status-passed { color: #116638; background: #e5f6ec; }
    .status-failed { color: #a72727; background: #fdeaea; }
    .status-skipped { color: #526078; background: #edf0f5; }
    .status-flaky { color: #8b4e00; background: #fff1d6; }
    .artifacts { display: flex; flex-wrap: wrap; gap: 7px; }
    .artifact-link { color: #2859b8; font-size: .86rem; text-decoration: none; }
    .artifact-link:hover { text-decoration: underline; }
    .error-details { margin-top: 10px; color: #a72727; }
    .error-details summary { cursor: pointer; font-size: .85rem; font-weight: 600; }
    .error-details pre { max-width: 600px; max-height: 260px; overflow: auto; padding: 12px; border-radius: 8px; background: #fff4f4; color: #6b2525; white-space: pre-wrap; overflow-wrap: anywhere; }
    .empty { padding: 28px; color: #68748a; text-align: center; }
    footer { padding: 18px 0; color: #68748a; font-size: .82rem; text-align: center; }
    @media (max-width: 900px) {
      .summary { grid-template-columns: repeat(3, minmax(120px, 1fr)); }
    }
    @media (max-width: 560px) {
      .page { width: min(100% - 24px, 1440px); margin: 20px auto; }
      .header { align-items: start; flex-direction: column; }
      .run-info { text-align: left; }
      .summary { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
      .card { padding: 14px; }
      .card-value { font-size: 1.5rem; }
      .distribution-content { align-items: center; flex-direction: column; }
      .chart-legend { width: 100%; }
    }
  </style>
</head>
<body>
  <main class="page">
    <header class="header">
      <div>
        <h1>Playwright Test Dashboard</h1>
        <p class="subtitle">Pass rate excludes skipped tests.</p>
      </div>
      <div class="run-info">Generated: ${generatedAt}<br>Run duration: ${runDuration}</div>
    </header>
    <section class="summary" aria-label="Test summary">
      <article class="card"><div class="card-label">Total tests</div><div class="card-value">${counts.total}</div></article>
      <article class="card card-passed"><div class="card-label">Passed</div><div class="card-value">${counts.passed}</div></article>
      <article class="card card-failed"><div class="card-label">Failed</div><div class="card-value">${counts.failed}</div></article>
      <article class="card card-skipped"><div class="card-label">Skipped</div><div class="card-value">${counts.skipped}</div></article>
      <article class="card card-flaky"><div class="card-label">Flaky</div><div class="card-value">${counts.flaky}</div></article>
      <article class="card pass-rate"><div class="card-label">Pass rate</div><div class="card-value">${passPercentage}%</div></article>
    </section>
    <section class="distribution-card" aria-labelledby="distribution-heading">
      <div class="table-heading"><h2 id="distribution-heading">Results distribution</h2></div>
      <div class="distribution-content">
        <div class="pie-chart" role="img" aria-label="${chartDescription}" style="background: conic-gradient(${chartGradient})"></div>
        <ul class="chart-legend" aria-label="Test status counts">${chartLegend}</ul>
      </div>
    </section>
    <section class="table-card" aria-labelledby="tests-heading">
      <div class="table-heading"><h2 id="tests-heading">Test results</h2></div>
      ${
        tests.length
          ? `<div class="table-scroll"><table>
        <thead><tr><th>Test</th><th>Browser</th><th>Project</th><th>Status</th><th>Duration</th><th>Artifacts</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>`
          : '<div class="empty">No tests were executed.</div>'
      }
    </section>
    <footer>Generated by the project Playwright dashboard reporter.</footer>
  </main>
</body>
</html>`;
  }
}
