import type { ChannelAdapter, ChannelAdapterMetadata, ChannelType } from './types.ts';

const adapterMap = new Map<ChannelType, ChannelAdapter>();

/**
 * Planned future adapters — listed so the UI and architecture reflect the exact
 * omnichannel contract without shipping unused provider code today.
 */
export const PLANNED_CHANNELS: ChannelAdapterMetadata[] = [
  {
    channel: 'instagram',
    displayName: 'Instagram DM',
    status: 'planned',
    providerLabel: 'Meta Instagram Messaging API',
    supportsWebhookVerification: true,
    supportsOutbound: true,
  },
  {
    channel: 'messenger',
    displayName: 'Facebook Messenger',
    status: 'planned',
    providerLabel: 'Meta Graph Send API',
    supportsWebhookVerification: true,
    supportsOutbound: true,
  },
  {
    channel: 'sms',
    displayName: 'SMS Gateway',
    status: 'planned',
    providerLabel: 'SMSGate / Twilio adapter',
    supportsWebhookVerification: true,
    supportsOutbound: true,
  },
  {
    channel: 'webchat',
    displayName: 'Web Chat Widget',
    status: 'planned',
    providerLabel: 'First-party signed socket',
    supportsWebhookVerification: true,
    supportsOutbound: true,
  },
  {
    channel: 'email',
    displayName: 'Email',
    status: 'planned',
    providerLabel: 'Inbound SMTP / Postmark',
    supportsWebhookVerification: true,
    supportsOutbound: true,
  },
];

export function registerChannelAdapter(adapter: ChannelAdapter): void {
  adapterMap.set(adapter.metadata.channel, adapter);
}

export function getChannelAdapter(channel: string): ChannelAdapter | undefined {
  return adapterMap.get(channel as ChannelType);
}

export function listAllChannelDescriptors(): ChannelAdapterMetadata[] {
  const active = Array.from(adapterMap.values()).map((a) => a.metadata);
  const activeKeys = new Set(active.map((a) => a.channel));
  return [...active, ...PLANNED_CHANNELS.filter((p) => !activeKeys.has(p.channel))];
}
