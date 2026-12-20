import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import type Database from 'better-sqlite3';
import { config } from '../config';
import { CaptionEngineTypes } from './export_types';

function csvEscape(val: string | number | boolean): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function buildDailyExportZip(
  db: Database.Database,
  params: { date: string; locationId: string }
): Promise<{ zipPath: string; fileName: string; includedFiles: string[]; sizeBytes: number }> {
  fs.mkdirSync(config.exportsDir, { recursive: true });
  const zip = new JSZip();
  const includedFiles: string[] = [];

  // 1. Panchang Astronomy JSON
  const astroRow = db
    .prepare(
      `SELECT * FROM daily_astronomy
       WHERE date = ? AND location_id = ?
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(params.date, params.locationId) as Record<string, unknown> | undefined;

  if (astroRow) {
    const pJson = JSON.stringify(JSON.parse(String(astroRow.astronomy_data)), null, 2);
    zip.file('Panchang/panchang_data.json', pJson);
    includedFiles.push('Panchang/panchang_data.json');
  }

  // 2. Daily Content (Scripts, Subtitles, Articles, Platform Captions)
  const contents = db
    .prepare(
      `SELECT * FROM daily_content
       WHERE date = ? AND location_id = ?
       ORDER BY content_type, zodiac_or_number, language`
    )
    .all(params.date, params.locationId) as Array<{
    id: number;
    content_type: string;
    zodiac_or_number: string;
    language: string;
    title: string;
    script: string;
    captions_json: string;
    article_json: string;
    content_hash: string;
    ruleset_version: string;
    generation_manifest: string;
    approval_status: string;
  }>;

  const platformRows: Record<string, string[]> = {
    instagram: ['Date,ContentType,ZodiacOrNumber,Platform,Caption,Hashtags,VideoFilename,SuggestedPublishingTime,ApprovalStatus'],
    youtube: ['Date,ContentType,ZodiacOrNumber,Platform,Caption,Hashtags,VideoFilename,SuggestedPublishingTime,ApprovalStatus'],
    facebook: ['Date,ContentType,ZodiacOrNumber,Platform,Caption,Hashtags,VideoFilename,SuggestedPublishingTime,ApprovalStatus'],
    x: ['Date,ContentType,ZodiacOrNumber,Platform,Caption,Hashtags,VideoFilename,SuggestedPublishingTime,ApprovalStatus'],
    linkedin: ['Date,ContentType,ZodiacOrNumber,Platform,Caption,Hashtags,VideoFilename,SuggestedPublishingTime,ApprovalStatus'],
  };

  for (const item of contents) {
    const langDir = item.language === 'hi' ? 'hindi' : 'english';
    const baseName = `${item.content_type}_${item.zodiac_or_number}_${item.language}`;

    if (item.content_type === 'article') {
      const art = JSON.parse(item.article_json || '{}');
      const mdPath = `Articles/${baseName}.md`;
      zip.file(mdPath, art.markdownBody || item.script);
      includedFiles.push(mdPath);
    } else {
      const scriptPath = `Scripts/${langDir}/${baseName}.txt`;
      zip.file(scriptPath, item.script);
      includedFiles.push(scriptPath);
    }

    const manifest = JSON.parse(item.generation_manifest || '{}');
    if (manifest.subtitlesSrt) {
      const srtPath = `Subtitles/${baseName}.srt`;
      zip.file(srtPath, manifest.subtitlesSrt);
      includedFiles.push(srtPath);
    }

    const captions = JSON.parse(item.captions_json || '{}') as CaptionEngineTypes;
    for (const [platform, capObj] of Object.entries(captions)) {
      if (platformRows[platform] && capObj) {
        platformRows[platform].push(
          [
            csvEscape(params.date),
            csvEscape(item.content_type),
            csvEscape(item.zodiac_or_number),
            csvEscape(platform),
            csvEscape(capObj.caption),
            csvEscape((capObj.hashtags || []).join(' ')),
            csvEscape(`${item.zodiac_or_number}.mp4`),
            csvEscape(capObj.suggestedPublishTimeLocal || '07:00'),
            csvEscape(item.approval_status),
          ].join(',')
        );
      }
    }
  }

  for (const [platform, rows] of Object.entries(platformRows)) {
    if (rows.length > 1) {
      const csvPath = `Captions/${platform}.csv`;
      zip.file(csvPath, rows.join('\n'));
      includedFiles.push(csvPath);
    }
  }

  // 3. Actually generated & validated MP4 videos from render_jobs
  const completedVideos = db
    .prepare(
      `SELECT * FROM render_jobs
       WHERE status = 'COMPLETED' AND output_path IS NOT NULL
       ORDER BY completed_at DESC LIMIT 30`
    )
    .all() as Array<{
    job_id: string;
    format: string;
    theme: string;
    input_manifest: string;
    output_path: string;
    validation_report: string;
  }>;

  for (const job of completedVideos) {
    if (job.output_path && fs.existsSync(job.output_path)) {
      const meta = JSON.parse(job.input_manifest || '{}');
      if (meta.date && meta.date !== params.date) continue;
      const folder =
        meta.contentType === 'panchang'
          ? 'Panchang'
          : meta.contentType === 'numerology'
            ? 'Numerology'
            : 'Rashifal';
      const zipVideoPath = `${folder}/${path.basename(job.output_path)}`;
      zip.file(zipVideoPath, fs.readFileSync(job.output_path));
      includedFiles.push(zipVideoPath);
    }
  }

  // 4. Actually generated PNG creatives
  const creatives = db
    .prepare(
      `SELECT * FROM media_assets WHERE asset_type = 'creative_png' ORDER BY created_at DESC LIMIT 30`
    )
    .all() as Array<{ file_path: string; metadata: string }>;
  for (const c of creatives) {
    if (fs.existsSync(c.file_path)) {
      const meta = JSON.parse(c.metadata || '{}');
      if (meta.date && meta.date !== params.date) continue;
      const creativePath = `Creatives/${path.basename(c.file_path)}`;
      zip.file(creativePath, fs.readFileSync(c.file_path));
      includedFiles.push(creativePath);
    }
  }

  // 5. Generation Manifest
  const manifestObj = {
    brand: 'Dashamarg',
    website: 'https://dashamarg.com',
    exportDate: params.date,
    locationId: params.locationId,
    generatedAtUtc: new Date().toISOString(),
    runtimeLlmCalls: 0,
    includedFileCount: includedFiles.length,
    includedFiles,
  };
  zip.file('generation_manifest.json', JSON.stringify(manifestObj, null, 2));
  includedFiles.push('generation_manifest.json');

  const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  const fileName = `Dashamarg_Daily_${params.date}_${params.locationId}.zip`;
  const zipPath = path.join(config.exportsDir, fileName);
  fs.writeFileSync(zipPath, buffer);

  const hash = crypto.createHash('sha256').update(buffer).digest('hex');
  db.prepare(
    `INSERT INTO media_assets (asset_type, title, file_path, file_hash, metadata)
     VALUES (?, ?, ?, ?, ?)`
  ).run(
    'export_zip',
    fileName,
    zipPath,
    hash,
    JSON.stringify({ date: params.date, locationId: params.locationId, includedFileCount: includedFiles.length })
  );

  return { zipPath, fileName, includedFiles, sizeBytes: buffer.length };
}
