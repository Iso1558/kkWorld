/**
 * 云服务公开配置（WorkBuddy Cloud Service）。
 *
 * 由 workbuddy_cloud_service 激活后返回的 publicConfig，仅含可安全下发到前端的
 * 公开值（endpoint / oauthRelayBaseUrl / publishableKey）。底层 envId 与 provider
 * 密钥仅存服务端，绝不出现在这里。
 */
export const CLOUD_CONFIG = {
  /** 数据面基址（应用发布域名，承载 /.cloud/**） */
  endpoint: 'https://roots-affixes.app.workbuddy.host',
  /** OAuth Relay 中心基址（微信扫码 / WorkBuddy 登录用，必传） */
  oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
  /** 标识应用，本身不含权限（服务端按 Origin 精确匹配） */
  publishableKey: 'wbpk_8FTbz2Ee2IkWRFk56TdeMX_xcJM4qkNY47mcrzritiMtfpuYyMngkAt',
} as const;
