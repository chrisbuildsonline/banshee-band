/**
 * Phone band relay (F24). The station and a phone on the same network meet in a room on the app's own server and
 * the relay forwards alert metadata only (class, side, urgency, label, rhythm) on the local network; it stores
 * nothing. The phone buzzes and shows a ghost with an arrow. Like the band, it is an aid, not a safety device.
 */
export * from './protocol';
export { createHub, type CreateResult, type Hub, type HubEvent, type JoinResult, type RoomTokens } from './hub';
export { isLoopback, isPublicOrigin, isRelayInfo, originOf, phoneOrigin, phoneUrl, rankAddresses, type RelayInfo } from './addresses';
export { CUE_GAP_MS, phoneVibration, TICK_GAP_MS, TICK_MS } from './phone-pattern';
export { phoneView, type PhoneView } from './phone-view';
export { PREVIEW_ALERTS, PREVIEW_STEP_MS } from './phone-preview';
export { encodeQr, qrToSvg, type Qr } from './qr';
export { browserEnv, closeRoom, createPoster, createRoom, fetchRelayInfo, joinRoom, reconnectDelayMs, ROOM_KEY, savedRoom, saveRoom, type RelayEnv, type RoomState, type StationRoom } from './client';
export { classLabel, createPhoneBandOutput, type PhoneBandDeps } from './phone-band-output';
