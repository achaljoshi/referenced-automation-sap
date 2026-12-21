export * from './types';
export { SapGuiSession, SapGuiElementNotFoundError, type SapGuiSessionOptions } from './session';
export { PowerShellTransport, bridgeInvocation, type PowerShellTransportOptions } from './powershellTransport';
export { ProcessTransport, type ProcessTransportOptions } from './processTransport';
export { sapGuiTest, type SapGuiOptions } from './fixtures';
export { FakeSapGui, createSampleSapSystem, type FakeElementSpec, type FakeScreen, type FakeSapGuiOptions, type SampleSapSystemOptions, type SampleSapState } from './fakeSapGui';
export { logon, ensureLoggedIn, isOnLogonScreen, type SapCredentials } from './logon';
export {
  SapLogonCooldownError,
  activeLogonCooldown,
  clearLogonFailure,
  isLockRisk,
  logonCooldownMinutes,
  logonMarkerPath,
  readLogonFailure,
  writeLogonFailure,
  DEFAULT_LOGON_COOLDOWN_MIN,
  DEFAULT_LOGON_MARKER_DIR,
  type LogonFailureMarker,
} from './logonGuard';
export { dumpScreen, formatScreenDump, type ScreenNode } from './inspect';
export { describeScreen, closeness, editDistance } from './screenHints';
export { BRIDGE_SCRIPT } from './bridgeScript';
export { parseMemberPath, formatLink, type MemberPath } from './memberPath';
export { SapLocator } from './locator';
export { SapGrid, SapTree, SapTable } from './controls';
export { expect as sapExpect } from './matchers';
export { SapPage } from './page';
export type { JournalEntry, PopupMatch } from './session';
export { SapConnection, attachDiagnostics, surfaceCleanupFailures, startFromHome, type Attacher } from './fixtures';
export { envSecrets, dpapiSecrets, storeDpapiSecret, resolveSecret, defaultSecretProviders, type SecretProvider } from './secrets';
export * from '../insights';
export { SapDataRegistry, appendCreated, loadCreated, orphans, formatCreated, DEFAULT_DATA_DIR, type CreatedObject, type CreatedStatus, type RecordOptions } from './data';
export { SapUserPool, type UserLease, type LeaseHolder, type UserPoolOptions } from './pool';
export { captureContract, diffContracts, formatDiff, saveContract, loadContract, contractPath, DEFAULT_CONTRACTS_DIR, type ScreenContract, type ContractControl, type ContractDiff, type CaptureOptions } from './contract';
export { runConformance, formatConformance, type ConformanceReport, type ConformanceResult, type ConformanceOptions } from './conformance';
export { JavaTransport, type JavaTransportOptions } from './javaTransport';
export { RemoteTransport, mapRemoteError, type RemoteTransportOptions } from './remoteTransport';
export { decodeLine, encodeRequest, type BridgeLine } from './bridgeProtocol';
export { startRealTransport, selectedTransport, releaseRemoteHost, type TransportKind } from './transportFactory';
export { registerSapSteps, registerRecordedSapSteps, type BddSteps } from './steps';
