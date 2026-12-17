import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createSampleProject,
  redactSensitiveData,
  sanitizeWorkflowForExport,
  scanTextForSensitiveData,
} from './index.js';

describe('Data Safety scanner, redactor, and export sanitizer', () => {
  it('detects and redacts API keys, DB credentials, and hardcoded secrets', () => {
    const sample = [
      'Use MongoDB at mongodb+srv://admin:SuperSecret99@cluster0.example.mongodb.net/prod',
      'OpenAI key: sk-proj-1234567890abcdefghijklmnop',
      'CLIENT_SECRET=my_real_prod_secret_value_8821',
      'Local path: C:\\Users\\santh\\projects\\app',
    ].join('\n');

    const report = scanTextForSensitiveData(sample);
    assert.equal(report.status, 'critical');
    assert.ok(report.highCount >= 2);
    assert.ok(report.mediumCount >= 1);
    assert.ok(report.lowCount >= 1);

    const { redactedText, redactionCount } = redactSensitiveData(sample, {
      includeLocalPaths: true,
    });
    assert.ok(redactionCount >= 4);
    assert.ok(!redactedText.includes('SuperSecret99'));
    assert.ok(!redactedText.includes('sk-proj-1234567890abcdefghijklmnop'));
    assert.ok(!redactedText.includes('my_real_prod_secret_value_8821'));
    assert.ok(!redactedText.includes('C:\\Users\\santh'));
    assert.equal(scanTextForSensitiveData(redactedText).highCount, 0);
  });

  it('sanitizes local paths and secrets before cloud template export', () => {
    const proj = createSampleProject('ds-export-1');
    proj.workflow.projectSetup.localWorkspacePath = 'C:\\Users\\alice\\secret-repo';
    proj.workflow.prompt.editedPrompt = 'Connect using sk-live-9876543210abcdefghijklmnop';

    const sanitized = sanitizeWorkflowForExport(proj.workflow, {
      stripLocalPaths: true,
      redactSecrets: true,
    });

    assert.equal(sanitized.projectSetup.localWorkspacePath, './workspace');
    assert.ok(!sanitized.prompt.editedPrompt.includes('sk-live-9876543210'));
    assert.ok(sanitized.prompt.editedPrompt.includes('[REDACTED_API_KEY]'));
  });
});
