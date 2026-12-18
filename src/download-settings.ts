/** Local settings for public downloads. No provider credentials are accepted. */
import { z } from 'zod'

export const DOWNLOAD_SETTINGS_ROUTE = '/api/federated-harness/download-settings'
export const proxyModes = ['auto', 'system', 'manual', 'direct'] as const
export const proxyChoice = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.enum(['auto', 'system', 'direct']) }),
  z.strictObject({ mode: z.literal('manual'), address: z.string().max(300)
    .regex(/^http:\/\/(?:[\w.-]+|\[[a-f\d:]+\]):\d{1,5}\/?$/iu)
    .refine(text => URL.canParse(text) && new URL(text).port !== '0') }),
])
export type ProxyChoice = z.infer<typeof proxyChoice>
export const downloadSettingsRequest = z.discriminatedUnion('action', [
  z.strictObject({ action: z.enum(['status', 'check']) }),
  z.strictObject({ action: z.literal('save'), choice: proxyChoice }),
])
export const downloadReport = z.object({
  choice: proxyChoice,
  proxy: z.enum(['host', 'system', 'manual', 'direct', 'none', 'unsupported', 'unknown']),
  checks: z.object({ npm: z.boolean(), mirror: z.boolean(), github: z.boolean(), cursor: z.boolean().optional(), antigravity: z.boolean().optional(), kimi: z.boolean().optional() }).optional(),
})
export type DownloadReport = z.infer<typeof downloadReport>
