-- Automatic sorting: explicit and suggestive are scored separately.
ALTER TABLE moderation_results DROP CONSTRAINT moderation_results_verdict_check;
ALTER TABLE moderation_results ADD CONSTRAINT moderation_results_verdict_check
  CHECK (verdict IN ('safe', 'suspicious', 'explicit', 'adult', 'blocked'));
ALTER TABLE moderation_results ADD COLUMN adult_score real CHECK (adult_score BETWEEN 0 AND 1);
