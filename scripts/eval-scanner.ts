#!/usr/bin/env ts-node
/**
 * Qala Dosty – AI Scanner accuracy evaluation script.
 *
 * Usage:
 *   npx ts-node scripts/eval-scanner.ts
 *
 * Requirements:
 *   - Place test images in eval/images/
 *   - Labels in eval/labels.json
 *   - Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in .env
 *
 * Outputs a table of results and overall accuracy metrics.
 */

import * as fs from 'fs';
import * as path from 'path';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
const LABELS_PATH = path.join(__dirname, '..', 'eval', 'labels.json');
const IMAGES_DIR = path.join(__dirname, '..', 'eval', 'images');

type Label = {
  image: string;
  expected_status: string;
  expected_score_min: number;
  expected_score_max: number;
  expected_objects: string[];
};

type ScanResult = {
  valid: boolean;
  accessibility_score?: number;
  accessibility_status?: string;
  objects?: Array<{ type: string; condition: string; confidence: number }>;
};

async function scanImage(imagePath: string): Promise<ScanResult> {
  const imageData = fs.readFileSync(imagePath);
  const base64 = imageData.toString('base64');
  const ext = path.extname(imagePath).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';

  const response = await fetch(`${SUPABASE_URL}/functions/v1/ai-scan`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify({ base64, mime_type: mime, language: 'ru' }),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${await response.text()}`);
  }

  return response.json() as Promise<ScanResult>;
}

async function main() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    console.error('Error: EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY must be set');
    process.exit(1);
  }

  if (!fs.existsSync(LABELS_PATH)) {
    console.error('Error: eval/labels.json not found');
    process.exit(1);
  }

  const { labels } = JSON.parse(fs.readFileSync(LABELS_PATH, 'utf-8')) as { labels: Label[] };

  if (!fs.existsSync(IMAGES_DIR)) {
    fs.mkdirSync(IMAGES_DIR, { recursive: true });
    console.log('Created eval/images/ directory. Place test images there and re-run.');
    process.exit(0);
  }

  const availableImages = fs.readdirSync(IMAGES_DIR);
  const testLabels = labels.filter((l) => availableImages.includes(l.image));

  if (testLabels.length === 0) {
    console.log('No matching images found in eval/images/. Expected:', labels.map((l) => l.image).join(', '));
    process.exit(0);
  }

  console.log(`\nQala Dosty – AI Scanner Evaluation`);
  console.log(`=`.repeat(60));
  console.log(`Testing ${testLabels.length} images...\n`);

  let statusCorrect = 0;
  let scoreInRange = 0;
  let objectRecall = 0;
  const results: Array<{ image: string; pass: boolean; details: string }> = [];

  for (const label of testLabels) {
    const imagePath = path.join(IMAGES_DIR, label.image);
    process.stdout.write(`  ${label.image}... `);

    try {
      const result = await scanImage(imagePath);

      if (!result.valid) {
        console.log('SKIP (not urban)');
        results.push({ image: label.image, pass: false, details: 'Not recognized as urban scene' });
        continue;
      }

      const statusOk = result.accessibility_status === label.expected_status;
      const scoreOk =
        result.accessibility_score !== undefined &&
        result.accessibility_score >= label.expected_score_min &&
        result.accessibility_score <= label.expected_score_max;

      const detectedTypes = (result.objects ?? [])
        .filter((o) => o.condition !== 'not_detected' && o.confidence >= 0.4)
        .map((o) => o.type.toLowerCase());

      const foundObjects = label.expected_objects.filter((exp) =>
        detectedTypes.some((det) => det.includes(exp.replace('_', ' ')) || exp.includes(det))
      );
      const objRecall = label.expected_objects.length > 0
        ? foundObjects.length / label.expected_objects.length
        : 1.0;

      if (statusOk) statusCorrect++;
      if (scoreOk) scoreInRange++;
      objectRecall += objRecall;

      const pass = statusOk && scoreOk;
      const details = [
        `status: ${statusOk ? '✓' : '✗'} (got ${result.accessibility_status}, exp ${label.expected_status})`,
        `score: ${scoreOk ? '✓' : '✗'} (got ${result.accessibility_score}, range ${label.expected_score_min}–${label.expected_score_max})`,
        `objects: ${(objRecall * 100).toFixed(0)}% recall`,
      ].join(' | ');

      console.log(pass ? 'PASS' : 'FAIL');
      results.push({ image: label.image, pass, details });
    } catch (err) {
      console.log(`ERROR: ${(err as Error).message}`);
      results.push({ image: label.image, pass: false, details: `Error: ${(err as Error).message}` });
    }
  }

  const n = testLabels.length;
  console.log(`\n${'─'.repeat(60)}`);
  console.log(`Results:`);
  results.forEach((r) => console.log(`  ${r.pass ? '✓' : '✗'} ${r.image}: ${r.details}`));

  console.log(`\nSummary:`);
  console.log(`  Status accuracy:    ${((statusCorrect / n) * 100).toFixed(1)}% (${statusCorrect}/${n})`);
  console.log(`  Score in range:     ${((scoreInRange / n) * 100).toFixed(1)}% (${scoreInRange}/${n})`);
  console.log(`  Object recall (avg): ${((objectRecall / n) * 100).toFixed(1)}%`);
  console.log(`  Overall pass rate:  ${((results.filter((r) => r.pass).length / n) * 100).toFixed(1)}%`);
}

main().catch(console.error);
