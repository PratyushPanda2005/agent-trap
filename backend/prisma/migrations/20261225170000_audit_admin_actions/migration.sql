-- Administrative changes (policy edits, agent pauses) are audited without a tool-call decision.
ALTER TABLE "AuditLog" ALTER COLUMN "decision" DROP NOT NULL;
