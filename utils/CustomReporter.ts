/**
 * Custom Reporter for Playwright
 * @author Madhukaran Reddy
 * @version 1.0.0
 * @description Custom HTML Reporter for Playwright Test Automation Framework
 */

import {
    FullConfig,
    FullResult,
    Reporter,
    Suite,
    TestCase,
    TestResult,
    TestStep,
} from '@playwright/test/reporter';
import * as fs from 'fs';
import * as path from 'path';

interface StepData {
    title: string;
    category: string;
    duration: number;
    status: 'passed' | 'failed' | 'skipped';
    screenshot?: string;
    error?: string;
    stackTrace?: string;
    startTime: string;
    consoleLogs?: string[];
    stepIndex?: number;
    videoStartTime?: number;
    videoEndTime?: number;
}

interface TestData {
    id: string;
    title: string;
    fullTitle: string;
    file: string;
    fileName: string;
    line: number;
    describePath: string[];
    location: string;
    duration: number;
    status: 'passed' | 'failed' | 'skipped' | 'timedOut';
    retry: number;
    flaky: boolean;
    running?: boolean;
    startedAt: number;
    endedAt: number;
    screenshots: { name: string; path: string }[];
    steps: StepData[];
    video?: string;
    trace?: string;
    error?: string;
    errorStack?: string;
    tags: string[];
}

interface FileGroup {
    file: string;
    describes: Map<string, TestData[]>;
    stats: { passed: number; failed: number; skipped: number; total: number };
}

interface SuiteStats {
    total: number;
    passed: number;
    failed: number;
    skipped: number;
    flaky: number;
}

/* ========== DASHBOARD / CHART DATA INTERFACES ========== */

interface StatusCounts {
    passed: number;
    failed: number;
    skipped: number;
    timedOut: number;
    broken: number;   // always 0 today - TestData has no 'broken' status yet
    unknown: number;  // always 0 today - reserved for future/unmapped statuses
}

interface SeverityStatusCounts {
    passed: number;
    failed: number;
    skipped: number;
    broken: number;
}

interface SeverityCounts {
    blocker: SeverityStatusCounts;
    critical: SeverityStatusCounts;
    normal: SeverityStatusCounts;
    minor: SeverityStatusCounts;
    trivial: SeverityStatusCounts;
}

interface DurationBucket {
    label: string;
    count: number;
}

interface DurationTrendPoint {
    order: number;
    duration: number; // seconds
    title: string;
}

interface ChartData {
    status: StatusCounts;
    passRate: number;
    severity: SeverityCounts;
    durationBuckets: DurationBucket[];
    durationTrend: DurationTrendPoint[];
}

type SeverityKey = keyof SeverityCounts;

class CustomReporter implements Reporter {
    private testResults: TestData[] = [];
    private fileGroups: Map<string, FileGroup> = new Map();
    private suiteStats: SuiteStats = { total: 0, passed: 0, failed: 0, skipped: 0, flaky: 0 };
    private config!: FullConfig;
    private startTime: Date = new Date();
    private endTime: Date = new Date();
    private outputFile: string = 'custom-report/index.html';
    private runId: string = '';
    private testStepsMap: Map<string, StepData[]> = new Map();
    private testStartTimeMap: Map<string, number> = new Map();
    private testStepCounterMap: Map<string, number> = new Map();
    private testCounter: number = 0;
    private runningTests: Map<string, TestData> = new Map();
    private testResultIndex: Map<string, number> = new Map();
    private runStatus: string = 'running';
    private activeProjectName: string = '';

    private getDescribePath(test: TestCase): string[] {
        const titlePath = test.titlePath();
        return titlePath.length > 3 ? titlePath.slice(3, -1) : [];
    }

    private getTestTags(test: TestCase): string[] {
        const tags = new Set<string>();
        for (const raw of test.tags || []) {
            const value = raw.trim();
            if (value) tags.add(value.startsWith('@') ? value : `@${value}`);
        }
        for (const match of test.title.match(/@[\w-]+/g) || []) {
            tags.add(match);
        }
        return Array.from(tags);
    }

    private getDisplayTitle(title: string): string {
        const stripped = title.replace(/(\s+@[\w-]+)+\s*$/g, '').trim();
        return stripped || title;
    }

    private getSuiteName(test: TestData): string {
        if (test.describePath.length > 0) {
            return test.describePath.join(' › ');
        }
        const base = test.fileName
            .replace(/\.spec\.tsx?$/i, '')
            .replace(/[-_]+/g, ' ')
            .trim();
        if (!base) return '—';
        return base.replace(/\b\w/g, (char) => char.toUpperCase());
    }

    onBegin(config: FullConfig, suite: Suite): void {
        const now = new Date();
        this.runId = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
        this.outputFile = `custom-report/report_${this.runId}.html`;
        this.config = config;
        this.startTime = new Date();
        const totalTests = suite.allTests().length;

        console.log('\n╔════════════════════════════════════════════════════════════════╗');
        console.log('║        🎭 PLAYWRIGHT AUTOMATION - OPENCART         ║');
        console.log('╠════════════════════════════════════════════════════════════════╣');
        console.log(`║  📅 Started: ${this.startTime.toLocaleString().padEnd(47)}║`);
        console.log(`║  📊 Total Tests: ${String(totalTests).padEnd(44)}║`);
        console.log(`║  🌐 Environment: ${(process.env.TEST_ENV || 'QA').padEnd(44)}║`);
        console.log('╚════════════════════════════════════════════════════════════════╝\n');

        this.initializeLiveReport();
    }

    private initializeLiveReport(): void {
        const reportDir = path.dirname(this.outputFile);
        if (!fs.existsSync(reportDir)) {
            fs.mkdirSync(reportDir, { recursive: true });
        }
        this.updateReportRealTime();
        console.log(`📡 Real-time report: ${this.outputFile}`);
    }

    onTestBegin(test: TestCase, result: TestResult): void {
        this.testStepsMap.set(test.id, []);
        this.testStartTimeMap.set(test.id, Date.now());
        this.testStepCounterMap.set(test.id, 0);
        this.testCounter++;

        const titlePath = test.titlePath();
        if (!this.activeProjectName && titlePath[1]) {
            this.activeProjectName = titlePath[1];
        }

        const describePath = this.getDescribePath(test);
        const fileName = path.basename(test.location.file);
        const retryLabel = result?.retry ? ` (retry #${result.retry})` : '';

        console.log(`\n▶️  STARTING: ${test.title}${retryLabel}`);
        console.log(`   📁 File: ${fileName}:${test.location.line}`);
        console.log(`   📍 Suite: ${describePath.join(' › ') || '—'}`);
        console.log('   ─────────────────────────────────────────────────────');

        this.runningTests.set(test.id, {
            id: `running-${test.id}`,
            title: test.title,
            fullTitle: [...describePath, test.title].join(' › '),
            file: test.location.file,
            fileName: fileName,
            line: test.location.line,
            describePath: describePath,
            location: `${fileName}:${test.location.line}`,
            duration: 0,
            status: 'passed',
            retry: result?.retry || 0,
            flaky: false,
            running: true,
            startedAt: this.testStartTimeMap.get(test.id) || Date.now(),
            endedAt: 0,
            screenshots: [],
            steps: [],
            tags: this.getTestTags(test),
        });

        this.updateReportRealTime();
    }

    onStepBegin(_test: TestCase, _result: TestResult, step: TestStep): void {
        if (step.category === 'test.step') {
            console.log(`   ⏳ ${step.title}...`);
        }
    }

    onStepEnd(test: TestCase, _result: TestResult, step: TestStep): void {
        if (step.category === 'test.step') {
            const duration = step.duration ? `(${step.duration}ms)` : '';
            const status = step.error ? '❌' : '✅';
            console.log(`   ${status} ${step.title} ${duration}`);

            const testStartTime = this.testStartTimeMap.get(test.id) || Date.now();
            const stepCounter = this.testStepCounterMap.get(test.id) || 0;
            const testSteps = this.testStepsMap.get(test.id) || [];

            const stepStartTime = new Date(step.startTime).getTime();
            const videoStartTime = stepStartTime - testStartTime;
            const videoEndTime = videoStartTime + (step.duration || 0);

            const stepData: StepData = {
                title: step.title,
                category: step.category,
                duration: step.duration || 0,
                status: step.error ? 'failed' : 'passed',
                startTime: new Date(step.startTime).toLocaleTimeString(),
                error: step.error?.message,
                stackTrace: step.error?.stack,
                consoleLogs: [],
                stepIndex: stepCounter,
                videoStartTime: Math.max(0, videoStartTime),
                videoEndTime: Math.max(0, videoEndTime),
            };
            testSteps.push(stepData);
            this.testStepsMap.set(test.id, testSteps);
            this.testStepCounterMap.set(test.id, stepCounter + 1);

            const runningTest = this.runningTests.get(test.id);
            if (runningTest) {
                runningTest.steps = [...testSteps];
                this.runningTests.set(test.id, runningTest);
            }

            this.updateReportRealTime();
        }
    }

    onTestEnd(test: TestCase, result: TestResult): void {
        let status: 'passed' | 'failed' | 'skipped' | 'timedOut' = 'passed';
        let statusIcon = '✅';
        if (result.status === 'passed') {
            status = 'passed';
            statusIcon = '✅';
        } else if (result.status === 'failed' || result.status === 'timedOut') {
            status = result.status === 'timedOut' ? 'timedOut' : 'failed';
            statusIcon = '❌';
        } else {
            status = 'skipped';
            statusIcon = '⏭️';
        }

        const testTime = this.formatDuration(result.duration);
        const retryLabel = result.retry ? ` (retry #${result.retry})` : '';

        console.log('   ─────────────────────────────────────────────────────');
        console.log(`   ${statusIcon} RESULT: ${status.toUpperCase()}${retryLabel} | Duration: ${testTime}`);
        if (result.error) {
            console.log(`   ⚠️  Error: ${result.error.message?.substring(0, 80)}...`);
        }

        const currentTestSteps = this.testStepsMap.get(test.id) || [];
        this.associateLogsWithSteps(test, result, currentTestSteps);

        const screenshots: { name: string; path: string }[] = [];
        const stepScreenshots: Map<string, string> = new Map();
        let videoPath: string | undefined;
        let tracePath: string | undefined;

        for (const attachment of result.attachments) {
            if (attachment.contentType === 'image/png') {
                const screenshotName = `screenshot_${this.testCounter}_${screenshots.length + 1}.png`;
                const destPath = path.join('custom-report', 'screenshots', screenshotName);
                const destDir = path.dirname(destPath);
                if (!fs.existsSync(destDir)) {
                    fs.mkdirSync(destDir, { recursive: true });
                }
                try {
                    if (attachment.path) {
                        fs.copyFileSync(attachment.path, destPath);
                    } else if (attachment.body) {
                        fs.writeFileSync(destPath, attachment.body);
                    }
                    screenshots.push({ name: attachment.name || `Screenshot ${screenshots.length + 1}`, path: `screenshots/${screenshotName}` });
                    if (attachment.name) {
                        stepScreenshots.set(attachment.name, `screenshots/${screenshotName}`);
                    }
                } catch {
                    console.warn(`Failed to save screenshot: ${attachment.name}`);
                }
            }

            if (attachment.contentType === 'video/webm' && attachment.path) {
                const videoName = `video_${this.testCounter}.webm`;
                const destPath = path.join('custom-report', 'videos', videoName);
                const destDir = path.dirname(destPath);
                if (!fs.existsSync(destDir)) {
                    fs.mkdirSync(destDir, { recursive: true });
                }
                try {
                    fs.copyFileSync(attachment.path, destPath);
                    videoPath = `videos/${videoName}`;
                } catch {
                    console.warn(`Failed to copy video: ${attachment.path}`);
                }
            }

            if (attachment.name === 'trace' && attachment.path) {
                const traceName = `trace_${this.testCounter}.zip`;
                const destPath = path.join('custom-report', 'traces', traceName);
                const destDir = path.dirname(destPath);
                if (!fs.existsSync(destDir)) {
                    fs.mkdirSync(destDir, { recursive: true });
                }
                try {
                    fs.copyFileSync(attachment.path, destPath);
                    tracePath = `traces/${traceName}`;
                } catch {
                    console.warn(`Failed to copy trace: ${attachment.path}`);
                }
            }
        }

        // Associate screenshots with steps
        for (const step of currentTestSteps) {
            for (const [name, screenshotPath] of stepScreenshots) {
                const nameLower = name.toLowerCase();
                const titleLower = step.title.toLowerCase();

                const stepIndexPattern = `step-${step.stepIndex}-`;
                if (nameLower.startsWith(stepIndexPattern)) {
                    step.screenshot = screenshotPath;
                    break;
                }

                const stepNumPattern1 = `step_${(step.stepIndex || 0) + 1}_`;
                const stepNumPattern2 = `step ${(step.stepIndex || 0) + 1}`;
                if (nameLower.includes(stepNumPattern1) || nameLower.includes(stepNumPattern2)) {
                    step.screenshot = screenshotPath;
                    break;
                }

                const cleanedName = nameLower.replace(/step[-_]?\d+[-_:]?/i, '').trim();
                if (cleanedName && (titleLower.includes(cleanedName) || cleanedName.includes(titleLower.substring(0, 20)))) {
                    step.screenshot = screenshotPath;
                    break;
                }
            }
        }

        const describePath = this.getDescribePath(test);
        const fileName = path.basename(test.location.file);
        const startedAt = this.testStartTimeMap.get(test.id) ?? Date.now() - result.duration;
        const endedAt = Date.now();
        const flaky = status === 'passed' && result.retry > 0;

        const testData: TestData = {
            id: `test-${test.id}`,
            title: test.title,
            fullTitle: [...describePath, test.title].join(' › '),
            file: test.location.file,
            fileName: fileName,
            line: test.location.line,
            describePath: describePath,
            location: `${fileName}:${test.location.line}`,
            duration: result.duration,
            status: status,
            retry: result.retry,
            flaky: flaky,
            startedAt: startedAt,
            endedAt: endedAt,
            screenshots: screenshots,
            steps: [...currentTestSteps],
            video: videoPath,
            trace: tracePath,
            error: result.error?.message,
            errorStack: result.error?.stack,
            tags: this.getTestTags(test),
        };

        const existingIndex = this.testResultIndex.get(test.id);
        if (existingIndex !== undefined) {
            const previous = this.testResults[existingIndex];
            testData.trace = testData.trace || previous.trace;
            testData.video = testData.video || previous.video;
            if (testData.screenshots.length === 0) testData.screenshots = previous.screenshots;
            this.testResults[existingIndex] = testData;
            console.log(`   🔁 Retry #${result.retry} replaces the previous attempt for: ${test.title}`);
        } else {
            this.testResultIndex.set(test.id, this.testResults.length);
            this.testResults.push(testData);
        }

        this.rebuildAggregates();

        this.runningTests.delete(test.id);
        if (flaky) {
            console.log(`   🟡 FLAKY: passed after ${result.retry} retr${result.retry === 1 ? 'y' : 'ies'}`);
        }
        console.log(`\n   📊 Running Total: ✅ ${this.suiteStats.passed} | ❌ ${this.suiteStats.failed} | ⏭️ ${this.suiteStats.skipped} | 🟡 ${this.suiteStats.flaky}`);

        this.updateReportRealTime();
    }

    private rebuildAggregates(): void {
        this.suiteStats = { total: 0, passed: 0, failed: 0, skipped: 0, flaky: 0 };
        this.fileGroups = new Map();

        for (const test of this.testResults) {
            this.suiteStats.total++;
            if (test.status === 'passed') {
                this.suiteStats.passed++;
                if (test.flaky) this.suiteStats.flaky++;
            } else if (test.status === 'failed' || test.status === 'timedOut') {
                this.suiteStats.failed++;
            } else {
                this.suiteStats.skipped++;
            }

            if (!this.fileGroups.has(test.file)) {
                this.fileGroups.set(test.file, {
                    file: test.file,
                    describes: new Map(),
                    stats: { passed: 0, failed: 0, skipped: 0, total: 0 },
                });
            }
            const fileGroup = this.fileGroups.get(test.file)!;
            fileGroup.stats.total++;
            if (test.status === 'passed') fileGroup.stats.passed++;
            else if (test.status === 'failed' || test.status === 'timedOut') fileGroup.stats.failed++;
            else fileGroup.stats.skipped++;

            const describeKey = test.describePath.join(' › ');
            if (!fileGroup.describes.has(describeKey)) {
                fileGroup.describes.set(describeKey, []);
            }
            fileGroup.describes.get(describeKey)!.push(test);
        }
    }

    private updateReportRealTime(): void {
        try {
            const reportDir = path.dirname(this.outputFile);
            if (!fs.existsSync(reportDir)) {
                fs.mkdirSync(reportDir, { recursive: true });
            }
            const html = this.generateHTMLRealTime();
            fs.writeFileSync(this.outputFile, html);
        } catch (error) {
            console.error('❌ Real-time report update failed:', error);
        }
    }

    private generateHTMLRealTime(): string {
        const inProgressTests = Array.from(this.runningTests.values());
        const originalResults = this.testResults;
        this.testResults = [...originalResults, ...inProgressTests];

        let html = this.generateHTML();

        this.testResults = originalResults;

        html = html.replace(
            '<meta charset="UTF-8">',
            '<meta charset="UTF-8">\n    <meta http-equiv="refresh" content="5">',
        );

        return html;
    }

    async onEnd(result: FullResult): Promise<void> {
        this.runStatus = result.status;
        this.endTime = new Date();
        const duration = this.formatDuration(this.endTime.getTime() - this.startTime.getTime());
        const passRate = this.suiteStats.total > 0
            ? ((this.suiteStats.passed / this.suiteStats.total) * 100).toFixed(1)
            : '0.0';

        console.log('\n╔════════════════════════════════════════════════════════════════╗');
        console.log('║                    📊 FINAL TEST SUMMARY                        ║');
        console.log('╠════════════════════════════════════════════════════════════════╣');
        console.log(`║  ✅ Passed:  ${String(this.suiteStats.passed).padEnd(49)}║`);
        console.log(`║  ❌ Failed:  ${String(this.suiteStats.failed).padEnd(49)}║`);
        console.log(`║  ⏭️  Skipped: ${String(this.suiteStats.skipped).padEnd(49)}║`);
        console.log(`║  📊 Total:   ${String(this.suiteStats.total).padEnd(49)}║`);
        console.log('╠════════════════════════════════════════════════════════════════╣');
        console.log(`║  ⏱️  Duration: ${duration.padEnd(47)}║`);
        console.log(`║  📈 Pass Rate: ${(passRate + '%').padEnd(47)}║`);
        console.log('╚════════════════════════════════════════════════════════════════╝');

        console.log('\n📊 Generating Custom Playwright HTML Report...');
        await this.generateReport();
        console.log(`✅ Report generated: ${this.outputFile}`);
    }

    private formatTime(date: Date): string {
        return date.toLocaleString('en-US', {
            month: 'short',
            day: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
        });
    }

    private formatDuration(ms: number): string {
        if (!isFinite(ms) || ms < 0) return '0 ms';
        if (ms < 1000) return `${Math.round(ms)} ms`;
        const seconds = ms / 1000;
        if (seconds < 60) return `${seconds.toFixed(2)}s`;
        const minutes = Math.floor(seconds / 60);
        const remainingSeconds = Math.round(seconds % 60);
        return `${minutes}m ${remainingSeconds}s`;
    }

    private formatClockTime(ms: number): string {
        if (!ms) return '—';
        return new Date(ms).toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
        });
    }

    private getRunStatusInfo(): { label: string; cssClass: string } {
        switch (this.runStatus) {
            case 'passed': return { label: 'Passed', cssClass: 'passed' };
            case 'failed': return { label: 'Failed', cssClass: 'failed' };
            case 'timedOut': return { label: 'Timed Out', cssClass: 'failed' };
            case 'interrupted': return { label: 'Interrupted', cssClass: 'skipped' };
            default: return { label: 'In Progress', cssClass: 'running' };
        }
    }

    /* ========== DASHBOARD / CHART HELPER METHODS ========== */

    /**
     * Determines a test's severity from its @tags (e.g. '@blocker', '@critical').
     * Defaults to 'normal' when no recognized severity tag is present.
     */
    private getSeverityFromTags(tags: string[]): SeverityKey {
        const known: SeverityKey[] = ['blocker', 'critical', 'normal', 'minor', 'trivial'];
        for (const tag of tags || []) {
            const normalized = tag.replace('@', '').trim().toLowerCase();
            if ((known as string[]).includes(normalized)) {
                return normalized as SeverityKey;
            }
        }
        return 'normal';
    }

    /**
     * Computes all chart data directly from `this.testResults`.
     * This is the single source of truth injected into the HTML as JSON -
     * no chart-specific data structures are duplicated elsewhere.
     */
    private getChartData(): ChartData {
        const status: StatusCounts = {
            passed: 0, failed: 0, skipped: 0, timedOut: 0, broken: 0, unknown: 0,
        };

        const severity: SeverityCounts = {
            blocker: { passed: 0, failed: 0, skipped: 0, broken: 0 },
            critical: { passed: 0, failed: 0, skipped: 0, broken: 0 },
            normal: { passed: 0, failed: 0, skipped: 0, broken: 0 },
            minor: { passed: 0, failed: 0, skipped: 0, broken: 0 },
            trivial: { passed: 0, failed: 0, skipped: 0, broken: 0 },
        };

        const bucketDefs = [
            { label: '0-5s', min: 0, max: 5 },
            { label: '5-10s', min: 5, max: 10 },
            { label: '10-15s', min: 10, max: 15 },
            { label: '15-20s', min: 15, max: 20 },
            { label: '20-25s', min: 20, max: 25 },
            { label: '25-30s', min: 25, max: 30 },
            { label: '30-35s', min: 30, max: 35 },
            { label: '35-40s', min: 35, max: 40 },
            { label: '40s+', min: 40, max: Infinity },
        ];
        const durationBuckets: DurationBucket[] = bucketDefs.map((b) => ({ label: b.label, count: 0 }));
        const durationTrend: DurationTrendPoint[] = [];

        const completedTests = this.testResults.filter((test) => !test.running);

        completedTests.forEach((test, index) => {
            // ---- Status counts ----
            if (test.status === 'passed') status.passed++;
            else if (test.status === 'failed') status.failed++;
            else if (test.status === 'skipped') status.skipped++;
            else if (test.status === 'timedOut') status.timedOut++;
            // 'broken' / 'unknown' stay at 0 unless TestData.status is extended later.

            // ---- Severity counts (grouped bar chart uses passed/failed/skipped/broken) ----
            const sevKey = this.getSeverityFromTags(test.tags);
            const sevBucket = severity[sevKey];
            if (test.status === 'passed') sevBucket.passed++;
            // timedOut is folded into 'failed' for severity grouping purposes
            else if (test.status === 'failed' || test.status === 'timedOut') sevBucket.failed++;
            else if (test.status === 'skipped') sevBucket.skipped++;

            // ---- Duration histogram (seconds) ----
            const seconds = test.duration / 1000;
            const bucketDef =
                bucketDefs.find((b) => seconds >= b.min && seconds < b.max) || bucketDefs[bucketDefs.length - 1];
            const histBucket = durationBuckets.find((d) => d.label === bucketDef.label);
            if (histBucket) histBucket.count++;

            // ---- Duration trend (execution order) ----
            durationTrend.push({
                order: index + 1,
                duration: Number(seconds.toFixed(2)),
                title: test.title,
            });
        });

        const total = completedTests.length;
        const passRate = total > 0 ? Math.round((status.passed / total) * 100) : 0;

        return { status, passRate, severity, durationBuckets, durationTrend };
    }

    /**
     * Renders the 2x2 dashboard grid (Status / Severity / Duration / Duration Trend).
     * Placed after the meta/summary section and before the filters, per requirements.
     * Also injects the computed chart data as JSON for the client-side charts to consume.
     */
    private generateDashboard(): string {
        const chartData = this.getChartData();

        return `
        <!-- ========== ANALYTICS DASHBOARD ========== -->
        <section class="dashboard-grid">
            <article class="dashboard-card">
                <div class="dashboard-card-header">
                    <h3 class="dashboard-card-title">Test Status</h3>
                    <span class="dashboard-card-subtitle">Outcome distribution</span>
                </div>
                <div class="chart-container chart-container-doughnut">
                    <canvas id="statusChart"></canvas>
                    <div id="statusChartCenter" class="chart-center-text">
                        <div class="chart-center-value">${chartData.passRate}%</div>
                        <div class="chart-center-label">Pass Rate</div>
                    </div>
                </div>
            </article>
            <article class="dashboard-card">
                <div class="dashboard-card-header">
                    <h3 class="dashboard-card-title">Severity Breakdown</h3>
                    <span class="dashboard-card-subtitle">Grouped by @tag</span>
                </div>
                <div class="chart-container">
                    <canvas id="severityChart"></canvas>
                </div>
            </article>
            <article class="dashboard-card">
                <div class="dashboard-card-header">
                    <h3 class="dashboard-card-title">Duration Distribution</h3>
                    <span class="dashboard-card-subtitle">Seconds per test</span>
                </div>
                <div class="chart-container">
                    <canvas id="durationChart"></canvas>
                </div>
            </article>
            <article class="dashboard-card">
                <div class="dashboard-card-header">
                    <h3 class="dashboard-card-title">Duration Trend</h3>
                    <span class="dashboard-card-subtitle">Execution order</span>
                </div>
                <div class="chart-container">
                    <canvas id="trendChart"></canvas>
                </div>
            </article>
        </section>

        <script>
            // Single source of truth for all dashboard charts (computed server-side
            // in getChartData() from this.testResults - never duplicated client-side).
            const chartData = ${JSON.stringify(chartData)};
        </script>`;
    }

    /** Client-side renderer for the Status doughnut chart. */
    private generateStatusChart(): string {
        return `
        function renderStatusChart() {
            const ctx = document.getElementById('statusChart');
            if (!ctx || typeof chartData === 'undefined') return;
            if (chartInstances.status) chartInstances.status.destroy();

            const s = chartData.status;
            chartInstances.status = new Chart(ctx, {
                type: 'doughnut',
                data: {
                    labels: ['Passed', 'Failed', 'Skipped', 'TimedOut', 'Broken', 'Unknown'],
                    datasets: [{
                        data: [s.passed, s.failed, s.skipped, s.timedOut, s.broken, s.unknown],
                        backgroundColor: ['#10b981', '#ef4444', '#94a3b8', '#f97316', '#f59e0b', '#8b5cf6'],
                        borderColor: '#ffffff',
                        borderWidth: 2,
                        hoverOffset: 4,
                    }],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: { duration: 350 },
                    cutout: '72%',
                    plugins: {
                        legend: {
                            position: 'bottom',
                            labels: {
                                color: '#475569',
                                padding: 14,
                                font: { size: 12 },
                                usePointStyle: true,
                                boxWidth: 8,
                                boxHeight: 8,
                            },
                        },
                        tooltip: {
                            enabled: true,
                            backgroundColor: '#0f172a',
                            padding: 10,
                            cornerRadius: 8,
                        },
                    },
                },
            });

            const centerValueEl = document.querySelector('#statusChartCenter .chart-center-value');
            if (centerValueEl) centerValueEl.textContent = chartData.passRate + '%';
        }
        `;
    }

    /** Client-side renderer for the Severity grouped bar chart. */
    private generateSeverityChart(): string {
        return `
        function renderSeverityChart() {
            const ctx = document.getElementById('severityChart');
            if (!ctx || typeof chartData === 'undefined') return;
            if (chartInstances.severity) chartInstances.severity.destroy();

            const sev = chartData.severity;
            const labels = ['blocker', 'critical', 'normal', 'minor', 'trivial'];
            const gridColor = 'rgba(15, 23, 42, 0.06)';

            chartInstances.severity = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: labels.map(l => l.charAt(0).toUpperCase() + l.slice(1)),
                    datasets: [
                        { label: 'Passed', data: labels.map(l => sev[l].passed), backgroundColor: '#10b981', borderRadius: 4 },
                        { label: 'Failed', data: labels.map(l => sev[l].failed), backgroundColor: '#ef4444', borderRadius: 4 },
                        { label: 'Skipped', data: labels.map(l => sev[l].skipped), backgroundColor: '#94a3b8', borderRadius: 4 },
                        { label: 'Broken', data: labels.map(l => sev[l].broken), backgroundColor: '#f59e0b', borderRadius: 4 },
                    ],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: { duration: 350 },
                    scales: {
                        x: { ticks: { color: '#64748b', font: { size: 11 } }, grid: { display: false }, border: { display: false } },
                        y: { beginAtZero: true, ticks: { color: '#64748b', precision: 0, font: { size: 11 } }, grid: { color: gridColor }, border: { display: false } },
                    },
                    plugins: {
                        legend: { position: 'top', labels: { color: '#475569', usePointStyle: true, boxWidth: 8, boxHeight: 8, font: { size: 11 } } },
                        tooltip: { enabled: true, backgroundColor: '#0f172a', padding: 10, cornerRadius: 8 },
                    },
                },
            });
        }
        `;
    }

    /** Client-side renderer for the Duration histogram. */
    private generateDurationChart(): string {
        return `
        function renderDurationChart() {
            const ctx = document.getElementById('durationChart');
            if (!ctx || typeof chartData === 'undefined') return;
            if (chartInstances.duration) chartInstances.duration.destroy();

            chartInstances.duration = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: chartData.durationBuckets.map(b => b.label),
                    datasets: [{
                        label: 'Tests',
                        data: chartData.durationBuckets.map(b => b.count),
                        backgroundColor: '#3b82f6',
                        hoverBackgroundColor: '#2563eb',
                        borderRadius: 4,
                    }],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: { duration: 350 },
                    scales: {
                        x: { ticks: { color: '#64748b', font: { size: 11 } }, grid: { display: false }, border: { display: false } },
                        y: { beginAtZero: true, ticks: { color: '#64748b', precision: 0, font: { size: 11 } }, grid: { color: 'rgba(15, 23, 42, 0.06)' }, border: { display: false } },
                    },
                    plugins: {
                        legend: { display: false },
                        tooltip: { enabled: true, backgroundColor: '#0f172a', padding: 10, cornerRadius: 8 },
                    },
                },
            });
        }
        `;
    }

    /** Client-side renderer for the Duration Trend line chart. */
    private generateTrendChart(): string {
        return `
        function renderTrendChart() {
            const ctx = document.getElementById('trendChart');
            if (!ctx || typeof chartData === 'undefined') return;
            if (chartInstances.trend) chartInstances.trend.destroy();

            chartInstances.trend = new Chart(ctx, {
                type: 'line',
                data: {
                    labels: chartData.durationTrend.map(p => p.order),
                    datasets: [{
                        label: 'Duration (s)',
                        data: chartData.durationTrend.map(p => p.duration),
                        borderColor: '#6366f1',
                        backgroundColor: 'rgba(99, 102, 241, 0.12)',
                        tension: 0.35,
                        fill: true,
                        pointRadius: 3,
                        pointHoverRadius: 5,
                        pointBackgroundColor: '#6366f1',
                        borderWidth: 2,
                    }],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: { duration: 350 },
                    scales: {
                        x: {
                            title: { display: true, text: 'Execution Order', color: '#64748b', font: { size: 11 } },
                            ticks: { color: '#64748b', font: { size: 11 } },
                            grid: { display: false },
                            border: { display: false },
                        },
                        y: {
                            title: { display: true, text: 'Duration (s)', color: '#64748b', font: { size: 11 } },
                            beginAtZero: true,
                            ticks: { color: '#64748b', font: { size: 11 } },
                            grid: { color: 'rgba(15, 23, 42, 0.06)' },
                            border: { display: false },
                        },
                    },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            enabled: true,
                            backgroundColor: '#0f172a',
                            padding: 10,
                            cornerRadius: 8,
                            callbacks: {
                                title: (items) => 'Test #' + items[0].label,
                                label: (item) => chartData.durationTrend[item.dataIndex].title + ': ' + item.parsed.y + 's',
                            },
                        },
                    },
                },
            });
        }
        `;
    }

    /**
     * Combines the four chart renderers into one script block and wires them up
     * to run after DOMContentLoaded. Chart instances are tracked in `chartInstances`
     * and destroyed before recreation so live-report refreshes never leak or
     * duplicate charts.
     */
    private generateCharts(): string {
        return `
        // Tracks active Chart.js instances so they can be destroyed before re-render
        // (prevents duplicate charts / memory leaks on live-report refresh).
        const chartInstances = { status: null, severity: null, duration: null, trend: null };

        ${this.generateStatusChart()}
        ${this.generateSeverityChart()}
        ${this.generateDurationChart()}
        ${this.generateTrendChart()}

        function renderAllCharts() {
            if (typeof Chart === 'undefined' || typeof chartData === 'undefined') return;
            renderStatusChart();
            renderSeverityChart();
            renderDurationChart();
            renderTrendChart();
        }

        document.addEventListener('DOMContentLoaded', renderAllCharts);
        `;
    }

    private formatVideoTime(ms: number): string {
        const totalSeconds = Math.floor(ms / 1000);
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        const milliseconds = Math.floor((ms % 1000) / 10);
        return `${minutes}:${seconds.toString().padStart(2, '0')}.${milliseconds.toString().padStart(2, '0')}`;
    }

    private associateLogsWithSteps(_test: TestCase, result: TestResult, testSteps: StepData[]): void {
        if (testSteps.length === 0) {
            return;
        }

        // Initialize consoleLogs array for all steps
        for (const step of testSteps) {
            if (!step.consoleLogs) {
                step.consoleLogs = [];
            }
        }

        // Process attachments that might contain step logs
        for (const attachment of result.attachments) {
            const logMatch = attachment.name.match(/^step-(\d+)-logs$/);
            if (logMatch && attachment.contentType === 'text/plain') {
                const stepIndex = parseInt(logMatch[1], 10);
                if (stepIndex >= 0 && stepIndex < testSteps.length) {
                    let logContent = '';
                    if (attachment.body) {
                        logContent = Buffer.isBuffer(attachment.body)
                            ? attachment.body.toString()
                            : String(attachment.body);
                    } else if (attachment.path) {
                        try {
                            logContent = fs.readFileSync(attachment.path, 'utf-8');
                        } catch {
                            // Ignore read errors
                        }
                    }

                    if (logContent) {
                        const logs = logContent.split('\n').filter(line => line.trim());
                        if (logs.length > 0) {
                            testSteps[stepIndex].consoleLogs = logs;
                        }
                    }
                }
            }
        }

        // Collect all stdout output (this contains console.log from test code)
        const stdout = result.stdout || [];
        const allLogs: string[] = [];

        for (const chunk of stdout) {
            if (typeof chunk === 'string') {
                allLogs.push(...chunk.split('\n').filter(line => line.trim()));
            } else if (Buffer.isBuffer(chunk)) {
                allLogs.push(...chunk.toString().split('\n').filter(line => line.trim()));
            }
        }

        // Also collect stderr for error logs
        const stderr = result.stderr || [];
        for (const chunk of stderr) {
            if (typeof chunk === 'string') {
                allLogs.push(...chunk.split('\n').filter(line => line.trim()).map(line => `[stderr] ${line}`));
            } else if (Buffer.isBuffer(chunk)) {
                allLogs.push(...chunk.toString().split('\n').filter(line => line.trim()).map(line => `[stderr] ${line}`));
            }
        }

        if (allLogs.length === 0) {
            return;
        }

        // IMPORTANT: stdout from test code does NOT include our reporter's ⏳/✅ markers
        // Those go directly to terminal, not into test stdout.
        // So we need to distribute logs among steps based on step count.

        // Strategy: If we have N steps and M logs, try to match logs to steps by:
        // 1. Looking for patterns in the logs that might indicate step boundaries
        // 2. Or distribute evenly if logs appear sequential

        // Build step title patterns for potential matching
        const stepTitlePatterns: RegExp[] = testSteps.map(step => {
            // Create a pattern from the step title (escape special chars)
            const escaped = step.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            return new RegExp(escaped, 'i');
        });

        // Track which logs have been assigned
        const assignedLogs: boolean[] = new Array(allLogs.length).fill(false);

        // First pass: Try to match logs to steps by step title content
        for (let logIndex = 0; logIndex < allLogs.length; logIndex++) {
            const log = allLogs[logIndex];

            // Check if this log mentions any step title
            for (let stepIndex = 0; stepIndex < testSteps.length; stepIndex++) {
                if (stepTitlePatterns[stepIndex].test(log)) {
                    testSteps[stepIndex].consoleLogs!.push(log);
                    assignedLogs[logIndex] = true;
                    break;
                }
            }
        }

        // Second pass: Distribute remaining logs sequentially
        // Assume logs appear in the same order as steps execute
        const unassignedLogs = allLogs.filter((_, idx) => !assignedLogs[idx]);

        if (unassignedLogs.length > 0 && testSteps.length > 0) {
            // If we have steps with no logs yet, distribute unassigned logs
            const stepsNeedingLogs = testSteps.filter(s => s.consoleLogs!.length === 0);

            if (stepsNeedingLogs.length > 0) {
                // Distribute logs evenly among steps that need them
                const logsPerStep = Math.ceil(unassignedLogs.length / testSteps.length);
                let logIdx = 0;

                for (let stepIdx = 0; stepIdx < testSteps.length && logIdx < unassignedLogs.length; stepIdx++) {
                    const step = testSteps[stepIdx];
                    // Add logs to this step (either until we hit logsPerStep or run out of logs)
                    const logsForThisStep = Math.min(logsPerStep, unassignedLogs.length - logIdx);

                    // Only add if step doesn't already have logs
                    if (step.consoleLogs!.length === 0) {
                        for (let i = 0; i < logsForThisStep; i++) {
                            step.consoleLogs!.push(unassignedLogs[logIdx++]);
                        }
                    }
                }
            } else {
                // All steps have some logs, add remaining to first step
                testSteps[0].consoleLogs!.push(...unassignedLogs);
            }
        }
    }

    private async generateReport(): Promise<void> {
        const reportDir = path.dirname(this.outputFile);
        if (!fs.existsSync(reportDir)) {
            fs.mkdirSync(reportDir, { recursive: true });
        }

        const html = this.generateHTML();
        fs.writeFileSync(this.outputFile, html);

        const indexPath = path.join(reportDir, 'index.html');
        const latestRedirect = `<!DOCTYPE html>
<html><head><meta http-equiv="refresh" content="0;url=${path.basename(this.outputFile)}">
<title>Custom Playwright Report - Latest</title></head>
<body><p>Redirecting to <a href="${path.basename(this.outputFile)}">latest report</a>...</p></body></html>`;
        fs.writeFileSync(indexPath, latestRedirect);

        this.generateHistoryPage(reportDir);
    }

    private generateHistoryPage(reportDir: string): void {
        const files = fs.readdirSync(reportDir)
            .filter(f => f.startsWith('report_') && f.endsWith('.html'))
            .sort()
            .reverse();

        const historyHtml = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Playwright Report History</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: 'Inter', -apple-system, 'Segoe UI', sans-serif; background: #f4f6fa; color: #334155; min-height: 100vh; }
        .hero { background: radial-gradient(1000px 360px at 12% -10%, rgba(16, 185, 129, 0.22), transparent 60%), linear-gradient(135deg, #0b1220 0%, #101c30 52%, #0f2a2a 100%); color: #fff; border-bottom: 3px solid transparent; border-image: linear-gradient(90deg, #10b981, #0ea5e9, #6366f1) 1; }
        .hero-inner { max-width: 980px; margin: 0 auto; padding: 30px 24px; display: flex; align-items: center; gap: 16px; }
        .mark { width: 46px; height: 46px; border-radius: 14px; display: flex; align-items: center; justify-content: center; color: #062a22; background: linear-gradient(135deg, #6ee7b7, #10b981 55%, #34d399); box-shadow: 0 8px 24px rgba(16, 185, 129, 0.35); flex-shrink: 0; }
        .hero h1 { font-size: 22px; font-weight: 700; letter-spacing: -0.3px; }
        .hero p { color: #9fb0c9; font-size: 13px; margin-top: 2px; }
        .list-card { max-width: 980px; margin: 28px auto 48px; background: #fff; border: 1px solid #e5e9f2; border-radius: 14px; box-shadow: 0 10px 30px -12px rgba(15, 23, 42, 0.18); overflow: hidden; }
        .list-head { display: flex; justify-content: space-between; align-items: center; padding: 16px 22px; border-bottom: 1px solid #e5e9f2; background: #f8fafc; }
        .list-head h2 { font-size: 14px; font-weight: 600; color: #0f172a; }
        .list-head span { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.7px; color: #94a3b8; }
        .report-item { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 14px 22px; border-bottom: 1px solid #eef2f7; text-decoration: none; color: inherit; transition: background 0.15s ease; }
        .report-item:last-child { border-bottom: none; }
        .report-item:hover { background: #f2fbf9; }
        .report-link { color: #0f766e; font-weight: 600; font-size: 13px; font-family: 'JetBrains Mono', ui-monospace, monospace; display: inline-flex; align-items: center; gap: 8px; }
        .report-link::before { content: '→'; color: #94a3b8; font-family: 'Inter', sans-serif; }
        .report-date { color: #64748b; font-size: 12px; font-variant-numeric: tabular-nums; }
        .latest-badge { background: #d1fae5; color: #047857; padding: 2px 9px; border-radius: 999px; font-family: 'Inter', sans-serif; font-size: 10px; font-weight: 700; letter-spacing: 0.5px; text-transform: uppercase; }
    </style>
</head>
<body>
    <header class="hero">
        <div class="hero-inner">
            <div class="mark" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20"><polygon points="6 3 20 12 6 21 6 3" fill="currentColor"></polygon></svg>
            </div>
            <div>
                <h1>Playwright Test Report History</h1>
                <p>Madhukaran Reddy · Playwright Framework</p>
            </div>
        </div>
    </header>
    <main class="list-card">
        <div class="list-head">
            <h2>Generated Reports</h2>
            <span>${files.length} report${files.length === 1 ? '' : 's'}</span>
        </div>
        ${files.map((f, i) => {
            const match = f.match(/report_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})\.html/);
            const dateStr = match ? `${match[1]}-${match[2]}-${match[3]} ${match[4]}:${match[5]}:${match[6]}` : f;
            const latestBadge = i === 0 ? '<span class="latest-badge">Latest</span>' : '';
            return `<a class="report-item" href="${f}">
            <span class="report-link">${f}${latestBadge}</span>
            <span class="report-date">${dateStr}</span>
        </a>`;
        }).join('\n        ')}
    </main>
</body>
</html>`;
        fs.writeFileSync(path.join(reportDir, 'history.html'), historyHtml);
    }

    private generateHTML(): string {
        const browserName = this.activeProjectName || this.config.projects[0]?.name || 'chrome';
        const platform = process.platform === 'darwin' ? 'Mac' : process.platform === 'win32' ? 'Windows' : 'Linux';
        const runInfo = this.getRunStatusInfo();

        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Playwright Test Report · ${this.runId}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <style>
        ${this.getStyles()}
    </style>
</head>
<body>
    <header class="report-header">
        <div class="header-inner">
            <div class="header-brand">
                <div class="brand-mark" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="20" height="20"><polygon points="6 3 20 12 6 21 6 3" fill="currentColor"></polygon></svg>
                </div>
                <div>
                    <h1>Playwright Test Execution Report</h1>
                    <p class="header-subtitle">Automated test run summary</p>
                </div>
            </div>
            <div class="header-meta">
                <span class="header-pill">Run ${this.runId}</span>
                <span class="header-pill">${this.formatTime(this.startTime)}</span>
                <span class="header-pill header-status ${runInfo.cssClass}">${runInfo.label}</span>
            </div>
        </div>
    </header>

    <main class="container">
        ${this.generateMetaSection(browserName, platform)}
        ${this.generateDashboard()}
        ${this.generateSuiteStatus()}
        ${this.generateRunStatus()}
        ${this.generateFilters()}
        ${this.generateTestTable()}
    </main>

    <div id="screenshotModal" class="modal">
        <span class="modal-close">&times;</span>
        <img id="modalImage" class="modal-content" src="" alt="Screenshot">
    </div>

    <footer class="report-footer">
        <p>Designed by Madhukaran Reddy</p>
    </footer>

    <script>
        ${this.getScripts()}
    </script>
</body>
</html>`;
    }

    private generateMetaSection(browserName: string, platform: string): string {
        const env = process.env.TEST_ENV || process.env.APP_ENV || 'QA';
        const totalDuration = Math.max(0, this.endTime.getTime() - this.startTime.getTime());
        const passRate = this.suiteStats.total > 0
            ? ((this.suiteStats.passed / this.suiteStats.total) * 100).toFixed(1)
            : '0.0';
        const executedBy = process.env.TEST_AUTHOR || 'Madhukaran Reddy';

        const metaItems: string[] = [
            `<div class="meta-item"><span class="meta-label">Environment</span><span class="env-badge">${this.escapeHtml(env.toUpperCase())}</span></div>`,
            `<div class="meta-item"><span class="meta-label">Browser</span><span class="browser-badge">${this.escapeHtml(browserName)}</span></div>`,
            `<div class="meta-item"><span class="meta-label">Platform</span><span class="meta-value">${platform}</span></div>`,
            `<div class="meta-item"><span class="meta-label">Workers</span><span class="meta-value">${this.config.workers || 1}</span></div>`,
            `<div class="meta-item"><span class="meta-label">Run ID</span><span class="meta-value mono">${this.runId}</span></div>`,
            `<div class="meta-item"><span class="meta-label">Started</span><span class="meta-value">${this.formatTime(this.startTime)}</span></div>`,
            `<div class="meta-item"><span class="meta-label">Executed By</span><span class="meta-value">${this.escapeHtml(executedBy)}</span></div>`,
        ];

        if (this.runStatus !== 'running') {
            metaItems.splice(6, 0, `<div class="meta-item"><span class="meta-label">Finished</span><span class="meta-value">${this.formatTime(this.endTime)}</span></div>`);
        }

        if (process.env.GITHUB_ACTIONS === 'true') {
            const serverUrl = (process.env.GITHUB_SERVER_URL || 'https://github.com').replace(/\/$/, '');
            const repo = process.env.GITHUB_REPOSITORY || '';
            const githubRunId = process.env.GITHUB_RUN_ID || '';
            const runUrl = repo && githubRunId ? `${serverUrl}/${repo}/actions/runs/${githubRunId}` : '';
            const branch = process.env.GITHUB_REF_NAME || '';
            const sha = (process.env.GITHUB_SHA || '').slice(0, 7);

            if (branch) metaItems.push(`<div class="meta-item"><span class="meta-label">Branch</span><span class="meta-value mono">${this.escapeHtml(branch)}</span></div>`);
            if (sha) metaItems.push(`<div class="meta-item"><span class="meta-label">Commit</span><span class="meta-value mono">${this.escapeHtml(sha)}</span></div>`);
            if (runUrl) metaItems.push(`<div class="meta-item"><span class="meta-label">CI Run</span><a class="meta-link" href="${this.escapeHtml(runUrl)}" target="_blank" rel="noopener">Open run ↗</a></div>`);
        }

        return `
        <!-- Summary Cards -->
        <section class="stats-dashboard">
            <div class="stat-card total">
                <div class="stat-label">Total Tests</div>
                <div class="stat-value">${this.suiteStats.total}</div>
            </div>
            <div class="stat-card passed">
                <div class="stat-label">Passed</div>
                <div class="stat-value">${this.suiteStats.passed}</div>
            </div>
            <div class="stat-card failed">
                <div class="stat-label">Failed</div>
                <div class="stat-value">${this.suiteStats.failed}</div>
            </div>
            <div class="stat-card flaky" title="Tests that passed only after a retry (already included in Passed)">
                <div class="stat-label">Flaky</div>
                <div class="stat-value">${this.suiteStats.flaky}</div>
            </div>
            <div class="stat-card skipped">
                <div class="stat-label">Skipped</div>
                <div class="stat-value">${this.suiteStats.skipped}</div>
            </div>
            <div class="stat-card rate">
                <div class="stat-label">Pass Rate</div>
                <div class="stat-value">${passRate}%</div>
            </div>
            <div class="stat-card duration">
                <div class="stat-label">Total Duration</div>
                <div class="stat-value stat-value-sm">${this.formatDuration(totalDuration)}</div>
            </div>
        </section>

        <!-- Execution Metadata -->
        <section class="meta-section">
            ${metaItems.join('\n            ')}
        </section>`;
    }

    private generateSuiteStatus(): string {
        // Combined into meta section - return empty
        return '';
    }

    private generateRunStatus(): string {
        // Combined into meta section - return empty
        return '';
    }

    private generateFilters(): string {
        const tags = Array.from(
            new Set(this.testResults.flatMap(test => test.tags.map(tag => tag.toLowerCase())))
        ).sort();

        return `
        <section class="filters">
            <div class="filter-group">
                <span class="filter-title">Status</span>
                <label class="filter-chip"><input type="checkbox" class="status-filter" value="all" checked onchange="filterByStatus(this)"><span>All</span></label>
                <label class="filter-chip"><input type="checkbox" class="status-filter" value="passed" onchange="filterByStatus(this)"><span>Passed</span></label>
                <label class="filter-chip"><input type="checkbox" class="status-filter" value="failed" onchange="filterByStatus(this)"><span>Failed</span></label>
                <label class="filter-chip"><input type="checkbox" class="status-filter" value="skipped" onchange="filterByStatus(this)"><span>Skipped</span></label>
            </div>
            <div class="filter-group">
                <span class="filter-title">Tags</span>
                <label class="filter-chip"><input type="checkbox" class="group-filter" value="all" checked onchange="filterByGroup(this)"><span>All</span></label>
                ${tags.map(tag => `<label class="filter-chip"><input type="checkbox" class="group-filter" value="${this.escapeHtml(tag)}" onchange="filterByGroup(this)"><span>${this.escapeHtml(tag)}</span></label>`).join('\n                ')}
            </div>
        </section>`;
    }

    private generateTestTable(): string {
        let html = '<div class="test-table-container">';

        html += `
        <table class="test-table">
            <thead>
                <tr>
                    <th>S.No</th>
                    <th>Suite</th>
                    <th>Test Name</th>
                    <th>Tags</th>
                    <th>File</th>
                    <th>Start Time</th>
                    <th>End Time</th>
                    <th>Duration</th>
                    <th>Retries</th>
                    <th>Status</th>
                    <th>Screenshot</th>
                    <th>Video</th>
                    <th>Trace</th>
                </tr>
            </thead>
            <tbody>`;

        let serialNo = 1;

        for (const test of this.testResults) {
            const isRunning = !!test.running;
            const isFailed = test.status === 'failed' || test.status === 'timedOut';
            const statusClass = isRunning ? 'running' : test.status === 'passed' ? 'passed' : isFailed ? 'failed' : 'skipped';
            const statusText = isRunning
                ? 'Running'
                : test.status === 'passed'
                    ? 'Passed'
                    : isFailed
                        ? (test.status === 'timedOut' ? 'Timed Out' : 'Failed')
                        : 'Skipped';
            const duration = isRunning ? '—' : this.formatDuration(test.duration);
            const tagsData = this.escapeHtml(test.tags.join(',').toLowerCase());
            const suiteName = this.getSuiteName(test);
            const retriesCell = test.retry > 0
                ? `<span class="retry-badge">${test.retry}</span>`
                : '<span class="retry-zero">0</span>';

            const firstScreenshot = test.screenshots[0]?.path || (test.steps.find(s => s.screenshot)?.screenshot) || '';

            html += `
                <tr class="test-row ${statusClass}" data-test-id="${test.id}" data-tags="${tagsData}">
                    <td class="col-sno">${serialNo}</td>
                    <td class="col-suite">${this.escapeHtml(suiteName)}</td>
                    <td class="col-testname">
                        <span class="test-name-link" onclick="toggleTestDetail('${test.id}')">${this.escapeHtml(this.getDisplayTitle(test.title))}</span>
                    </td>
                    <td class="col-tags"><div class="tag-list">${test.tags.map(t => `<span class="tag">${this.escapeHtml(t)}</span>`).join('')}</div></td>
                    <td class="col-file" title="${this.escapeHtml(test.file)}">
                        <span class="file-name">${this.escapeHtml(test.fileName)}</span><span class="file-line">:${test.line}</span>
                    </td>
                    <td class="col-starttime">${this.formatClockTime(test.startedAt)}</td>
                    <td class="col-endtime">${test.endedAt ? this.formatClockTime(test.endedAt) : '—'}</td>
                    <td class="col-duration">${duration}</td>
                    <td class="col-retries">${retriesCell}</td>
                    <td class="col-status">
                        <span class="status-badge ${statusClass}">${statusText}</span>${test.flaky ? '<span class="flaky-chip">Flaky</span>' : ''}
                    </td>
                    <td class="col-screenshot">
                        ${firstScreenshot ? `<a href="${firstScreenshot}" target="_blank" class="action-link screenshot screenshot-link">View</a>` : '<span class="na">—</span>'}
                    </td>
                    <td class="col-video">
                        ${test.video ? `<a href="${test.video}" target="_blank" class="action-link video">Play</a>` : '<span class="na">—</span>'}
                    </td>
                    <td class="col-trace">
                        ${test.trace ? `<a href="${test.trace}" target="_blank" class="action-link trace">Open</a>` : '<span class="na">—</span>'}
                    </td>
                </tr>
                <tr class="test-detail-row" id="detail-row-${test.id}" style="display: none;">
                    <td colspan="13">
                        <div class="test-detail" id="detail-${test.id}">
                            ${this.generateTestDetailPanel(test)}
                        </div>
                    </td>
                </tr>`;

            serialNo++;
        }

        html += `
            </tbody>
        </table>
        </div>`;

        return html;
    }

    private generateTestDetailPanel(test: TestData): string {
        let html = '<div class="detail-panel">';

        if (test.error) {
            html += `
            <div class="detail-section error-section">
                <div class="section-header" onclick="toggleSection(this)">
                    <span class="section-arrow">▼</span> Errors
                </div>
                <div class="section-content">
                    <div class="error-box">
                        <pre class="error-message">${this.escapeHtml(test.error)}</pre>
                        ${test.errorStack ? `<details class="stack-details"><summary>Call Stack</summary><pre class="stack-trace-content">${this.escapeHtml(test.errorStack)}</pre></details>` : ''}
                    </div>
                </div>
            </div>`;
        }

        if (test.steps.length > 0) {
            html += `
            <div class="detail-section steps-section">
                <div class="section-header" onclick="toggleSection(this)">
                    <span class="section-arrow">▼</span> Test Steps
                </div>
                <div class="section-content">
                    <div class="steps-list">`;

            for (let stepIndex = 0; stepIndex < test.steps.length; stepIndex++) {
                const step = test.steps[stepIndex];
                const stepIcon = step.status === 'passed' ? '✓' : '✗';
                const stepClass = step.status;
                const stepId = `step-${test.id}-${stepIndex}`;

                html += `
                    <div class="step-item-container">
                        <div class="step-item ${stepClass} expandable" onclick="toggleStepDetails(this, '${stepId}-details')">
                            <span class="step-expand-icon">▶</span>
                            <span class="step-icon ${stepClass}">${stepIcon}</span>
                            <span class="step-name">${this.escapeHtml(step.title)}</span>
                            <span class="step-time">${this.formatDuration(step.duration)}</span>
                        </div>
                        <div id="${stepId}-details" class="step-details" style="display: none;">
                            <div class="step-meta">
                                <span class="step-meta-item">⏱️ Started: ${step.startTime || 'N/A'}</span>
                                <span class="step-meta-item">⏳ Duration: ${this.formatDuration(step.duration)}</span>
                                <span class="step-meta-item">🎬 Video: ${this.formatVideoTime(step.videoStartTime || 0)} - ${this.formatVideoTime(step.videoEndTime || 0)}</span>
                            </div>`;

                if (step.consoleLogs && step.consoleLogs.length > 0) {
                    html += `
                            <div class="step-console">
                                <div class="step-console-header">📋 Console Output (${step.consoleLogs.length} lines)</div>
                                <div class="step-console-content">`;
                    for (const log of step.consoleLogs) {
                        html += `<div class="console-line">${this.escapeHtml(log)}</div>`;
                    }
                    html += `
                                </div>
                            </div>`;
                }

                if (step.screenshot) {
                    html += `
                            <div class="step-screenshot">
                                <div class="step-screenshot-header">📷 Screenshot</div>
                                <a href="${step.screenshot}" target="_blank">
                                    <img src="${step.screenshot}" alt="Step Screenshot" class="step-screenshot-img"/>
                                </a>
                            </div>`;
                }

                if (step.error) {
                    html += `
                            <div class="step-error">
                                <div class="step-error-header">❌ Error</div>
                                <div class="step-error-message">${this.escapeHtml(step.error)}</div>
                            </div>`;
                    if (step.stackTrace) {
                        html += `
                            <div class="step-stack-trace">
                                <div class="step-stack-header">📜 Stack Trace</div>
                                <pre class="step-stack-content">${this.escapeHtml(step.stackTrace)}</pre>
                            </div>`;
                    }
                }

                html += `
                        </div>
                    </div>`;
            }

            html += `
                    </div>
                </div>
            </div>`;
        }

        if (test.screenshots.length > 0) {
            html += `
            <div class="detail-section screenshots-section">
                <div class="section-header" onclick="toggleSection(this)">
                    <span class="section-arrow">▼</span> Screenshots
                </div>
                <div class="section-content">
                    <div class="screenshots-grid">`;

            for (const screenshot of test.screenshots) {
                html += `
                    <div class="screenshot-item">
                        <a href="${screenshot.path}" target="_blank" class="screenshot-link">
                            <img src="${screenshot.path}" alt="${screenshot.name}" class="screenshot-preview"/>
                        </a>
                        <div class="screenshot-name">📎 ${this.escapeHtml(screenshot.name)}</div>
                    </div>`;
            }

            html += `
                    </div>
                </div>
            </div>`;
        }

        if (test.trace) {
            html += `
            <div class="detail-section traces-section">
                <div class="section-header" onclick="toggleSection(this)">
                    <span class="section-arrow">▼</span> Traces
                </div>
                <div class="section-content">
                    <a href="${test.trace}" download class="trace-download">📁 trace</a>
                </div>
            </div>`;
        }

        if (test.video) {
            html += `
            <div class="detail-section videos-section">
                <div class="section-header" onclick="toggleSection(this)">
                    <span class="section-arrow">▼</span> Videos
                </div>
                <div class="section-content">
                    <video controls class="test-video" src="${test.video}"></video>
                    <div class="video-link"><a href="${test.video}" target="_blank">📎 video</a></div>
                </div>
            </div>`;
        }

        html += '</div>';
        return html;
    }

    private escapeHtml(text: string): string {
        return text
            .replace(/\u001b\[[0-9;]*m/g, '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    private getStyles(): string {
        return `
        :root {
            --bg: #f4f6fa;
            --surface: #ffffff;
            --border: #e5e9f2;
            --ink: #0f172a;
            --ink-soft: #334155;
            --muted: #64748b;
            --faint: #94a3b8;
            --accent: #0f766e;
            --accent-strong: #0d9488;
            --accent-soft: #ccfbf1;
            --success: #059669;
            --success-soft: #d1fae5;
            --danger: #dc2626;
            --danger-soft: #fee2e2;
            --warning: #d97706;
            --warning-soft: #fef3c7;
            --info: #2563eb;
            --info-soft: #dbeafe;
            --violet: #7c3aed;
            --violet-soft: #ede9fe;
            --shadow-xs: 0 1px 2px rgba(15, 23, 42, 0.04);
            --shadow-sm: 0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04);
            --shadow-md: 0 10px 30px -12px rgba(15, 23, 42, 0.18);
            --radius-sm: 8px;
            --radius: 12px;
            --radius-lg: 18px;
        }

        * { margin: 0; padding: 0; box-sizing: border-box; }

        body {
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            font-size: 14px;
            line-height: 1.6;
            color: var(--ink-soft);
            background: var(--bg);
            min-height: 100vh;
            -webkit-font-smoothing: antialiased;
        }

        .mono { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; }

        /* ========== HEADER ========== */
        .report-header {
            background: radial-gradient(1100px 380px at 12% -10%, rgba(16, 185, 129, 0.22), transparent 60%),
                        linear-gradient(135deg, #0b1220 0%, #101c30 52%, #0f2a2a 100%);
            color: #ffffff;
            border-bottom: 3px solid transparent;
            border-image: linear-gradient(90deg, #10b981, #0ea5e9, #6366f1) 1;
        }
        .header-inner {
            max-width: 1600px;
            margin: 0 auto;
            padding: 28px 32px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 20px;
            flex-wrap: wrap;
        }
        .header-brand { display: flex; align-items: center; gap: 16px; }
        .brand-mark {
            width: 46px;
            height: 46px;
            border-radius: 14px;
            display: flex;
            align-items: center;
            justify-content: center;
            color: #062a22;
            background: linear-gradient(135deg, #6ee7b7 0%, #10b981 55%, #34d399 100%);
            box-shadow: 0 8px 24px rgba(16, 185, 129, 0.35);
            flex-shrink: 0;
        }
        .report-header h1 { font-size: 24px; font-weight: 700; letter-spacing: -0.4px; }
        .header-subtitle { margin-top: 2px; font-size: 13px; color: #9fb0c9; letter-spacing: 0.2px; }
        .header-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
        .header-pill {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 6px 12px;
            border-radius: 999px;
            font-size: 12px;
            font-weight: 500;
            color: #d7e0ef;
            background: rgba(255, 255, 255, 0.07);
            border: 1px solid rgba(255, 255, 255, 0.12);
            font-family: 'JetBrains Mono', ui-monospace, monospace;
        }
        .header-status {
            font-family: 'Inter', sans-serif;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.6px;
            padding: 6px 14px;
        }
        .header-status.passed { color: #062a22; background: linear-gradient(135deg, #6ee7b7, #10b981); border-color: transparent; }
        .header-status.failed { color: #ffffff; background: linear-gradient(135deg, #f87171, #ef4444); border-color: transparent; }
        .header-status.skipped { color: #1e293b; background: #cbd5e1; border-color: transparent; }
        .header-status.running { color: #1e3a8a; background: #bfdbfe; border-color: transparent; }

        /* ========== LAYOUT ========== */
        .container { max-width: 1600px; margin: 0 auto; padding: 28px 32px 48px; }

        /* ========== STAT CARDS ========== */
        .stats-dashboard {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(165px, 1fr));
            gap: 16px;
            margin-bottom: 20px;
        }
        .stat-card {
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: var(--radius);
            padding: 18px 20px;
            box-shadow: var(--shadow-sm);
            position: relative;
            overflow: hidden;
            transition: transform 0.18s ease, box-shadow 0.18s ease;
        }
        .stat-card::before {
            content: '';
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            height: 3px;
            background: var(--faint);
        }
        .stat-card:hover { transform: translateY(-2px); box-shadow: var(--shadow-md); }
        .stat-card.total::before { background: linear-gradient(90deg, #64748b, #94a3b8); }
        .stat-card.passed::before { background: linear-gradient(90deg, #10b981, #34d399); }
        .stat-card.failed::before { background: linear-gradient(90deg, #ef4444, #f87171); }
        .stat-card.flaky::before { background: linear-gradient(90deg, #f59e0b, #fbbf24); }
        .stat-card.skipped::before { background: linear-gradient(90deg, #94a3b8, #cbd5e1); }
        .stat-card.rate::before { background: linear-gradient(90deg, #0f766e, #2dd4bf); }
        .stat-card.duration::before { background: linear-gradient(90deg, #4f46e5, #818cf8); }
        .stat-label {
            font-size: 11px;
            font-weight: 600;
            color: var(--muted);
            text-transform: uppercase;
            letter-spacing: 0.7px;
        }
        .stat-value {
            margin-top: 6px;
            font-size: 30px;
            font-weight: 800;
            color: var(--ink);
            line-height: 1.1;
            letter-spacing: -0.5px;
        }
        .stat-value-sm { font-size: 22px; line-height: 1.35; }
        .stat-card.passed .stat-value { color: var(--success); }
        .stat-card.failed .stat-value { color: var(--danger); }
        .stat-card.flaky .stat-value { color: var(--warning); }

        /* ========== META SECTION ========== */
        .meta-section {
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: var(--radius);
            box-shadow: var(--shadow-sm);
            padding: 18px 22px;
            margin-bottom: 20px;
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
            gap: 14px 24px;
            align-items: center;
        }
        .meta-item { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
        .meta-label { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: var(--faint); }
        .meta-value { font-weight: 600; color: var(--ink); font-size: 13px; overflow-wrap: anywhere; }
        .meta-link { font-weight: 600; font-size: 13px; color: var(--accent); text-decoration: none; }
        .meta-link:hover { text-decoration: underline; }
        .env-badge, .browser-badge {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 4px 12px;
            border-radius: 999px;
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            width: fit-content;
        }
        .env-badge { background: var(--accent-soft); color: #0f766e; border: 1px solid rgba(13, 148, 136, 0.25); }
        .browser-badge { background: #eef2f7; color: var(--ink-soft); border: 1px solid var(--border); }

        /* ========== DASHBOARD ========== */
        .dashboard-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 18px;
            margin-bottom: 20px;
        }
        .dashboard-card {
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: var(--radius);
            padding: 18px 20px 16px;
            height: 330px;
            display: flex;
            flex-direction: column;
            box-shadow: var(--shadow-sm);
            transition: box-shadow 0.18s ease;
        }
        .dashboard-card:hover { box-shadow: var(--shadow-md); }
        .dashboard-card-header { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
        .dashboard-card-title { color: var(--ink); font-size: 15px; font-weight: 600; }
        .dashboard-card-subtitle { color: var(--faint); font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.7px; }
        .chart-container { position: relative; flex: 1; min-height: 0; }
        .chart-container canvas { max-width: 100%; max-height: 100%; }
        .chart-container-doughnut { display: flex; align-items: center; justify-content: center; }
        .chart-center-text {
            position: absolute;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            margin-top: -14px;
            text-align: center;
            pointer-events: none;
        }
        .chart-center-value { font-size: 26px; font-weight: 800; color: var(--ink); letter-spacing: -0.5px; }
        .chart-center-label { font-size: 10px; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: 0.7px; margin-top: 2px; }

        /* ========== FILTERS ========== */
        .filters {
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: var(--radius);
            box-shadow: var(--shadow-sm);
            padding: 14px 20px;
            margin-bottom: 20px;
            display: flex;
            flex-direction: column;
            gap: 10px;
        }
        .filter-group { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .filter-title {
            font-size: 10px;
            font-weight: 700;
            letter-spacing: 0.9px;
            text-transform: uppercase;
            color: var(--faint);
            min-width: 52px;
        }
        .filter-chip {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 4px 12px;
            border-radius: 999px;
            border: 1px solid var(--border);
            background: #f8fafc;
            color: var(--ink-soft);
            font-size: 12px;
            font-weight: 500;
            cursor: pointer;
            transition: all 0.15s ease;
            user-select: none;
        }
        .filter-chip:hover { border-color: var(--accent-strong); color: var(--accent); }
        .filter-chip input[type="checkbox"] { accent-color: var(--accent); width: 13px; height: 13px; cursor: pointer; }
        .filter-chip:has(input:checked) { background: var(--accent-soft); border-color: rgba(13, 148, 136, 0.45); color: #0f766e; font-weight: 600; }

        /* ========== TEST TABLE ========== */
        .test-table-container {
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: var(--radius);
            box-shadow: var(--shadow-sm);
            overflow-x: auto;
            -webkit-overflow-scrolling: touch;
        }
        .test-table { width: 100%; min-width: 1200px; border-collapse: collapse; font-size: 13px; }
        .test-table thead { background: #0f172a; }
        .test-table th {
            position: sticky;
            top: 0;
            z-index: 5;
            padding: 12px;
            text-align: left;
            font-weight: 600;
            font-size: 10px;
            text-transform: uppercase;
            letter-spacing: 0.8px;
            color: #cbd5e1;
            white-space: nowrap;
            background: #0f172a;
        }
        .test-table td { padding: 12px; border-bottom: 1px solid #eef2f7; vertical-align: top; word-break: break-word; }
        .test-row { background: var(--surface); transition: background 0.15s ease; }
        .test-row:hover { background: #f8fafc !important; }
        .test-row.failed { background: #fff8f8; box-shadow: inset 3px 0 0 #ef4444; }
        .test-row.failed:hover { background: #fef2f2 !important; }
        .test-row.passed { box-shadow: inset 3px 0 0 #10b981; }
        .test-row.skipped { box-shadow: inset 3px 0 0 #cbd5e1; }
        .test-row.running { box-shadow: inset 3px 0 0 #3b82f6; }
        .col-sno { width: 44px; text-align: center; color: var(--faint); font-weight: 600; font-size: 12px; }
        .col-suite { min-width: 105px; max-width: 175px; color: var(--ink-soft); font-size: 12px; }
        .col-testname { min-width: 210px; max-width: 340px; }
        .col-tags { min-width: 108px; max-width: 185px; }
        .col-file { min-width: 145px; max-width: 200px; }
        .col-starttime, .col-endtime { width: 84px; font-size: 11px; color: var(--muted); font-family: 'JetBrains Mono', ui-monospace, monospace; white-space: nowrap; }
        .col-duration { width: 72px; text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .col-retries { width: 58px; text-align: center; }
        .col-status { width: 118px; text-align: center; white-space: nowrap; }
        .col-screenshot, .col-video, .col-trace { width: 74px; text-align: center; }
        .test-name-link {
            color: var(--ink);
            cursor: pointer;
            font-weight: 600;
            transition: color 0.15s;
            display: -webkit-box;
            overflow: hidden;
            text-overflow: ellipsis;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
        }
        .test-name-link:hover { color: var(--accent); }
        .file-name { font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 11px; color: var(--muted); }
        .file-line { font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 11px; color: var(--faint); }
        .tag-list { display: flex; flex-wrap: wrap; gap: 4px; }
        .tag {
            display: inline-block;
            padding: 2px 8px;
            border-radius: 999px;
            font-size: 10px;
            font-weight: 600;
            letter-spacing: 0.2px;
            background: #eef2f7;
            color: #475569;
        }
        .retry-badge {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-width: 24px;
            height: 22px;
            border-radius: 999px;
            background: var(--warning-soft);
            color: #b45309;
            font-weight: 700;
            font-size: 11px;
            padding: 0 6px;
        }
        .retry-zero { color: var(--faint); font-size: 12px; }
        .status-badge {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            padding: 4px 12px;
            border-radius: 999px;
            font-weight: 700;
            font-size: 11px;
            letter-spacing: 0.3px;
        }
        .status-badge.passed { background: var(--success-soft); color: #047857; }
        .status-badge.failed { background: var(--danger-soft); color: #b91c1c; }
        .status-badge.skipped { background: #f1f5f9; color: #64748b; }
        .status-badge.running { background: var(--info-soft); color: #1d4ed8; }
        .flaky-chip {
            display: inline-block;
            margin-left: 6px;
            padding: 2px 7px;
            border-radius: 999px;
            font-size: 9px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            background: var(--warning-soft);
            color: #b45309;
        }
        .action-link {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
            padding: 4px 10px;
            border-radius: 7px;
            border: 1px solid var(--border);
            background: #ffffff;
            color: var(--ink-soft);
            font-size: 11px;
            font-weight: 600;
            text-decoration: none;
            transition: all 0.15s;
            white-space: nowrap;
        }
        .action-link:hover { background: var(--ink); color: #ffffff; border-color: var(--ink); }
        .action-link.screenshot { color: #0f766e; border-color: #c7ebe6; background: #f2fbf9; }
        .action-link.screenshot:hover { background: #0f766e; color: #ffffff; border-color: #0f766e; }
        .action-link.video { color: #b45309; border-color: #fde9c8; background: #fffaf2; }
        .action-link.video:hover { background: #d97706; color: #ffffff; border-color: #d97706; }
        .action-link.trace { color: #6d28d9; border-color: #e4dbfa; background: #f8f5ff; }
        .action-link.trace:hover { background: #7c3aed; color: #ffffff; border-color: #7c3aed; }
        .na { color: var(--faint); font-size: 12px; }

        /* ========== TEST DETAIL PANEL ========== */
        .test-detail-row { background: #f8fafc !important; }
        .test-detail-row td { padding: 0 !important; border-bottom: 1px solid var(--border); }
        .test-detail {
            margin: 16px 20px 20px;
            border-radius: var(--radius);
            background: var(--surface);
            border: 1px solid var(--border);
            box-shadow: var(--shadow-xs);
            overflow: hidden;
        }
        .detail-panel { padding: 0; }
        .detail-section { border-bottom: 1px solid var(--border); }
        .detail-section:last-child { border-bottom: none; }
        .section-header {
            padding: 12px 18px;
            background: #f8fafc;
            cursor: pointer;
            font-weight: 600;
            font-size: 13px;
            color: var(--ink);
            display: flex;
            align-items: center;
            gap: 8px;
            transition: background 0.15s;
        }
        .section-header:hover { background: #f1f5f9; }
        .section-arrow { font-size: 10px; color: var(--faint); transition: transform 0.2s; }
        .section-collapsed .section-arrow { transform: rotate(-90deg); }
        .section-collapsed .section-content { display: none; }
        .section-content { padding: 18px; }

        /* Error Section */
        .error-section .section-header { background: #fef2f2; color: #b91c1c; }
        .error-box {
            background: #fffafa;
            border: 1px solid #fecaca;
            border-radius: var(--radius-sm);
            padding: 14px 16px;
            border-left: 3px solid var(--danger);
        }
        .error-message {
            margin: 0;
            color: #b91c1c;
            font-family: 'JetBrains Mono', monospace;
            font-size: 12.5px;
            white-space: pre-wrap;
            word-break: break-word;
            line-height: 1.7;
        }
        .stack-details { margin-top: 12px; }
        .stack-details summary { cursor: pointer; color: var(--muted); font-size: 12px; font-weight: 600; padding: 6px 0; }
        .stack-trace-content {
            margin: 10px 0 0;
            padding: 14px 16px;
            background: #0f172a;
            color: #a7f3d0;
            font-family: 'JetBrains Mono', monospace;
            font-size: 11.5px;
            border-radius: var(--radius-sm);
            overflow: auto;
            max-height: 300px;
            line-height: 1.65;
        }

        /* Steps Section */
        .steps-list { background: var(--surface); border-radius: var(--radius-sm); border: 1px solid var(--border); overflow: hidden; }
        .step-item-container { border-bottom: 1px solid #eef2f7; }
        .step-item-container:last-child { border-bottom: none; }
        .step-item { display: flex; align-items: center; padding: 12px 14px; transition: background 0.15s; }
        .step-item.expandable { cursor: pointer; }
        .step-item.expandable:hover { background: #f8fafc; }
        .step-item.failed { background: #fef2f2; }
        .step-expand-icon { width: 18px; font-size: 9px; color: var(--faint); transition: transform 0.2s; }
        .step-item.expanded .step-expand-icon { transform: rotate(90deg); }
        .step-icon {
            width: 24px;
            height: 24px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            margin-right: 10px;
            font-size: 12px;
            flex-shrink: 0;
        }
        .step-icon.passed { background: var(--success-soft); color: var(--success); }
        .step-icon.failed { background: var(--danger-soft); color: var(--danger); }
        .step-name { flex: 1; font-size: 13px; font-weight: 500; color: var(--ink); }
        .step-time {
            color: var(--muted);
            font-size: 11px;
            font-family: 'JetBrains Mono', monospace;
            background: #f1f5f9;
            padding: 3px 9px;
            border-radius: 999px;
            white-space: nowrap;
        }
        .step-details { background: #f8fafc; border-top: 1px solid #eef2f7; padding: 14px 16px 14px 52px; }
        .step-meta {
            display: flex;
            flex-wrap: wrap;
            gap: 18px;
            color: var(--muted);
            font-size: 11.5px;
            margin-bottom: 14px;
            padding-bottom: 10px;
            border-bottom: 1px dashed var(--border);
        }
        .step-meta-item { display: flex; align-items: center; gap: 5px; }
        .step-console { margin-bottom: 14px; }
        .step-console-header { font-weight: 600; color: var(--ink); margin-bottom: 8px; font-size: 12.5px; }
        .step-console-content {
            background: #0f172a;
            color: #a7f3d0;
            padding: 14px 16px;
            border-radius: var(--radius-sm);
            font-family: 'JetBrains Mono', monospace;
            font-size: 11.5px;
            line-height: 1.65;
            max-height: 280px;
            overflow-y: auto;
        }
        .console-line { padding: 3px 0; border-bottom: 1px solid rgba(255, 255, 255, 0.05); }
        .console-line:last-child { border-bottom: none; }
        .step-screenshot { margin-bottom: 14px; }
        .step-screenshot-header { font-weight: 600; color: var(--ink); margin-bottom: 8px; font-size: 12.5px; }
        .step-screenshot-img { max-width: 100%; max-height: 250px; border: 1px solid var(--border); border-radius: var(--radius-sm); box-shadow: var(--shadow-sm); }
        .step-error { margin-bottom: 14px; }
        .step-error-header { font-weight: 600; color: var(--danger); margin-bottom: 8px; font-size: 12.5px; }
        .step-error-message {
            background: #fef2f2;
            color: #b91c1c;
            padding: 12px 14px;
            border-radius: var(--radius-sm);
            font-family: 'JetBrains Mono', monospace;
            font-size: 11.5px;
            border-left: 3px solid var(--danger);
        }
        .step-stack-trace { margin-top: 10px; }
        .step-stack-header { font-weight: 600; color: var(--warning); margin-bottom: 8px; font-size: 12.5px; }
        .step-stack-content {
            background: #fffbeb;
            color: #92400e;
            padding: 12px 14px;
            border-radius: var(--radius-sm);
            font-family: 'JetBrains Mono', monospace;
            font-size: 11px;
            max-height: 200px;
            overflow-y: auto;
            margin: 0;
            border-left: 3px solid var(--warning);
        }

        /* Screenshots Grid */
        .screenshots-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 18px; }
        .screenshot-item {
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: var(--radius);
            overflow: hidden;
            transition: transform 0.18s ease, box-shadow 0.18s ease;
        }
        .screenshot-item:hover { transform: translateY(-3px); box-shadow: var(--shadow-md); }
        .screenshots-grid .screenshot-link { display: block; }
        .screenshot-preview { width: 100%; height: 160px; object-fit: cover; display: block; }
        .screenshot-name { padding: 10px 12px; font-size: 11.5px; color: var(--muted); border-top: 1px solid #eef2f7; font-weight: 500; }

        /* Trace & Video */
        .trace-download {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 10px 16px;
            background: var(--violet-soft);
            color: var(--violet);
            text-decoration: none;
            border-radius: var(--radius-sm);
            font-size: 12.5px;
            font-weight: 600;
            transition: all 0.15s;
            border: 1px solid #e4dbfa;
        }
        .trace-download:hover { background: var(--violet); color: #ffffff; border-color: var(--violet); }
        .test-video { max-width: 100%; max-height: 450px; border-radius: var(--radius); box-shadow: var(--shadow-md); }
        .video-link { margin-top: 10px; font-size: 12.5px; }
        .video-link a { color: var(--accent); font-weight: 600; }

        /* ========== MODAL ========== */
        .modal {
            display: none;
            position: fixed;
            z-index: 1000;
            left: 0;
            top: 0;
            width: 100%;
            height: 100%;
            background-color: rgba(2, 6, 23, 0.92);
            justify-content: center;
            align-items: center;
            backdrop-filter: blur(4px);
        }
        .modal.active { display: flex; }
        .modal-content { max-width: 95%; max-height: 95%; object-fit: contain; border-radius: var(--radius); box-shadow: 0 24px 80px rgba(0, 0, 0, 0.5); }
        .modal-close { position: absolute; top: 20px; right: 30px; color: #ffffff; font-size: 38px; cursor: pointer; transition: color 0.15s, transform 0.15s; }
        .modal-close:hover { color: #6ee7b7; transform: scale(1.1); }

        /* ========== FOOTER ========== */
        .report-footer {
            text-align: center;
            padding: 24px 20px;
            margin-top: 8px;
            border-top: 1px solid var(--border);
            background: var(--surface);
            color: var(--muted);
        }
        .report-footer p { font-size: 12.5px; letter-spacing: 0.2px; }

        /* ========== RESPONSIVE ========== */
        @media (max-width: 1200px) {
            .container { padding: 22px 20px 40px; }
            .header-inner { padding: 24px 20px; }
        }
        @media (max-width: 992px) {
            .dashboard-grid { grid-template-columns: 1fr; }
        }
        @media (max-width: 768px) {
            .report-header h1 { font-size: 20px; }
            .stats-dashboard { grid-template-columns: repeat(2, minmax(0, 1fr)); }
            .meta-section { grid-template-columns: repeat(2, minmax(0, 1fr)); }
            .dashboard-card { height: 300px; }
            .filters { padding: 12px 14px; }
            .test-detail { margin: 10px; }
            .step-details { padding-left: 16px; }
        }
        `;
    }

    private getScripts(): string {
        return `
        function toggleFileGroup(header) {
            const fileGroup = header.parentElement;
            fileGroup.classList.toggle('collapsed');
        }

        function toggleTestDetail(testId) {
            const detailRow = document.getElementById('detail-row-' + testId);
            if (detailRow) {
                detailRow.style.display = detailRow.style.display === 'none' ? 'table-row' : 'none';
            }
        }

        function toggleSection(header) {
            const section = header.parentElement;
            section.classList.toggle('section-collapsed');
        }

        function toggleStepDetails(stepElement, detailsId) {
            const details = document.getElementById(detailsId);
            if (details) {
                if (details.style.display === 'none') {
                    details.style.display = 'block';
                    stepElement.classList.add('expanded');
                } else {
                    details.style.display = 'none';
                    stepElement.classList.remove('expanded');
                }
            }
        }

        function filterByStatus(checkbox) {
            const allCheckbox = document.querySelector('.status-filter[value="all"]');
            if (checkbox.value === 'all') {
                if (checkbox.checked) {
                    document.querySelectorAll('.status-filter:not([value="all"])').forEach(cb => cb.checked = false);
                }
            } else {
                if (checkbox.checked && allCheckbox) {
                    allCheckbox.checked = false;
                }
                const anyChecked = document.querySelectorAll('.status-filter:not([value="all"]):checked').length > 0;
                if (!anyChecked && allCheckbox) {
                    allCheckbox.checked = true;
                }
            }
            applyFilters();
        }

        function filterByGroup(checkbox) {
            const allCheckbox = document.querySelector('.group-filter[value="all"]');
            if (checkbox.value === 'all') {
                if (checkbox.checked) {
                    document.querySelectorAll('.group-filter:not([value="all"])').forEach(cb => cb.checked = false);
                }
            } else {
                if (checkbox.checked && allCheckbox) {
                    allCheckbox.checked = false;
                }
                const anyChecked = document.querySelectorAll('.group-filter:not([value="all"]):checked').length > 0;
                if (!anyChecked && allCheckbox) {
                    allCheckbox.checked = true;
                }
            }
            applyFilters();
        }

        function applyFilters() {
            const statusAll = document.querySelector('.status-filter[value="all"]')?.checked;
            const groupAll = document.querySelector('.group-filter[value="all"]')?.checked;
            const statusFilters = Array.from(document.querySelectorAll('.status-filter:not([value="all"]):checked')).map(f => f.value);
            const groupFilters = Array.from(document.querySelectorAll('.group-filter:not([value="all"]):checked')).map(f => f.value);

            document.querySelectorAll('.test-row').forEach(row => {
                let statusMatch = statusAll;
                if (!statusMatch) {
                    const rowStatus = row.classList.contains('passed') ? 'passed' :
                                       row.classList.contains('failed') ? 'failed' : 'skipped';
                    statusMatch = statusFilters.includes(rowStatus);
                }

                let groupMatch = groupAll;
                if (!groupMatch) {
                    const rowTags = (row.getAttribute('data-tags') || '')
                        .split(',')
                        .map(t => t.trim().toLowerCase())
                        .filter(Boolean);
                    groupMatch = groupFilters.some(g => rowTags.includes(g.toLowerCase()));
                }

                const testId = row.getAttribute('data-test-id');
                const detailRow = document.getElementById('detail-row-' + testId);

                const visible = statusMatch && groupMatch;
                row.style.display = visible ? '' : 'none';
                if (detailRow && !visible) {
                    detailRow.style.display = 'none';
                }
            });
        }

        document.addEventListener('DOMContentLoaded', function() {
            const modal = document.getElementById('screenshotModal');
            const modalImg = document.getElementById('modalImage');
            const closeBtn = document.querySelector('.modal-close');

            document.querySelectorAll('.screenshot-link').forEach(link => {
                link.addEventListener('click', function(e) {
                    e.preventDefault();
                    e.stopPropagation();
                    if (modal && modalImg) {
                        modal.classList.add('active');
                        modalImg.src = this.href;
                    }
                });
            });

            if (closeBtn) {
                closeBtn.addEventListener('click', function() {
                    modal.classList.remove('active');
                });
            }
            if (modal) {
                modal.addEventListener('click', function(e) {
                    if (e.target === modal) {
                        modal.classList.remove('active');
                    }
                });
            }
            document.addEventListener('keydown', function(e) {
                if (e.key === 'Escape' && modal) {
                    modal.classList.remove('active');
                }
            });

            // Auto-expand failed tests
            document.querySelectorAll('.test-row.failed').forEach(row => {
                const testId = row.getAttribute('data-test-id');
                if (testId) {
                    toggleTestDetail(testId);
                }
            });
        });

        ${this.generateCharts()}
        `;
    }
}

export default CustomReporter;

