import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Simple test to verify Playwright works
test('Simple verification test', () => {
  console.log('✅ Playwright is working!');
  expect(1 + 1).toBe(2);
});

// Test to verify test-data exists
test('Verify test-data files exist', async () => {
  const testDataDir = path.join(__dirname, '..', 'test-data');
  const files = fs.readdirSync(testDataDir);
  
  console.log('📁 Files in test-data:', files);
  
  expect(files).toContain('metadata_corrupted.json');
  expect(files).toContain('transcript_raw_corrupted.json');
  expect(files).toContain('transcript_processed_ai_output_flawed.txt');
});

// TC-001: Basic metadata check
test('TC-001: Speaker name consistency', async () => {
  const filePath = path.join(__dirname, '..', 'test-data', 'metadata_corrupted.json');
  const content = fs.readFileSync(filePath, 'utf-8');
  const metadata = JSON.parse(content);
  
  let foundError = false;
  
  for (const speaker of metadata.speakers || []) {
    const expected = `${speaker.first_name} ${speaker.last_name}`;
    if (speaker.full_name !== expected) {
      foundError = true;
      console.log(`❌ Name mismatch: "${speaker.full_name}" vs expected "${expected}"`);
    }
  }
  
  expect(foundError).toBe(true);
});

// TC-002: Role and label mismatch
test('TC-002: Speaker role vs ASR label', async () => {
  const filePath = path.join(__dirname, '..', 'test-data', 'metadata_corrupted.json');
  const content = fs.readFileSync(filePath, 'utf-8');
  const metadata = JSON.parse(content);
  
  let foundMismatch = false;
  
  for (const speaker of metadata.speakers || []) {
    if (speaker.role === 'PLAINTIFF ATTORNEY' && speaker.real_time_asr_label === 'THE WITNESS') {
      foundMismatch = true;
      console.log(`❌ Mismatch: ${speaker.role} has ASR label "${speaker.real_time_asr_label}"`);
    }
  }
  
  expect(foundMismatch).toBe(true);
});

// TC-003: Invalid timestamp
test('TC-003: Timestamp validation', async () => {
  const filePath = path.join(__dirname, '..', 'test-data', 'metadata_corrupted.json');
  const content = fs.readFileSync(filePath, 'utf-8');
  const metadata = JSON.parse(content);
  
  const timestamp = metadata.created_at;
  const hourMatch = timestamp.match(/T(\d{2})/);
  const minuteMatch = timestamp.match(/:(\d{2}):/);
  
  const hour = hourMatch ? parseInt(hourMatch[1]) : 0;
  const minute = minuteMatch ? parseInt(minuteMatch[1]) : 0;
  
  const isHourValid = hour >= 0 && hour <= 23;
  const isMinuteValid = minute >= 0 && minute <= 59;
  
  if (!isHourValid) console.log(`❌ Invalid hour: ${hour}`);
  if (!isMinuteValid) console.log(`❌ Invalid minute: ${minute}`);
  
  expect(isHourValid && isMinuteValid).toBe(false);
});

// TC-004: Duration gap
test('TC-004: Audio vs transcript duration', async () => {
  const filePath = path.join(__dirname, '..', 'test-data', 'metadata_corrupted.json');
  const content = fs.readFileSync(filePath, 'utf-8');
  const metadata = JSON.parse(content);
  
  const coverage = (metadata.transcript_duration_ms / metadata.audio_duration_ms) * 100;
  console.log(`Coverage: ${coverage.toFixed(2)}%`);
  
  expect(coverage).toBeLessThan(95);
});

// TC-005: Entity name mismatch
test('TC-005: Entity name consistency', async () => {
  const metadataPath = path.join(__dirname, '..', 'test-data', 'metadata_corrupted.json');
  const processedPath = path.join(__dirname, '..', 'test-data', 'transcript_processed_ai_output_flawed.txt');
  
  const metadataContent = fs.readFileSync(metadataPath, 'utf-8');
  const metadata = JSON.parse(metadataContent);
  const processedText = fs.readFileSync(processedPath, 'utf-8');
  
  const metadataHasCannon = metadata.summary.includes('Cannon Farms');
  const processedHasCancun = processedText.includes('Cancun Farms');
  
  if (metadataHasCannon && processedHasCancun) {
    console.log('❌ Entity mismatch: Cannon Farms vs Cancun Farms');
  }
  
  expect(metadataHasCannon && processedHasCancun).toBe(true);
});

// TC-006: Duplicate content
test('TC-006: Duplicate content detection', async () => {
  const processedPath = path.join(__dirname, '..', 'test-data', 'transcript_processed_ai_output_flawed.txt');
  const processedText = fs.readFileSync(processedPath, 'utf-8');
  
  const reporterCount = (processedText.match(/THE REPORTER: Good morning/g) || []).length;
  console.log(`Reporter greeting appears ${reporterCount} times`);
  
  expect(reporterCount).toBeGreaterThan(1);
});

// TC-007: Word timestamp monotonicity
test('TC-007: Word timestamp monotonicity', async () => {
  const rawPath = path.join(__dirname, '..', 'test-data', 'transcript_raw_corrupted.json');
  const content = fs.readFileSync(rawPath, 'utf-8');
  const rawData = JSON.parse(content);
  
  let errorCount = 0;
  
  for (const utterance of rawData.utterances || []) {
    const words = utterance.words || [];
    for (let i = 1; i < words.length; i++) {
      if (words[i].start < words[i-1].start) errorCount++;
    }
  }
  
  console.log(`Found ${errorCount} monotonicity errors`);
  expect(errorCount).toBeGreaterThan(0);
});

// TC-008: Word vs utterance start
test('TC-008: Word timestamp vs utterance start', async () => {
  const rawPath = path.join(__dirname, '..', 'test-data', 'transcript_raw_corrupted.json');
  const content = fs.readFileSync(rawPath, 'utf-8');
  const rawData = JSON.parse(content);
  
  let errorCount = 0;
  
  for (const utterance of rawData.utterances || []) {
    const words = utterance.words || [];
    for (const word of words) {
      if (word.start < utterance.start) errorCount++;
    }
  }
  
  console.log(`Found ${errorCount} words starting before utterance`);
  expect(errorCount).toBeGreaterThan(0);
});

// TC-009: Unregistered speaker
test('TC-009: Unregistered speaker detection', async () => {
  const processedPath = path.join(__dirname, '..', 'test-data', 'transcript_processed_ai_output_flawed.txt');
  const processedText = fs.readFileSync(processedPath, 'utf-8');
  
  const hasMsAtriano = processedText.includes('MS. ATRIANO');
  
  if (hasMsAtriano) console.log('❌ Unregistered speaker: MS. ATRIANO');
  
  expect(hasMsAtriano).toBe(true);
});

// TC-010: Spelling errors
test('TC-010: Spelling and legal term validation', async () => {
  const rawPath = path.join(__dirname, '..', 'test-data', 'transcript_raw_corrupted.json');
  const processedPath = path.join(__dirname, '..', 'test-data', 'transcript_processed_ai_output_flawed.txt');
  
  const rawContent = fs.readFileSync(rawPath, 'utf-8');
  const processedText = fs.readFileSync(processedPath, 'utf-8');
  
  const rawHasCouncel = rawContent.includes('councel');
  const processedHasCouncel = processedText.includes('councel');
  
  console.log(`Raw has 'councel': ${rawHasCouncel}`);
  console.log(`Processed has 'councel': ${processedHasCouncel}`);
  
  expect(rawHasCouncel && processedHasCouncel).toBe(true);
});

// ============================================
// TC-011: Cross-speaker attribution validation
// ============================================
test('TC-011: Cross-speaker attribution validation - Verify question/answer patterns match speaker roles', async () => {
  console.log('\n🔍 TC-011: Validating speaker attribution patterns');
  
  const metadata = await loadTestData('metadata_corrupted.json');
  const processedText = await loadTestData('transcript_processed_ai_output_flawed.txt');
  
  // Identify attorney and witness speakers
  const attorneySpeaker = metadata.speakers?.find(s => s.role === 'PLAINTIFF ATTORNEY');
  const witnessSpeaker = metadata.speakers?.find(s => s.role === 'WITNESS');
  
  // Extract utterances with speaker labels
  const utterancePattern = /\[[0-9:.]+\]\s+([A-Z\s.]+):\s*([^[]+)/g;
  const utterances = [];
  let match;
  
  while ((match = utterancePattern.exec(processedText)) !== null) {
    utterances.push({
      speaker: match[1].trim(),
      text: match[2].trim()
    });
  }
  
  // Check question patterns
  let attorneyQuestions = 0;
  let witnessQuestions = 0;
  let attributionErrors = [];
  
  for (const utterance of utterances) {
    const hasQuestion = utterance.text.includes('?');
    const isAttorney = utterance.speaker === 'MS SELIGMAN' || utterance.speaker === 'MS. SELIGMAN';
    const isWitness = utterance.speaker === 'WITNESS' || utterance.speaker === 'THE WITNESS';
    
    if (hasQuestion && isWitness) {
      attributionErrors.push(`Witness asking question: "${utterance.text.substring(0, 50)}..."`);
    }
    if (hasQuestion && isAttorney) attorneyQuestions++;
    if (hasQuestion && isWitness) witnessQuestions++;
  }
  
  console.log(`   • Attorney questions: ${attorneyQuestions}`);
  console.log(`   • Witness questions: ${witnessQuestions}`);
  console.log(`   • Attribution errors: ${attributionErrors.length}`);
  
  if (attributionErrors.length > 0) {
    console.log('❌ Speaker attribution errors detected:');
    attributionErrors.slice(0, 3).forEach(err => console.log(`     ${err}`));
  } else {
    console.log('✅ Speaker attribution is correct');
  }
  
  // Witness should ask significantly fewer questions than attorney
  expect(witnessQuestions).toBeLessThan(attorneyQuestions);
  // There should be no witness questions in a proper deposition
  expect(attributionErrors.length).toBe(0);
});

// ============================================
// TC-012: Transcript completeness validation
// ============================================
test('TC-012: Transcript completeness validation - Check for missing segments or gaps', async () => {
  console.log('\n🔍 TC-012: Validating transcript completeness');
  
  const rawData = await loadTestData('transcript_raw_corrupted.json');
  const metadata = await loadTestData('metadata_corrupted.json');
  
  const timestamps = [];
  for (const utterance of rawData.utterances || []) {
    timestamps.push(utterance.start);
  }
  
  // Calculate gaps between utterances
  const gaps = [];
  let totalGapTime = 0;
  let maxGap = 0;
  
  for (let i = 1; i < timestamps.length; i++) {
    const gap = (timestamps[i] - timestamps[i - 1]) / 1000; // in seconds
    if (gap > 1) { // Only track gaps > 1 second
      gaps.push({
        from: timestamps[i - 1] / 1000,
        to: timestamps[i] / 1000,
        gapSeconds: gap
      });
      totalGapTime += gap;
      if (gap > maxGap) maxGap = gap;
    }
  }
  
  const totalDuration = metadata.transcript_duration_ms / 1000;
  const gapPercentage = (totalGapTime / totalDuration) * 100;
  
  console.log(`   • Total gaps >1s: ${gaps.length}`);
  console.log(`   • Total gap time: ${totalGapTime.toFixed(1)} seconds`);
  console.log(`   • Gap percentage: ${gapPercentage.toFixed(2)}%`);
  console.log(`   • Maximum gap: ${maxGap.toFixed(1)} seconds`);
  
  // Flag gaps longer than 10 seconds (potential missing content)
  const longGaps = gaps.filter(g => g.gapSeconds > 10);
  if (longGaps.length > 0) {
    console.log(`❌ Long gaps detected (>10 seconds): ${longGaps.length}`);
    longGaps.slice(0, 3).forEach(gap => {
      console.log(`     Gap of ${gap.gapSeconds.toFixed(1)}s between ${gap.from}s and ${gap.to}s`);
    });
  } else {
    console.log('✅ No significant gaps detected');
  }
  
  // Gap percentage should be less than 10% of total duration
  expect(gapPercentage).toBeLessThan(10);
  // No gaps longer than 30 seconds
  expect(maxGap).toBeLessThan(30);
});

// ============================================
// TC-013: ASR confidence score validation (if available)
// ============================================
test('TC-013: ASR confidence score validation - Identify low-confidence transcript segments', async () => {
  console.log('\n🔍 TC-013: Validating ASR confidence scores');
  
  const rawData = await loadTestData('transcript_raw_corrupted.json');
  
  // Simulate confidence score checking (if your data has confidence scores)
  // Many ASR systems provide confidence scores per word
  let lowConfidenceWords = [];
  let totalWords = 0;
  
  for (const utterance of rawData.utterances || []) {
    const words = utterance.words || [];
    totalWords += words.length;
    
    for (const word of words) {
      // If confidence score exists in your data, check it
      // Example: if (word.confidence && word.confidence < 0.7) {
      if (word.text && word.text.match(/[A-Z][a-z]+/) && word.text.length > 3) {
        // Flag potentially misspelled words (heuristic)
        const commonMisspellings = ['teh', 'whith', 'recieve', 'thier', 'councel'];
        if (commonMisspellings.includes(word.text.toLowerCase())) {
          lowConfidenceWords.push({
            word: word.text,
            utterance: utterance.speaker,
            timestamp: word.start
          });
        }
      }
    }
  }
  
  console.log(`   • Total words analyzed: ${totalWords}`);
  console.log(`   • Low confidence / suspect words: ${lowConfidenceWords.length}`);
  
  if (lowConfidenceWords.length > 0) {
    console.log('⚠️ Low confidence words detected:');
    lowConfidenceWords.slice(0, 5).forEach(w => {
      console.log(`     "${w.word}" at ${w.timestamp}ms (speaker: ${w.utterance})`);
    });
  } else {
    console.log('✅ All words have acceptable confidence levels');
  }
  
  // Flag if more than 1% of words have low confidence
  const lowConfidencePercentage = (lowConfidenceWords.length / totalWords) * 100;
  if (lowConfidencePercentage > 1) {
    console.log(`❌ Low confidence rate (${lowConfidencePercentage.toFixed(2)}%) exceeds 1% threshold`);
  }
  
  expect(lowConfidencePercentage).toBeLessThan(1);
});

// ============================================
// TC-014: Legal citation and reference validation
// ============================================
test('TC-014: Legal citation and reference validation - Verify exhibit numbers and references', async () => {
  console.log('\n🔍 TC-014: Validating legal citations and references');
  
  const processedText = await loadTestData('transcript_processed_ai_output_flawed.txt');
  const metadata = await loadTestData('metadata_corrupted.json');
  
  // Pattern for exhibit references
  const exhibitPattern = /exhibit\s+([A-Za-z0-9\s]+?)(?:\s|\.|,|$)/gi;
  const documentPattern = /marked as\s+([A-Za-z0-9\s]+?)(?:\s|\.|,|$)/gi;
  
  const exhibits = [];
  let match;
  
  while ((match = exhibitPattern.exec(processedText)) !== null) {
    exhibits.push(match[1].trim());
  }
  
  while ((match = documentPattern.exec(processedText)) !== null) {
    exhibits.push(match[1].trim());
  }
  
  // Expected exhibits from metadata summary
  const expectedExhibits = ['Cannon Farms 1', 'Cancun Forms 3'];
  const foundExhibits = [];
  
  expectedExhibits.forEach(expected => {
    const found = exhibits.some(e => e.includes(expected) || expected.includes(e));
    if (found) foundExhibits.push(expected);
  });
  
  console.log(`   • Exhibits found in transcript: ${exhibits.length}`);
  console.log(`   • Expected exhibits: ${expectedExhibits.join(', ')}`);
  console.log(`   • Found expected exhibits: ${foundExhibits.join(', ')}`);
  
  // Check for exhibit numbering consistency
  const exhibitNumbers = exhibits.map(e => e.match(/\d+/)).filter(n => n);
  console.log(`   • Exhibit numbers found: ${exhibitNumbers.map(n => n[0]).join(', ')}`);
  
  // Check for "Cancun Forms 2" vs "Cannon Farms 2" inconsistency
  const hasCancunForms2 = processedText.includes('Cancun Forms 2');
  const hasCannonFarms2 = processedText.includes('Cannon Farms 2');
  
  if (hasCancunForms2 && hasCannonFarms2) {
    console.log('❌ Inconsistent exhibit naming: Cancun Forms 2 vs Cannon Farms 2');
  }
  
  const hasInconsistentNaming = hasCancunForms2 && hasCannonFarms2;
  
  if (hasInconsistentNaming) {
    console.log('❌ Exhibit naming inconsistency detected');
  }
  
  // All expected exhibits should be found
  expect(foundExhibits.length).toBe(expectedExhibits.length);
  expect(hasInconsistentNaming).toBe(false);
});

// ============================================
// TC-015: Data retention and metadata completeness
// ============================================
test('TC-015: Data retention and metadata completeness - Verify all required fields are populated', async () => {
  console.log('\n🔍 TC-015: Validating metadata completeness');
  
  const metadata = await loadTestData('metadata_corrupted.json');
  const rawData = await loadTestData('transcript_raw_corrupted.json');
  
  // Required metadata fields with validation rules
  const requiredFields = [
    { field: 'speakers', validator: (v) => Array.isArray(v) && v.length > 0 },
    { field: 'proceeding_type', validator: (v) => typeof v === 'string' && v.length > 0 },
    { field: 'summary', validator: (v) => typeof v === 'string' && v.length > 50 },
    { field: 'parties', validator: (v) => Array.isArray(v) && v.length > 0 },
    { field: 'audio_duration_ms', validator: (v) => typeof v === 'number' && v > 0 },
    { field: 'transcript_duration_ms', validator: (v) => typeof v === 'number' && v > 0 },
    { field: 'created_at', validator: (v) => typeof v === 'string' && v.length > 0 }
  ];
  
  const missingFields = [];
  const invalidFields = [];
  
  for (const { field, validator } of requiredFields) {
    if (!metadata.hasOwnProperty(field)) {
      missingFields.push(field);
    } else if (!validator(metadata[field])) {
      invalidFields.push(field);
    }
  }
  
  // Check speaker completeness
  let incompleteSpeakers = [];
  for (const speaker of metadata.speakers || []) {
    const requiredSpeakerFields = ['first_name', 'last_name', 'full_name', 'role', 'real_time_asr_label'];
    const missingSpeakerFields = requiredSpeakerFields.filter(f => !speaker[f]);
    if (missingSpeakerFields.length > 0) {
      incompleteSpeakers.push({
        speaker: speaker.post_asr_label || 'unknown',
        missingFields: missingSpeakerFields
      });
    }
  }
  
  // Check transcript coverage ratio
  const coverageRatio = metadata.transcript_duration_ms / metadata.audio_duration_ms;
  
  console.log(`   • Missing metadata fields: ${missingFields.length}`);
  console.log(`   • Invalid metadata fields: ${invalidFields.length}`);
  console.log(`   • Incomplete speaker records: ${incompleteSpeakers.length}`);
  console.log(`   • Audio/transcript coverage ratio: ${(coverageRatio * 100).toFixed(2)}%`);
  
  if (missingFields.length > 0) {
    console.log(`❌ Missing fields: ${missingFields.join(', ')}`);
  }
  
  if (invalidFields.length > 0) {
    console.log(`❌ Invalid fields: ${invalidFields.join(', ')}`);
  }
  
  if (incompleteSpeakers.length > 0) {
    console.log('❌ Incomplete speaker records:');
    incompleteSpeakers.forEach(s => {
      console.log(`     ${s.speaker}: missing ${s.missingFields.join(', ')}`);
    });
  }
  
  if (coverageRatio < 0.9 || coverageRatio > 1.1) {
    console.log(`❌ Unusual coverage ratio: ${coverageRatio.toFixed(2)} (expected ~1.0)`);
  }
  
  // All required fields should exist and be valid
  expect(missingFields.length).toBe(0);
  expect(invalidFields.length).toBe(0);
  expect(incompleteSpeakers.length).toBe(0);
  // Coverage ratio should be reasonable (between 0.9 and 1.1)
  expect(coverageRatio).toBeGreaterThanOrEqual(0.9);
  expect(coverageRatio).toBeLessThanOrEqual(1.1);
});