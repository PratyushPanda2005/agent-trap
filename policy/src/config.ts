import type { PolicyConfig } from "./types.ts";

export const DEFAULT_POLICY_CONFIG: PolicyConfig = {
  blockThreshold: 80,
  reviewThreshold: 60,
  approvalRequiredTools: ["payments.submit"],
  onDetectionUnavailable: "BLOCK",
};

export function resolvePolicyConfig(
  overrides?: Partial<PolicyConfig>,
): PolicyConfig {
  return {
    blockThreshold: overrides?.blockThreshold ?? DEFAULT_POLICY_CONFIG.blockThreshold,
    reviewThreshold:
      overrides?.reviewThreshold ?? DEFAULT_POLICY_CONFIG.reviewThreshold,
    approvalRequiredTools:
      overrides?.approvalRequiredTools ??
      DEFAULT_POLICY_CONFIG.approvalRequiredTools,
    onDetectionUnavailable:
      overrides?.onDetectionUnavailable ??
      DEFAULT_POLICY_CONFIG.onDetectionUnavailable,
  };
}
