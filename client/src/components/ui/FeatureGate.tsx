import type { ReactNode } from 'react';
import type { UserPlan } from '@glider/shared';
import {
  getRequiredEditionForFeature,
  hasEntitlement,
  resolveEditionFromPlan,
  type FeatureKey,
} from '../../design-system/entitlements';
import { UpgradeNotice } from './UpgradeNotice';

export interface FeatureGateProps {
  plan?: UserPlan;
  feature: FeatureKey;
  featureName: string;
  description?: string;
  fallback?: ReactNode;
  compactNotice?: boolean;
  onViewSubscription?: () => void;
  children: ReactNode;
}

export function FeatureGate({
  plan,
  feature,
  featureName,
  description,
  fallback,
  compactNotice = false,
  onViewSubscription,
  children,
}: FeatureGateProps) {
  if (hasEntitlement(plan, feature)) {
    return <>{children}</>;
  }

  if (fallback) return <>{fallback}</>;

  return (
    <UpgradeNotice
      featureName={featureName}
      requiredEdition={getRequiredEditionForFeature(feature)}
      currentEdition={resolveEditionFromPlan(plan)}
      description={description}
      compact={compactNotice}
      onViewSubscription={onViewSubscription}
    />
  );
}
