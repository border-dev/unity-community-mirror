import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { validRange } from 'semver'
import { pluginMarketplaceGitSourceSchema } from '../plugins/catalog/plugin-marketplace'
import { isQualifiedPluginKey } from '../plugins/manifest/plugin-manifest'
import { isValidAppVersion } from '../app-lifecycle/identity/app-version'
import type { BorderCloudCapabilities } from './border-cloud-capabilities'
import type { BorderProfileAuthStatus } from './border-profiles'

export const BORDER_CLOUD_TEAM_SETTINGS = 'team_settings'
export const BORDER_CLOUD_DESKTOP_REPORTING = 'desktop.deviceReporting'

export const BORDER_CLOUD_TEAM_POLICY_FLAGS = {
  mobileRelay: 'relay.use',
  bots: 'desktop.bots',
  computerUse: 'desktop.computerUse',
  browserUse: 'desktop.browserUse',
  artifactSharing: 'artifacts.share',
  plugins: 'desktop.plugins',
  officialPlugins: 'plugins.official',
  communityPlugins: 'plugins.community',
  allowMemberSources: 'plugins.memberSources'
} as const

export type BorderCloudTeamFeatureFlag =
  (typeof BORDER_CLOUD_TEAM_POLICY_FLAGS)[keyof typeof BORDER_CLOUD_TEAM_POLICY_FLAGS]

export function getGoverningTeamCapabilities(
  capabilities: BorderCloudCapabilities | undefined
): BorderCloudCapabilities | undefined {
  return capabilities?.flags[BORDER_CLOUD_TEAM_SETTINGS] === true &&
    capabilities.teamPolicy?.orgIds?.length
    ? capabilities
    : undefined
}

export function getDesktopReportingOrgIds(
  capabilities: BorderCloudCapabilities | undefined
): string[] {
  if (capabilities?.flags[BORDER_CLOUD_DESKTOP_REPORTING] !== true) {
    return []
  }
  const policy = getGoverningTeamCapabilities(capabilities)?.teamPolicy
  return policy?.reportingOrgIds?.filter((id) => policy.orgIds.includes(id)) ?? []
}

export function isBorderCloudTeamFeatureBlocked(
  auth: BorderProfileAuthStatus | null,
  flag: BorderCloudTeamFeatureFlag
): boolean {
  return getBorderCloudTeamCapabilities(auth)?.flags[flag] === false
}

export function getBorderCloudTeamCapabilities(
  auth: BorderProfileAuthStatus | null
): BorderCloudCapabilities | undefined {
  return auth?.state === 'connected' && auth.cloud
    ? getGoverningTeamCapabilities(auth.capabilities)
    : undefined
}

const requiredPluginRuleSchema = lazyZodSchema(() =>
  z.object({
    pluginKey: z.string().refine(isQualifiedPluginKey),
    catalog: z.union([z.enum(['official', 'community']), pluginMarketplaceGitSourceSchema]),
    version: z
      .string()
      .max(128)
      .refine((range) => range.trim().length > 0 && validRange(range) !== null)
  })
)
export type RequiredPluginRule = z.infer<typeof requiredPluginRuleSchema>

export const borderCloudTeamPolicySchema = lazyZodSchema(() =>
  z.object({
    orgIds: z.array(z.string().min(1)).min(1),
    reportingOrgIds: z.array(z.string().min(1)).optional(),
    internalCatalogs: z.array(pluginMarketplaceGitSourceSchema).optional(),
    internalCatalogAttribution: z
      .array(
        z.object({ catalog: pluginMarketplaceGitSourceSchema, teamNames: z.array(z.string()) })
      )
      .optional(),
    requiredPlugins: z.array(z.string().refine(isQualifiedPluginKey)).optional(),
    requiredPluginRules: z.array(requiredPluginRuleSchema).optional(),
    blockedPlugins: z.array(z.string().refine(isQualifiedPluginKey)).optional(),
    updateChannel: z.enum(['stable', 'rc']).optional(),
    updateDelayDays: z.number().int().min(0).max(90).optional(),
    minimumVersion: z.string().max(64).refine(isValidAppVersion).optional(),
    forceUpdates: z.boolean().optional(),
    forceUpdateDelayDays: z.number().int().min(0).max(30).optional(),
    forceUsesMemberDelay: z.boolean().optional(),
    restartDeadlineHours: z.number().int().min(1).max(168).optional()
  })
)

export type BorderCloudTeamPolicy = z.infer<typeof borderCloudTeamPolicySchema>
