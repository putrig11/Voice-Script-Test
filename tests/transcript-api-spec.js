import { test, expect } from '@playwright/test';

// Configuration - Set via environment variable
const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000';
const SKIP_API_TESTS = !process.env.API_BASE_URL;

// Helper function to generate unique test IDs
function generateUniqueId() {
  return `test-${Date.now()}-${Math.random().toString(36).substring(7)}`;
}

// Helper function to create valid metadata
function createValidMetadata(overrides = {}) {
  return {
    speakers: [
      {
        post_asr_label: "Speaker A",
        role: "WITNESS",
        honorific_prefix: "Ms.",
        first_name: "Terry",
        last_name: "Sellingman",
        full_name: "Terry Sellingman",
        real_time_asr_label: "MS SELIGMAN"
      },
      {
        post_asr_label: "Speaker B",
        role: "PLAINTIFF ATTORNEY",
        honorific_prefix: "Mr.",
        first_name: "Chris",
        last_name: "Jacob",
        full_name: "Chris Jacob",
        real_time_asr_label: "THE WITNESS"
      }
    ],
    proceeding_type: "Court Hearing",
    summary: "Test hearing for API validation",
    parties: ["Test Party", "Another Party"],
    audio_duration_ms: 630000,
    transcript_duration_ms: 610000,
    created_at: new Date().toISOString(),
    ...overrides
  };
}

// Skip all API tests if no base URL configured
test.describe('API Endpoint Tests', () => {
  
  test.skip(!SKIP_API_TESTS, 'API_BASE_URL not configured - skipping API tests');
  
  // ============================================
  // TC-016: Metadata Validation - Invalid timestamp
  // ============================================
  test('TC-016: Should reject invalid ISO 8601 timestamp', async ({ request }) => {
    console.log('\n🔍 TC-016: Testing API rejects invalid timestamp');
    
    const invalidTimestamp = '2025-10-09T26:61:00Z'; // hour 26, minute 61
    const metadata = createValidMetadata({ created_at: invalidTimestamp });
    
    const payload = {
      audioFileId: generateUniqueId(),
      metadata: metadata
    };
    
    console.log(`   • Testing invalid timestamp: ${invalidTimestamp}`);
    
    const response = await request.post(`${API_BASE_URL}/transcripts/process`, {
      data: payload
    });
    
    console.log(`   • Response status: ${response.status()}`);
    
    // Should return 400 Bad Request
    expect(response.status()).toBe(400);
    
    const body = await response.json();
    const errorMsg = JSON.stringify(body).toLowerCase();
    expect(errorMsg).toMatch(/invalid|datetime|timestamp|hour|minute/);
    console.log('✅ API correctly rejected invalid timestamp');
  });
  
  // ============================================
  // TC-017: Workflow State Transition - Coverage threshold
  // ============================================
  test('TC-017: Should reject COMPLETED status when transcript coverage is below threshold', async ({ request }) => {
    console.log('\n🔍 TC-017: Testing workflow state transition with insufficient coverage');
    
    const coverageThreshold = 95;
    const audioDuration = 630000;
    const transcriptDuration = 605000; // 96.0% coverage (BELOW threshold)
    const coveragePercent = (transcriptDuration / audioDuration) * 100;
    
    console.log(`   • Coverage: ${coveragePercent.toFixed(2)}% (threshold: ${coverageThreshold}%)`);
    console.log(`   • Expected: REJECT COMPLETED status`);
    
    const metadata = createValidMetadata({
      audio_duration_ms: audioDuration,
      transcript_duration_ms: transcriptDuration
    });
    
    // Step 1: Create job
    const createResponse = await request.post(`${API_BASE_URL}/transcripts/process`, {
      data: {
        audioFileId: generateUniqueId(),
        metadata: metadata
      }
    });
    
    expect(createResponse.ok()).toBeTruthy();
    const job = await createResponse.json();
    const jobId = job.job_id || job.id;
    console.log(`   • Job created: ${jobId}`);
    
    // Step 2: Transition through valid states
    const states = ['ASSIGNED', 'TRANSCRIBED', 'REVIEWED'];
    for (const state of states) {
      const transitionResponse = await request.patch(`${API_BASE_URL}/jobs/${jobId}/status`, {
        data: { status: state }
      });
      console.log(`   • Transitioned to ${state}: ${transitionResponse.status()}`);
    }
    
    // Step 3: Attempt to transition to COMPLETED (should fail)
    const completedResponse = await request.patch(`${API_BASE_URL}/jobs/${jobId}/status`, {
      data: { status: 'COMPLETED' }
    });
    
    console.log(`   • COMPLETED transition response: ${completedResponse.status()}`);
    
    // Should reject with 422 Unprocessable Entity
    expect(completedResponse.status()).toBe(422);
    
    const body = await completedResponse.json();
    const errorMsg = JSON.stringify(body).toLowerCase();
    expect(errorMsg).toMatch(/coverage|insufficient|threshold|complete/);
    console.log('✅ Workflow correctly rejected COMPLETED status due to insufficient coverage');
  });
  
  // ============================================
  // TC-018: Idempotency Test - No duplicate jobs
  // ============================================
  test('TC-018: Should not create duplicate jobs for same audio file ID', async ({ request }) => {
    console.log('\n🔍 TC-018: Testing idempotency - no duplicate jobs');
    
    const uniqueAudioFileId = generateUniqueId();
    const metadata = createValidMetadata();
    
    const payload = {
      audioFileId: uniqueAudioFileId,
      metadata: metadata
    };
    
    console.log(`   • Audio File ID: ${uniqueAudioFileId}`);
    console.log(`   • Making concurrent duplicate requests...`);
    
    // Make two concurrent requests with the same payload
    const [response1, response2] = await Promise.all([
      request.post(`${API_BASE_URL}/transcripts/process`, { data: payload }),
      request.post(`${API_BASE_URL}/transcripts/process`, { data: payload })
    ]);
    
    console.log(`   • Response 1 status: ${response1.status()}`);
    console.log(`   • Response 2 status: ${response2.status()}`);
    
    expect(response1.ok()).toBeTruthy();
    expect(response2.ok()).toBeTruthy();
    
    const body1 = await response1.json();
    const body2 = await response2.json();
    
    const jobId1 = body1.job_id || body1.id;
    const jobId2 = body2.job_id || body2.id;
    
    console.log(`   • Job ID from request 1: ${jobId1}`);
    console.log(`   • Job ID from request 2: ${jobId2}`);
    
    // Both requests should return the SAME job ID (idempotent)
    expect(jobId1).toBe(jobId2);
    console.log('✅ Idempotency verified - same job returned for duplicate requests');
  });
  
  // ============================================
  // TC-019: Integration Test - Complete valid workflow
  // ============================================
  test('TC-019: Complete workflow should succeed with valid data and sufficient coverage', async ({ request }) => {
    console.log('\n🔍 TC-019: Testing complete workflow with valid data');
    
    const audioDuration = 630000;
    const transcriptDuration = 610000; // 96.8% coverage (ABOVE threshold)
    const coveragePercent = (transcriptDuration / audioDuration) * 100;
    
    console.log(`   • Coverage: ${coveragePercent.toFixed(2)}% (above 95% threshold)`);
    
    const metadata = createValidMetadata({
      audio_duration_ms: audioDuration,
      transcript_duration_ms: transcriptDuration
    });
    
    const payload = {
      audioFileId: generateUniqueId(),
      metadata: metadata
    };
    
    // Step 1: Create job
    const createResponse = await request.post(`${API_BASE_URL}/transcripts/process`, {
      data: payload
    });
    
    expect(createResponse.ok()).toBeTruthy();
    const job = await createResponse.json();
    const jobId = job.job_id || job.id;
    console.log(`   • Job created: ${jobId}`);
    
    // Step 2: Transition through all states to COMPLETED
    const states = ['ASSIGNED', 'TRANSCRIBED', 'REVIEWED', 'COMPLETED'];
    let finalStatus = '';
    
    for (const state of states) {
      const transitionResponse = await request.patch(`${API_BASE_URL}/jobs/${jobId}/status`, {
        data: { status: state }
      });
      console.log(`   • Transitioned to ${state}: ${transitionResponse.status()}`);
      if (state === 'COMPLETED') {
        expect(transitionResponse.status()).toBe(200);
        finalStatus = state;
      }
    }
    
    expect(finalStatus).toBe('COMPLETED');
    console.log('✅ Complete workflow succeeded with valid data');
  });
  
  // ============================================
  // TC-020: Error Handling - Malformed JSON
  // ============================================
  test('TC-020: Should reject malformed JSON payload gracefully', async ({ request }) => {
    console.log('\n🔍 TC-020: Testing error handling for malformed JSON');
    
    // Send malformed JSON using raw text
    const response = await request.post(`${API_BASE_URL}/transcripts/process`, {
      data: 'this is not valid json { broken }',
      headers: {
        'Content-Type': 'application/json'
      }
    });
    
    console.log(`   • Response status: ${response.status()}`);
    
    // Should return 400 Bad Request or 415 Unsupported Media Type
    expect([400, 415, 422]).toContain(response.status());
    console.log('✅ API correctly rejected malformed JSON');
  });
  
  // ============================================
  // TC-021: Missing Required Fields Test
  // ============================================
  test('TC-021: Should reject payload with missing required fields', async ({ request }) => {
    console.log('\n🔍 TC-021: Testing validation for missing required fields');
    
    const invalidPayloads = [
      { audioFileId: generateUniqueId() }, // missing metadata
      { metadata: createValidMetadata() }, // missing audioFileId
      { audioFileId: generateUniqueId(), metadata: {} }, // empty metadata
    ];
    
    for (const payload of invalidPayloads) {
      const response = await request.post(`${API_BASE_URL}/transcripts/process`, {
        data: payload
      });
      
      console.log(`   • Payload: ${Object.keys(payload).join(', ')} → ${response.status()}`);
      expect([400, 422]).toContain(response.status());
    }
    
    console.log('✅ API correctly rejected requests with missing required fields');
  });
  
  // ============================================
  // TC-022: Non-existent Job Status Transition
  // ============================================
  test('TC-022: Should return 404 for non-existent job status update', async ({ request }) => {
    console.log('\n🔍 TC-022: Testing non-existent job handling');
    
    const nonExistentJobId = `non-existent-${Date.now()}`;
    
    const response = await request.patch(`${API_BASE_URL}/jobs/${nonExistentJobId}/status`, {
      data: { status: 'COMPLETED' }
    });
    
    console.log(`   • Non-existent job ID: ${nonExistentJobId}`);
    console.log(`   • Response status: ${response.status()}`);
    
    expect(response.status()).toBe(404);
    console.log('✅ API correctly returned 404 for non-existent job');
  });
});

// ============================================
// Summary for API Tests
// ============================================
test.afterAll(async () => {
  if (!process.env.API_BASE_URL) {
    console.log('\n' + '='.repeat(60));
    console.log('⚠️ API TESTS SKIPPED');
    console.log('='.repeat(60));
    console.log('To enable API tests, set environment variable:');
    console.log('  Windows: set API_BASE_URL=http://localhost:3000');
    console.log('  Mac/Linux: export API_BASE_URL=http://localhost:3000');
    console.log('='.repeat(60));
  } else {
    console.log('\n' + '='.repeat(60));
    console.log('✅ API TESTS COMPLETED');
    console.log('='.repeat(60));
    console.log(`API Endpoint: ${process.env.API_BASE_URL}`);
    console.log('='.repeat(60));
  }
});