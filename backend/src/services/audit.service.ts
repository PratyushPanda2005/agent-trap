import * as auditRepo from "../repositories/audit.repository";
import { buildPaginatedResult } from "../utils/pagination";

export async function listAuditLogs(filter: auditRepo.AuditLogFilter) {
  const { items, total } = await auditRepo.findAuditLogs(filter);
  return buildPaginatedResult(items, filter.page, filter.limit, total);
}

